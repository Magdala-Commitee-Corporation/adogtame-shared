/**
 * Outbox para servicios DynamoDB (Requests): el elemento del evento se escribe en la misma
 * `TransactWriteItems` que el cambio y se publica después de la petición (sin Streams ni cron).
 *
 * Los elementos del outbox viven en la tabla del servicio con `pk = OUTBOX#<idEvento>`,
 * `sk = EVENTO` y `pendiente = "1"` (clave del índice `Pendientes`, solo para los no enviados:
 * al enviarlos se elimina el atributo, por lo que el índice solo contiene pendientes).
 */
import { type DynamoDBDocumentClient, QueryCommand, type TransactWriteCommandInput, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import type { TipoEvento } from "./contracts/eventos.js";
import type { EventoSalida, Publicador } from "./events.js";
import { type Logger, crearLogger } from "./logger.js";

/** Operaciones de DynamoDB que usa el outbox (implementadas con `DynamoDBDocumentClient`; fáciles de simular). */
export interface AccesoDynamo {
  /** Consulta el índice de pendientes (los más antiguos primero, hasta `limite`). */
  consultarPendientes(tabla: string, limite: number): Promise<Record<string, unknown>[]>;
  /** Quita la marca de pendiente de un elemento. */
  marcarEnviado(tabla: string, pk: string, fechaEnvio: string): Promise<void>;
}

export const INDICE_PENDIENTES = "Pendientes";
export const MAX_POR_INVOCACION = 10;

type ItemTransaccion = NonNullable<TransactWriteCommandInput["TransactItems"]>[number];

/** Elemento `Put` del evento, para añadir a los `TransactItems` de la transacción del cambio. */
export const elementoOutbox = (
  tabla: string,
  tipo: TipoEvento,
  datos: Record<string, unknown>,
  { idEvento = crypto.randomUUID(), fecha = new Date().toISOString() }: { idEvento?: string; fecha?: string } = {},
): ItemTransaccion => ({
  Put: {
    TableName: tabla,
    Item: { pk: `OUTBOX#${idEvento}`, sk: "EVENTO", idEvento, tipo, fecha, datos, pendiente: "1" },
    ConditionExpression: "attribute_not_exists(pk)",
  },
});

/** Implementación de `AccesoDynamo` sobre `DynamoDBDocumentClient` (índice `Pendientes`: hash `pendiente`, range `fecha`). */
export const accesoDynamoDocumentClient = (cliente: DynamoDBDocumentClient): AccesoDynamo => ({
  async consultarPendientes(tabla, limite) {
    const r = await cliente.send(
      new QueryCommand({
        TableName: tabla,
        IndexName: INDICE_PENDIENTES,
        KeyConditionExpression: "pendiente = :p",
        ExpressionAttributeValues: { ":p": "1" },
        Limit: limite,
        ScanIndexForward: true,
      }),
    );
    return (r.Items ?? []) as Record<string, unknown>[];
  },
  async marcarEnviado(tabla, pk, fechaEnvio) {
    await cliente.send(
      new UpdateCommand({
        TableName: tabla,
        Key: { pk, sk: "EVENTO" },
        UpdateExpression: "REMOVE pendiente SET fechaEnvio = :f",
        ExpressionAttributeValues: { ":f": fechaEnvio },
      }),
    );
  },
});

export const crearOutboxDynamo = (
  acceso: AccesoDynamo,
  tabla: string,
  opciones: { servicio?: string; logger?: Logger } = {},
) => {
  const logger = opciones.logger ?? crearLogger(opciones.servicio ?? "outbox");

  /** Publica los eventos pendientes, el más antiguo primero. Se detiene en el primer fallo. */
  const publicarPendientes = async (publicar: Publicador): Promise<number> => {
    const items = await acceso.consultarPendientes(tabla, MAX_POR_INVOCACION);
    let enviados = 0;
    for (const item of items) {
      const evento: EventoSalida = {
        idEvento: String(item.idEvento),
        tipo: String(item.tipo),
        fecha: String(item.fecha),
        datos: item.datos,
      };
      try {
        await publicar(evento);
      } catch (error) {
        logger.error("falló la publicación del evento", { idEvento: evento.idEvento, error: String(error) });
        break;
      }
      await acceso.marcarEnviado(tabla, String(item.pk), new Date().toISOString());
      enviados++;
    }
    return enviados;
  };

  return { elemento: (tipo: TipoEvento, datos: Record<string, unknown>) => elementoOutbox(tabla, tipo, datos), publicarPendientes };
};
