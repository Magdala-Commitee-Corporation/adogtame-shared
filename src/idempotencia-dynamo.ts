import { GetCommand, PutCommand } from "@aws-sdk/lib-dynamodb";
import type { Idempotencia } from "./events.js";

/** Lo mínimo que necesita de un `DynamoDBDocumentClient` (así se puede reemplazar en las pruebas). */
export interface ClienteDocumentos {
  send(comando: GetCommand | PutCommand): Promise<{ Item?: Record<string, unknown> } | unknown>;
}

export interface OpcionesIdempotenciaDynamo {
  /** Prefijo de la clave `pk`. Por omisión `EVENT#`. */
  prefijo?: string;
  /** Días que se recuerda un evento (TTL en el atributo `expiraEn`). Por omisión 7. */
  dias?: number;
  ahora?: () => Date;
}

/**
 * Idempotencia por `idEvento` en una tabla de DynamoDB con clave `pk` y TTL `expiraEn`: guarda `EVENT#<id>`.
 * Sirve cuando el consumidor no debe despertar Aurora solo para saber si ya procesó un evento (Auth).
 */
export const crearIdempotenciaDynamo = (cliente: ClienteDocumentos, tabla: string, opciones: OpcionesIdempotenciaDynamo = {}): Idempotencia => {
  const prefijo = opciones.prefijo ?? "EVENT#";
  const segundos = (opciones.dias ?? 7) * 24 * 60 * 60;
  const ahora = opciones.ahora ?? (() => new Date());
  return {
    async yaProcesado(idEvento) {
      const r = (await cliente.send(new GetCommand({ TableName: tabla, Key: { pk: `${prefijo}${idEvento}` }, ConsistentRead: true }))) as { Item?: unknown };
      return !!r.Item;
    },
    async marcarProcesado(idEvento) {
      await cliente.send(
        new PutCommand({ TableName: tabla, Item: { pk: `${prefijo}${idEvento}`, expiraEn: Math.floor(ahora().getTime() / 1000) + segundos } }),
      );
    },
  };
};
