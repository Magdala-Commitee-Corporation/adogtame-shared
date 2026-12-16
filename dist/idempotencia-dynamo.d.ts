import { GetCommand, PutCommand } from "@aws-sdk/lib-dynamodb";
import type { Idempotencia } from "./events.js";
/** Lo mínimo que necesita de un `DynamoDBDocumentClient` (así se puede reemplazar en las pruebas). */
export interface ClienteDocumentos {
    send(comando: GetCommand | PutCommand): Promise<{
        Item?: Record<string, unknown>;
    } | unknown>;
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
export declare const crearIdempotenciaDynamo: (cliente: ClienteDocumentos, tabla: string, opciones?: OpcionesIdempotenciaDynamo) => Idempotencia;
