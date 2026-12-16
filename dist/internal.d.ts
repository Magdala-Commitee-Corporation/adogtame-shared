import { LambdaClient } from "@aws-sdk/client-lambda";
import type { z } from "zod";
import { type Contratos, type Servicio } from "./contracts/index.js";
import { type CuerpoError } from "./errors.js";
import { type Logger } from "./logger.js";
/** Servicios que pueden llamar (el autorizador de `Auth` también se identifica como `authorizer`). */
export type Llamante = Servicio | "authorizer";
export declare const LLAMANTES: readonly Llamante[];
/** Carga de una llamada interna (adog_ARCH.md §4.3). */
export interface SolicitudInterna {
    op: string;
    args: unknown;
    caller: Llamante;
    requestId: string;
}
export type RespuestaInterna<T = unknown> = {
    ok: true;
    data: T;
} | {
    ok: false;
    error: {
        codigo: string;
        mensaje: string;
        detalles?: CuerpoError["detalles"];
    };
};
type OperacionesDe<S extends Servicio> = Contratos[S];
export type NombreOp<S extends Servicio> = keyof OperacionesDe<S> & string;
export type ArgsDe<S extends Servicio, O extends NombreOp<S>> = z.input<OperacionesDe<S>[O] extends {
    args: infer A extends z.ZodType;
} ? A : never>;
export type ResultadoDe<S extends Servicio, O extends NombreOp<S>> = z.output<OperacionesDe<S>[O] extends {
    resultado: infer R extends z.ZodType;
} ? R : never>;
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
export declare const crearClienteInterno: <S extends Servicio>(servicio: S, opciones: OpcionesCliente) => ClienteInterno<S>;
export interface ContextoOperacion {
    caller: Llamante;
    requestId: string;
}
export type ImplementacionesInternas<S extends Servicio> = {
    [O in NombreOp<S>]: (args: z.output<OperacionesDe<S>[O] extends {
        args: infer A extends z.ZodType;
    } ? A : never>, ctx: ContextoOperacion) => Promise<ResultadoDe<S, O>> | ResultadoDe<S, O>;
};
/**
 * Crea el manejador de la Lambda `Internal` de un servicio. Valida `caller` (debe ser un servicio
 * de Adogtame), valida los argumentos con el contrato y traduce `ApiError` a `{ ok: false, error }`.
 * Un error no previsto responde `ERROR_INTERNO` sin detalles.
 *
 * @example
 * export const handler = crearManejadorInterno("dogs", { consultarPerros: async ({ ids }) => ({ perros: [] }), ... });
 */
export declare const crearManejadorInterno: <S extends Servicio>(servicio: S, operaciones: ImplementacionesInternas<S>, opciones?: {
    logger?: Logger;
}) => (evento: SolicitudInterna) => Promise<RespuestaInterna>;
export {};
