import { SNSClient } from "@aws-sdk/client-sns";
import type { SQSBatchResponse, SQSEvent } from "aws-lambda";
import { type EventoDe, type TipoEvento } from "./contracts/eventos.js";
import { type Logger } from "./logger.js";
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
export declare const crearPublicadorSns: (topicArn: string, cliente?: Pick<SNSClient, "send">) => Publicador;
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
export type Manejadores = {
    [T in TipoEvento]?: ManejadorEvento<T> | ManejadorConOrden<T>;
};
export interface OpcionesConsumidor {
    servicio: string;
    manejadores: Manejadores;
    idempotencia?: Idempotencia;
    orden?: OrdenPorFecha;
    logger?: Logger;
}
/** Saca el evento de un registro de SQS (notificación de SNS o entrega sin envoltorio). */
export declare const leerEvento: (cuerpo: string) => {
    evento: unknown;
    tipoAtributo?: string;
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
export declare const crearConsumidorSqs: (opciones: OpcionesConsumidor) => (event: SQSEvent) => Promise<SQSBatchResponse>;
