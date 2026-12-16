import { Hono, type ErrorHandler } from "hono";
import { HTTPException } from "hono/http-exception";
import { ZodError } from "zod";
import { ApiError, dependenciaNoDisponible, errorInterno, esBaseNoDisponible, noEncontrado } from "./errors.js";
import { type EntornoIdentidad, identidad, verificarOrigen } from "./identity.js";
import { type Logger, crearLogger } from "./logger.js";
import { detallesDeZod } from "./parsear.js";

/**
 * `app.onError(manejarErrores(...))`: responde `{ codigo, mensaje, detalles? }` para `ApiError`,
 * errores de zod (400), `HTTPException` de Hono, base no disponible (503) y cualquier otro (500
 * sin detalles internos).
 */
export const manejarErrores =
  (servicio: string, logger: Logger = crearLogger(servicio)): ErrorHandler =>
  (error, c) => {
    if (error instanceof ApiError) return c.json(error.cuerpo(), error.status);
    if (error instanceof ZodError) {
      return c.json({ codigo: "VALIDACION", mensaje: "Los datos enviados no son válidos.", detalles: detallesDeZod(error) }, 400);
    }
    if (error instanceof HTTPException) {
      const status = error.status === 401 ? 401 : error.status === 403 ? 403 : error.status === 404 ? 404 : 400;
      const codigo = { 400: "VALIDACION", 401: "NO_AUTENTICADO", 403: "SIN_PERMISO", 404: "NO_ENCONTRADO" }[status];
      return c.json({ codigo, mensaje: status === 400 ? "La petición no es válida." : error.message }, status);
    }
    if (esBaseNoDisponible(error)) {
      const e = dependenciaNoDisponible();
      return c.json(e.cuerpo(), e.status);
    }
    logger.error("error no controlado", { error: String(error), stack: (error as Error).stack });
    const e = errorInterno();
    return c.json(e.cuerpo(), e.status);
  };

/** Respuesta 404 con el contrato de errores. */
export const rutaNoEncontrada = () => {
  const e = noEncontrado();
  return Response.json(e.cuerpo(), { status: e.status });
};

/**
 * Crea la app de Hono de un servicio ya configurada: middleware `identidad()` en todas las rutas,
 * comprobación de `Origin` contra CSRF (`verificarOrigen`; `origenes: false` la desactiva),
 * `onError` y `notFound` con el contrato de errores. Las rutas públicas ven `c.var.identidad` (o `null`).
 */
export const crearApp = <E extends EntornoIdentidad = EntornoIdentidad>(
  servicio: string,
  logger?: Logger,
  opciones: { origenes?: readonly string[] | false } = {},
) => {
  const app = new Hono<E>();
  app.use("*", identidad<E>());
  if (opciones.origenes !== false) app.use("*", verificarOrigen(opciones.origenes));
  app.onError(manejarErrores(servicio, logger));
  app.notFound(() => rutaNoEncontrada());
  return app;
};
