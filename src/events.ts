import { PublishCommand, SNSClient } from "@aws-sdk/client-sns";
import type { SQSBatchResponse, SQSEvent } from "aws-lambda";
import { type EventoDe, type TipoEvento, eventosSchemas } from "./contracts/eventos.js";
import { type Logger, crearLogger } from "./logger.js";

/** Evento listo para publicar: `{ idEvento, tipo, fecha, datos }` (adog_ARCH.md §4.2). */
export interface EventoSalida {
  idEvento: string;
  tipo: string;
  fecha: string;
  datos: unknown;
}

/** Publica un evento; resuelve cuando el broker lo aceptó. */
export type Publicador = (evento: EventoSalida) => Promise<void>;

/**
 * Publicador de SNS. El cuerpo es el evento en JSON y el atributo de mensaje `tipo` permite que cada
 * cola filtre por tipo. `topicArn` viene de SSM `/adogtame/<stage>/topics/<servicio>-events-arn`.
 */
export const crearPublicadorSns = (topicArn: string, cliente: Pick<SNSClient, "send"> = new SNSClient({})): Publicador =>
  async (evento) => {
    await cliente.send(
      new PublishCommand({
        TopicArn: topicArn,
        Message: JSON.stringify({ idEvento: evento.idEvento, tipo: evento.tipo, fecha: evento.fecha, datos: evento.datos }),
        MessageAttributes: { tipo: { DataType: "String", StringValue: evento.tipo } },
      }),
    );
  };

// ---------- Consumidor ----------

/** Gancho de idempotencia: el servicio guarda los `idEvento` ya procesados. */
export interface Idempotencia {
  yaProcesado(idEvento: string): Promise<boolean>;
  marcarProcesado(idEvento: string): Promise<void>;
}

/** Gancho de orden: última fecha aplicada por entidad (por ejemplo `idUsuario`). */
export interface OrdenPorFecha {
  ultimaFecha(clave: string): Promise<string | undefined>;
  guardarFecha(clave: string, fecha: string): Promise<void>;
}

export type ManejadorEvento<T extends TipoEvento> = (evento: EventoDe<T>) => Promise<void>;

export interface ManejadorConOrden<T extends TipoEvento> {
  /** Clave de la entidad afectada: se ignoran los eventos más antiguos que el último aplicado a ella. */
  entidad: (evento: EventoDe<T>) => string;
  aplicar: ManejadorEvento<T>;
}

export type Manejadores = { [T in TipoEvento]?: ManejadorEvento<T> | ManejadorConOrden<T> };

export interface OpcionesConsumidor {
  servicio: string;
  manejadores: Manejadores;
  idempotencia?: Idempotencia;
  orden?: OrdenPorFecha;
  logger?: Logger;
}

/** Saca el evento de un registro de SQS (notificación de SNS o entrega sin envoltorio). */
export const leerEvento = (cuerpo: string): { evento: unknown; tipoAtributo?: string } => {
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
export const crearConsumidorSqs = (opciones: OpcionesConsumidor) => {
  const logger = opciones.logger ?? crearLogger(opciones.servicio);

  const procesar = async (cuerpo: string, messageId: string) => {
    const { evento: crudo, tipoAtributo } = leerEvento(cuerpo);
    const tipo = ((crudo as { tipo?: string })?.tipo ?? tipoAtributo) as TipoEvento | undefined;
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
    const evento = analizado.data as EventoDe<typeof tipo>;
    if (await opciones.idempotencia?.yaProcesado(evento.idEvento)) {
      logger.info("evento repetido", { tipo, idEvento: evento.idEvento });
      return;
    }
    const { aplicar, entidad } = typeof manejador === "function" ? { aplicar: manejador, entidad: undefined } : manejador;
    const clave = entidad?.(evento as never);
    if (clave && opciones.orden) {
      const ultima = await opciones.orden.ultimaFecha(clave);
      if (ultima && Date.parse(evento.fecha) < Date.parse(ultima)) {
        logger.info("evento más antiguo que el último aplicado, se ignora", { tipo, idEvento: evento.idEvento });
        await opciones.idempotencia?.marcarProcesado(evento.idEvento);
        return;
      }
    }
    await (aplicar as (e: unknown) => Promise<void>)(evento);
    if (clave && opciones.orden) await opciones.orden.guardarFecha(clave, evento.fecha);
    await opciones.idempotencia?.marcarProcesado(evento.idEvento);
    logger.info("evento aplicado", { tipo, idEvento: evento.idEvento });
  };

  return async (event: SQSEvent): Promise<SQSBatchResponse> => {
    // Por fecha del evento, para que dentro de un lote se apliquen en orden.
    const registros = [...event.Records].sort((a, b) => fechaDe(a.body) - fechaDe(b.body));
    const fallidos: { itemIdentifier: string }[] = [];
    for (const registro of registros) {
      try {
        await procesar(registro.body, registro.messageId);
      } catch (error) {
        logger.error("falló el procesamiento de un evento", { messageId: registro.messageId, error: String(error) });
        fallidos.push({ itemIdentifier: registro.messageId });
      }
    }
    return { batchItemFailures: fallidos };
  };
};

const fechaDe = (cuerpo: string) => {
  try {
    const f = Date.parse((leerEvento(cuerpo).evento as { fecha?: string }).fecha ?? "");
    return Number.isNaN(f) ? 0 : f;
  } catch {
    return 0;
  }
};
