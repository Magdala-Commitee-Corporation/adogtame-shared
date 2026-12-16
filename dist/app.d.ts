import { Hono, type ErrorHandler } from "hono";
import { type EntornoIdentidad } from "./identity.js";
import { type Logger } from "./logger.js";
/**
 * `app.onError(manejarErrores(...))`: responde `{ codigo, mensaje, detalles? }` para `ApiError`,
 * errores de zod (400), `HTTPException` de Hono, base no disponible (503) y cualquier otro (500
 * sin detalles internos).
 */
export declare const manejarErrores: (servicio: string, logger?: Logger) => ErrorHandler;
/** Respuesta 404 con el contrato de errores. */
export declare const rutaNoEncontrada: () => Response;
/**
 * Crea la app de Hono de un servicio ya configurada: middleware `identidad()` en todas las rutas,
 * comprobación de `Origin` contra CSRF (`verificarOrigen`; `origenes: false` la desactiva),
 * `onError` y `notFound` con el contrato de errores. Las rutas públicas ven `c.var.identidad` (o `null`).
 */
export declare const crearApp: <E extends EntornoIdentidad = EntornoIdentidad>(servicio: string, logger?: Logger, opciones?: {
    origenes?: readonly string[] | false;
}) => Hono<E, import("hono/types").BlankSchema, "/">;
