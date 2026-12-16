/**
 * Outbox para servicios DynamoDB (Requests): el elemento del evento se escribe en la misma
 * `TransactWriteItems` que el cambio y se publica después de la petición (sin Streams ni cron).
 *
 * Los elementos del outbox viven en la tabla del servicio con `pk = OUTBOX#<idEvento>`,
 * `sk = EVENTO` y `pendiente = "1"` (clave del índice `Pendientes`, solo para los no enviados:
 * al enviarlos se elimina el atributo, por lo que el índice solo contiene pendientes).
 */
import { type DynamoDBDocumentClient, type TransactWriteCommandInput } from "@aws-sdk/lib-dynamodb";
import type { TipoEvento } from "./contracts/eventos.js";
import type { Publicador } from "./events.js";
import { type Logger } from "./logger.js";
/** Operaciones de DynamoDB que usa el outbox (implementadas con `DynamoDBDocumentClient`; fáciles de simular). */
export interface AccesoDynamo {
    /** Consulta el índice de pendientes (los más antiguos primero, hasta `limite`). */
    consultarPendientes(tabla: string, limite: number): Promise<Record<string, unknown>[]>;
    /** Quita la marca de pendiente de un elemento. */
    marcarEnviado(tabla: string, pk: string, fechaEnvio: string): Promise<void>;
}
export declare const INDICE_PENDIENTES = "Pendientes";
export declare const MAX_POR_INVOCACION = 10;
type ItemTransaccion = NonNullable<TransactWriteCommandInput["TransactItems"]>[number];
/** Elemento `Put` del evento, para añadir a los `TransactItems` de la transacción del cambio. */
export declare const elementoOutbox: (tabla: string, tipo: TipoEvento, datos: Record<string, unknown>, { idEvento, fecha }?: {
    idEvento?: string;
    fecha?: string;
}) => ItemTransaccion;
/** Implementación de `AccesoDynamo` sobre `DynamoDBDocumentClient` (índice `Pendientes`: hash `pendiente`, range `fecha`). */
export declare const accesoDynamoDocumentClient: (cliente: DynamoDBDocumentClient) => AccesoDynamo;
export declare const crearOutboxDynamo: (acceso: AccesoDynamo, tabla: string, opciones?: {
    servicio?: string;
    logger?: Logger;
}) => {
    elemento: (tipo: TipoEvento, datos: Record<string, unknown>) => import("@aws-sdk/lib-dynamodb").TransactWriteItem;
    publicarPendientes: (publicar: Publicador) => Promise<number>;
};
export {};
