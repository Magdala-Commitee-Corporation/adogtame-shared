import { InvokeCommand, LambdaClient } from "@aws-sdk/client-lambda";
import { SERVICIOS, contratos } from "./contracts/index.js";
import { ApiError, dependenciaNoDisponible, errorInterno, estadoDeCodigo, noEncontrado, sinPermiso, validacion, } from "./errors.js";
import { crearLogger } from "./logger.js";
import { detallesDeZod } from "./parsear.js";
export const LLAMANTES = [...SERVICIOS, "authorizer"];
const TIMEOUT_POR_OMISION = 25_000;
const invocarLambda = (lambda) => async (funcion, carga, señal) => {
    const r = await lambda.send(new InvokeCommand({ FunctionName: funcion, InvocationType: "RequestResponse", Payload: JSON.stringify(carga) }), { abortSignal: señal });
    if (r.FunctionError)
        throw new ApiError(502, "DEPENDENCIA_NO_DISPONIBLE", "El servicio interno falló.");
    return JSON.parse(new TextDecoder().decode(r.Payload));
};
export const crearClienteInterno = (servicio, opciones) => {
    const logger = opciones.logger ?? crearLogger(opciones.llamante);
    const timeoutMs = opciones.timeoutMs ?? TIMEOUT_POR_OMISION;
    let lambda;
    const invocar = opciones.invocar ?? ((f, c, s) => invocarLambda((lambda ??= opciones.lambda ?? new LambdaClient({})))(f, c, s));
    const resolver = opciones.funcion ?? ((s) => process.env[`INTERNAL_FN_${s.toUpperCase()}`]);
    const intento = async (funcion, carga) => {
        const control = new AbortController();
        const reloj = setTimeout(() => control.abort(), timeoutMs);
        try {
            return await invocar(funcion, carga, control.signal);
        }
        catch (error) {
            if (error instanceof ApiError)
                throw error;
            const agotado = control.signal.aborted || error.name === "AbortError";
            logger.warn("llamada interna fallida", { servicio, op: carga.op, requestId: carga.requestId, agotado, error: String(error) });
            throw dependenciaNoDisponible(agotado ? 504 : 502);
        }
        finally {
            clearTimeout(reloj);
        }
    };
    return {
        async llamar(op, args, ctx = {}) {
            const funcion = resolver(servicio);
            if (!funcion)
                throw dependenciaNoDisponible(503, `No hay función interna configurada para "${servicio}".`);
            const carga = {
                op,
                args,
                caller: opciones.llamante,
                requestId: ctx.requestId ?? crypto.randomUUID(),
            };
            const lectura = contratos[servicio][op]?.lectura === true;
            let respuesta;
            try {
                respuesta = await intento(funcion, carga);
            }
            catch (error) {
                if (!lectura)
                    throw error;
                respuesta = await intento(funcion, carga); // un solo reintento, solo en lecturas
            }
            if (!respuesta.ok) {
                const { codigo, mensaje, detalles } = respuesta.error;
                throw new ApiError(estadoDeCodigo(codigo), codigo, mensaje, detalles);
            }
            return respuesta.data;
        },
    };
};
/**
 * Crea el manejador de la Lambda `Internal` de un servicio. Valida `caller` (debe ser un servicio
 * de Adogtame), valida los argumentos con el contrato y traduce `ApiError` a `{ ok: false, error }`.
 * Un error no previsto responde `ERROR_INTERNO` sin detalles.
 *
 * @example
 * export const handler = crearManejadorInterno("dogs", { consultarPerros: async ({ ids }) => ({ perros: [] }), ... });
 */
export const crearManejadorInterno = (servicio, operaciones, opciones = {}) => {
    const logger = opciones.logger ?? crearLogger(servicio);
    return async (evento) => {
        try {
            if (!evento || typeof evento !== "object" || !LLAMANTES.includes(evento.caller))
                throw sinPermiso("Llamante no permitido.");
            const contrato = contratos[servicio][evento.op];
            const impl = operaciones[evento.op];
            if (!contrato || !impl)
                throw noEncontrado("La operación no existe.");
            const args = contrato.args.safeParse(evento.args ?? {});
            if (!args.success)
                throw validacion(undefined, detallesDeZod(args.error));
            const data = await impl(args.data, { caller: evento.caller, requestId: String(evento.requestId ?? "") });
            return { ok: true, data };
        }
        catch (error) {
            if (error instanceof ApiError) {
                return { ok: false, error: { codigo: error.codigo, mensaje: error.message, ...(error.detalles ? { detalles: error.detalles } : {}) } };
            }
            logger.error("error en operación interna", { op: evento?.op, requestId: evento?.requestId, error: String(error) });
            const e = errorInterno();
            return { ok: false, error: { codigo: e.codigo, mensaje: e.message } };
        }
    };
};
/**
 * Un error interno del otro servicio no es un error de esta petición: se informa como
 * `DEPENDENCIA_NO_DISPONIBLE` (adog_MS.md §2.3). Conserva el resto de la interfaz del cliente.
 */
export const conErroresComoDependencia = (cliente, opciones = {}) => ({
    ...cliente,
    llamar: async (...args) => {
        try {
            return await cliente.llamar(...args);
        }
        catch (error) {
            const interno = error instanceof ApiError && error.codigo === "ERROR_INTERNO";
            if (opciones.errores === "todos" || interno) {
                opciones.alFallar?.(error);
                // `errores: "todos"` siempre responde 503 (o `estado`) con el mismo mensaje; un error interno, 502.
                throw dependenciaNoDisponible(opciones.estado ?? (opciones.errores === "todos" ? 503 : 502), opciones.mensaje);
            }
            throw error;
        }
    },
});
