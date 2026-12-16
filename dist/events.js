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
/**
 * Crea el manejador de Lambda de una cola SQS. Por cada registro: valida el evento con su esquema,
 * descarta el ya procesado (`idempotencia`), descarta el más antiguo que el último aplicado a la
 * entidad (`orden`), ejecuta el manejador y marca como procesado. Los tipos sin manejador se
 * ignoran. Si un registro falla, solo ese vuelve a la cola (`batchItemFailures`); tras 5 intentos
 * va a la DLQ. Un evento con formato inválido se descarta (no se reintenta).
 *
 * @example
 * export const handler = crearConsumidorSqs({ servicio: "auth", manejadores: { RescatistaAprobado: aplicarRol } });
 */
export const crearConsumidorSqs = (opciones) => {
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
    return async (event) => {
        // Por fecha del evento, para que dentro de un lote se apliquen en orden.
        const registros = [...event.Records].sort((a, b) => fechaDe(a.body) - fechaDe(b.body));
        const fallidos = [];
        for (const registro of registros) {
            try {
                await procesar(registro.body, registro.messageId);
            }
            catch (error) {
                logger.error("falló el procesamiento de un evento", { messageId: registro.messageId, error: String(error) });
                fallidos.push({ itemIdentifier: registro.messageId });
            }
        }
        return { batchItemFailures: fallidos };
    };
};
const fechaDe = (cuerpo) => {
    try {
        const f = Date.parse(leerEvento(cuerpo).evento.fecha ?? "");
        return Number.isNaN(f) ? 0 : f;
    }
    catch {
        return 0;
    }
};
