import { PublishCommand, SNSClient } from "@aws-sdk/client-sns";
import { eventosSchemas } from "./contracts/eventos.js";
import { crearLogger } from "./logger.js";
/**
 * Publicador de SNS. El cuerpo es el evento en JSON y el atributo de mensaje `tipo` permite que cada
 * cola filtre por tipo. `topicArn` viene de SSM `/adogtame/<stage>/topics/<servicio>-events-arn`.
 */
export const crearPublicadorSns = (topicArn, cliente = new SNSClient({})) => async (evento) => {
    await cliente.send(new PublishCommand({
        TopicArn: topicArn,
        Message: JSON.stringify({ idEvento: evento.idEvento, tipo: evento.tipo, fecha: evento.fecha, datos: evento.datos }),
        MessageAttributes: { tipo: { DataType: "String", StringValue: evento.tipo } },
    }));
};
/** Saca el evento de un registro de SQS (notificación de SNS o entrega sin envoltorio). */
export const leerEvento = (cuerpo) => {
    const raiz = JSON.parse(cuerpo);
    if (raiz && typeof raiz === "object" && typeof raiz.Message === "string") {
        return { evento: JSON.parse(raiz.Message), tipoAtributo: raiz.MessageAttributes?.tipo?.Value };
    }
    return { evento: raiz };
};
const esEventoSns = (event) => Array.isArray(event.Records) && event.Records.length > 0 && "Sns" in event.Records[0];
/** Reconstruye el sobre de SNS que `leerEvento` entiende a partir de un registro de Lambda de SNS. */
const cuerpoDeSns = (r) => JSON.stringify({ Message: r.Sns.Message, MessageAttributes: Object.fromEntries(Object.entries(r.Sns.MessageAttributes ?? {}).map(([k, v]) => [k, { Value: v.Value }])) });
/**
 * Crea el manejador de Lambda de un consumidor de eventos. Acepta los dos orígenes:
 * - **SNS directo** (`Records[].Sns`, suscripción de Lambda al tema): si algún registro falla, lanza el error
 *   después de procesar los demás para que Lambda reintente la invocación (asíncrona, 2 reintentos) y, agotados,
 *   la deje en la DLQ de fallos. La idempotencia evita repetir lo ya aplicado.
 * - **SQS** (`Records[].body`): devuelve `batchItemFailures`; solo el registro fallido vuelve a la cola.
 *
 * Por cada registro: valida el evento con su esquema, descarta el ya procesado (`idempotencia`), descarta el
 * más antiguo que el último aplicado a la entidad (`orden`), ejecuta el manejador y marca como procesado.
 * Los tipos sin manejador se ignoran. Un evento con formato inválido se descarta (no se reintenta).
 *
 * @example
 * export const handler = crearConsumidorEventos({ servicio: "auth", manejadores: { RescatistaAprobado: aplicarRol } });
 */
export const crearConsumidorEventos = (opciones) => {
    const logger = opciones.logger ?? crearLogger(opciones.servicio);
    const procesar = async (cuerpo, messageId) => {
        const { evento: crudo, tipoAtributo } = leerEvento(cuerpo);
        const tipo = (crudo?.tipo ?? tipoAtributo);
        const manejador = tipo ? opciones.manejadores[tipo] : undefined;
        if (!tipo || !manejador) {
            logger.info("evento ignorado", { tipo, messageId });
            return;
        }
        const analizado = eventosSchemas[tipo].safeParse(crudo);
        if (!analizado.success) {
            logger.error("evento con formato inválido, se descarta", { tipo, messageId });
            return;
        }
        const evento = analizado.data;
        if (await opciones.idempotencia?.yaProcesado(evento.idEvento)) {
            logger.info("evento repetido", { tipo, idEvento: evento.idEvento });
            return;
        }
        const { aplicar, entidad } = typeof manejador === "function" ? { aplicar: manejador, entidad: undefined } : manejador;
        const clave = entidad?.(evento);
        if (clave && opciones.orden) {
            const ultima = await opciones.orden.ultimaFecha(clave);
            if (ultima && Date.parse(evento.fecha) < Date.parse(ultima)) {
                logger.info("evento más antiguo que el último aplicado, se ignora", { tipo, idEvento: evento.idEvento });
                await opciones.idempotencia?.marcarProcesado(evento.idEvento);
                return;
            }
        }
        await aplicar(evento);
        if (clave && opciones.orden)
            await opciones.orden.guardarFecha(clave, evento.fecha);
        await opciones.idempotencia?.marcarProcesado(evento.idEvento);
        logger.info("evento aplicado", { tipo, idEvento: evento.idEvento });
    };
    const procesarTodos = async (registros) => {
        // Por fecha del evento, para que dentro de un lote se apliquen en orden.
        const ordenados = [...registros].sort((a, b) => fechaDe(a.cuerpo) - fechaDe(b.cuerpo));
        const fallidos = [];
        let primerError;
        for (const registro of ordenados) {
            try {
                await procesar(registro.cuerpo, registro.id);
            }
            catch (error) {
                logger.error("falló el procesamiento de un evento", { messageId: registro.id, error: String(error) });
                fallidos.push(registro.id);
                primerError ??= error;
            }
        }
        return { fallidos, primerError };
    };
    async function manejador(event) {
        if (esEventoSns(event)) {
            const { fallidos, primerError } = await procesarTodos(event.Records.map((r) => ({ id: r.Sns.MessageId, cuerpo: cuerpoDeSns(r) })));
            if (fallidos.length)
                throw primerError instanceof Error ? primerError : new Error(String(primerError));
            return;
        }
        const { fallidos } = await procesarTodos(event.Records.map((r) => ({ id: r.messageId, cuerpo: r.body })));
        return { batchItemFailures: fallidos.map((itemIdentifier) => ({ itemIdentifier })) };
    }
    return manejador;
};
/** Nombre anterior (v0.1.0). Igual que `crearConsumidorEventos`; acepta SQS y SNS. */
export const crearConsumidorSqs = crearConsumidorEventos;
const fechaDe = (cuerpo) => {
    try {
        const f = Date.parse(leerEvento(cuerpo).evento.fecha ?? "");
        return Number.isNaN(f) ? 0 : f;
    }
    catch {
        return 0;
    }
};
