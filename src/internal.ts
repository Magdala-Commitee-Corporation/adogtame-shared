import { InvokeCommand, LambdaClient } from "@aws-sdk/client-lambda";
import type { z } from "zod";
import { type Contratos, type Servicio, SERVICIOS, contratos } from "./contracts/index.js";
import {
  ApiError,
  type CuerpoError,
  dependenciaNoDisponible,
  errorInterno,
  estadoDeCodigo,
  noEncontrado,
  sinPermiso,
  validacion,
} from "./errors.js";
import { type Logger, crearLogger } from "./logger.js";
import { detallesDeZod } from "./parsear.js";

/** Servicios que pueden llamar (el autorizador de `Auth` también se identifica como `authorizer`). */
export type Llamante = Servicio | "authorizer";
export const LLAMANTES: readonly Llamante[] = [...SERVICIOS, "authorizer"];

/** Carga de una llamada interna (adog_ARCH.md §4.3). */
export interface SolicitudInterna {
  op: string;
  args: unknown;
  caller: Llamante;
  requestId: string;
}

export type RespuestaInterna<T = unknown> =
  | { ok: true; data: T }
  | { ok: false; error: { codigo: string; mensaje: string; detalles?: CuerpoError["detalles"] } };

type Contrato = { lectura: boolean; args: z.ZodType; resultado: z.ZodType };
type OperacionesDe<S extends Servicio> = Contratos[S];
export type NombreOp<S extends Servicio> = keyof OperacionesDe<S> & string;
export type ArgsDe<S extends Servicio, O extends NombreOp<S>> = z.input<OperacionesDe<S>[O] extends { args: infer A extends z.ZodType } ? A : never>;
export type ResultadoDe<S extends Servicio, O extends NombreOp<S>> = z.output<OperacionesDe<S>[O] extends { resultado: infer R extends z.ZodType } ? R : never>;

// ---------- Cliente ----------

export interface OpcionesCliente {
  /** Quién llama (el servicio actual). */
  llamante: Llamante;
  /** Nombre de la función de destino. Por omisión, la variable de entorno `INTERNAL_FN_<SERVICIO>`. */
  funcion?: (servicio: Servicio) => string | undefined;
  /** Tiempo límite por intento. Por omisión 25 s (adog_ARCH.md §4.4). */
  timeoutMs?: number;
  /** Cliente de Lambda (en pruebas se reemplaza `invocar`). */
  lambda?: LambdaClient;
  /** Reemplaza la invocación real; recibe el nombre de la función y la carga. Para pruebas. */
  invocar?: (funcion: string, carga: SolicitudInterna, señal: AbortSignal) => Promise<RespuestaInterna>;
  logger?: Logger;
}

export interface ContextoLlamada {
  requestId?: string;
}

export interface ClienteInterno<S extends Servicio> {
  /**
   * Invoca una operación del servicio destino. Devuelve el resultado o lanza `ApiError` con el
   * código recibido (`NO_ENCONTRADO`, `CONFLICTO`...). Si el destino no responde (error de Lambda,
   * tiempo agotado) lanza `DEPENDENCIA_NO_DISPONIBLE` (502/504). Reintenta una vez solo operaciones de lectura.
   */
  llamar<O extends NombreOp<S>>(op: O, args: ArgsDe<S, O>, ctx?: ContextoLlamada): Promise<ResultadoDe<S, O>>;
}

const TIMEOUT_POR_OMISION = 25_000;

const invocarLambda =
  (lambda: LambdaClient) =>
  async (funcion: string, carga: SolicitudInterna, señal: AbortSignal): Promise<RespuestaInterna> => {
    const r = await lambda.send(
      new InvokeCommand({ FunctionName: funcion, InvocationType: "RequestResponse", Payload: JSON.stringify(carga) }),
      { abortSignal: señal },
    );
    if (r.FunctionError) throw new ApiError(502, "DEPENDENCIA_NO_DISPONIBLE", "El servicio interno falló.");
    return JSON.parse(new TextDecoder().decode(r.Payload)) as RespuestaInterna;
  };

export const crearClienteInterno = <S extends Servicio>(servicio: S, opciones: OpcionesCliente): ClienteInterno<S> => {
  const logger = opciones.logger ?? crearLogger(opciones.llamante);
  const timeoutMs = opciones.timeoutMs ?? TIMEOUT_POR_OMISION;
  let lambda: LambdaClient | undefined;
  const invocar = opciones.invocar ?? ((f, c, s) => invocarLambda((lambda ??= opciones.lambda ?? new LambdaClient({})))(f, c, s));
  const resolver = opciones.funcion ?? ((s: Servicio) => process.env[`INTERNAL_FN_${s.toUpperCase()}`]);

  const intento = async (funcion: string, carga: SolicitudInterna): Promise<RespuestaInterna> => {
    const control = new AbortController();
    const reloj = setTimeout(() => control.abort(), timeoutMs);
    try {
      return await invocar(funcion, carga, control.signal);
    } catch (error) {
      if (error instanceof ApiError) throw error;
      const agotado = control.signal.aborted || (error as Error).name === "AbortError";
      logger.warn("llamada interna fallida", { servicio, op: carga.op, requestId: carga.requestId, agotado, error: String(error) });
      throw dependenciaNoDisponible(agotado ? 504 : 502);
    } finally {
      clearTimeout(reloj);
    }
  };

  return {
    async llamar(op, args, ctx = {}) {
      const funcion = resolver(servicio);
      if (!funcion) throw dependenciaNoDisponible(503, `No hay función interna configurada para "${servicio}".`);
      const carga: SolicitudInterna = {
        op,
        args,
        caller: opciones.llamante,
        requestId: ctx.requestId ?? crypto.randomUUID(),
      };
      const lectura = (contratos[servicio] as Record<string, Contrato>)[op]?.lectura === true;
      let respuesta: RespuestaInterna;
      try {
        respuesta = await intento(funcion, carga);
      } catch (error) {
        if (!lectura) throw error;
        respuesta = await intento(funcion, carga); // un solo reintento, solo en lecturas
      }
      if (!respuesta.ok) {
        const { codigo, mensaje, detalles } = respuesta.error;
        throw new ApiError(estadoDeCodigo(codigo), codigo, mensaje, detalles);
      }
      return respuesta.data as never;
    },
  };
};

// ---------- Manejador ----------

export interface ContextoOperacion {
  caller: Llamante;
  requestId: string;
}

export type ImplementacionesInternas<S extends Servicio> = {
  [O in NombreOp<S>]: (args: z.output<OperacionesDe<S>[O] extends { args: infer A extends z.ZodType } ? A : never>, ctx: ContextoOperacion) => Promise<ResultadoDe<S, O>> | ResultadoDe<S, O>;
};

/**
 * Crea el manejador de la Lambda `Internal` de un servicio. Valida `caller` (debe ser un servicio
 * de Adogtame), valida los argumentos con el contrato y traduce `ApiError` a `{ ok: false, error }`.
 * Un error no previsto responde `ERROR_INTERNO` sin detalles.
 *
 * @example
 * export const handler = crearManejadorInterno("dogs", { consultarPerros: async ({ ids }) => ({ perros: [] }), ... });
 */
export const crearManejadorInterno = <S extends Servicio>(
  servicio: S,
  operaciones: ImplementacionesInternas<S>,
  opciones: { logger?: Logger } = {},
) => {
  const logger = opciones.logger ?? crearLogger(servicio);
  return async (evento: SolicitudInterna): Promise<RespuestaInterna> => {
    try {
      if (!evento || typeof evento !== "object" || !LLAMANTES.includes(evento.caller)) throw sinPermiso("Llamante no permitido.");
      const contrato = (contratos[servicio] as Record<string, Contrato>)[evento.op];
      const impl = (operaciones as Record<string, (a: unknown, c: ContextoOperacion) => unknown>)[evento.op];
      if (!contrato || !impl) throw noEncontrado("La operación no existe.");
      const args = contrato.args.safeParse(evento.args ?? {});
      if (!args.success) throw validacion(undefined, detallesDeZod(args.error));
      const data = await impl(args.data, { caller: evento.caller, requestId: String(evento.requestId ?? "") });
      return { ok: true, data };
    } catch (error) {
      if (error instanceof ApiError) {
        return { ok: false, error: { codigo: error.codigo, mensaje: error.message, ...(error.detalles ? { detalles: error.detalles } : {}) } };
      }
      logger.error("error en operación interna", { op: evento?.op, requestId: evento?.requestId, error: String(error) });
      const e = errorInterno();
      return { ok: false, error: { codigo: e.codigo, mensaje: e.message } };
    }
  };
};

// ---------- Envoltorios para quien llama ----------

export interface OpcionesDependencia {
  /**
   * `"internos"` (por omisión): solo `ERROR_INTERNO` del otro servicio (una operación sin implementar, un
   * fallo suyo) se informa como dependencia no disponible (502). `"todos"`: cualquier error, también los de
   * negocio, pasa a 503 con `mensaje` (para consultas en las que un fallo no debe confundirse con una respuesta).
   */
  errores?: "internos" | "todos";
  /** Mensaje en español para el cliente cuando `errores: "todos"`. */
  mensaje?: string;
  estado?: 502 | 503 | 504;
  /** Para registrar el fallo (nunca se envía al cliente). */
  alFallar?: (error: unknown) => void;
}

/**
 * Un error interno del otro servicio no es un error de esta petición: se informa como
 * `DEPENDENCIA_NO_DISPONIBLE` (adog_MS.md §2.3). Conserva el resto de la interfaz del cliente.
 */
export const conErroresComoDependencia = <C extends { llamar: (...args: any[]) => Promise<any> }>(cliente: C, opciones: OpcionesDependencia = {}): C =>
  ({
    ...cliente,
    llamar: async (...args: unknown[]) => {
      try {
        return await cliente.llamar(...args);
      } catch (error) {
        const interno = error instanceof ApiError && error.codigo === "ERROR_INTERNO";
        if (opciones.errores === "todos" || interno) {
          opciones.alFallar?.(error);
          // `errores: "todos"` siempre responde 503 (o `estado`) con el mismo mensaje; un error interno, 502.
          throw dependenciaNoDisponible(opciones.estado ?? (opciones.errores === "todos" ? 503 : 502), opciones.mensaje);
        }
        throw error;
      }
    },
  }) as C;
