/** Contrato de errores común (adog_MS.md §2.3): `{ codigo, mensaje, detalles? }`. */

export type EstadoError = 400 | 401 | 403 | 404 | 409 | 429 | 500 | 502 | 503 | 504;

/** Códigos estables del contrato. Un servicio puede añadir códigos de negocio propios (p. ej. `CORREO_EN_USO`) con su estado. */
export const CODIGOS = {
  VALIDACION: 400,
  NO_AUTENTICADO: 401,
  SIN_PERMISO: 403,
  NO_ENCONTRADO: 404,
  CONFLICTO: 409,
  LIMITE_EXCEDIDO: 429,
  DEPENDENCIA_NO_DISPONIBLE: 503,
  ERROR_INTERNO: 500,
} as const;

export interface DetalleError {
  campo: string;
  mensaje: string;
}

export interface CuerpoError {
  codigo: string;
  mensaje: string;
  detalles?: DetalleError[];
}

export class ApiError extends Error {
  constructor(
    readonly status: EstadoError,
    readonly codigo: string,
    mensaje: string,
    readonly detalles?: DetalleError[],
  ) {
    super(mensaje);
    this.name = "ApiError";
  }

  cuerpo(): CuerpoError {
    return { codigo: this.codigo, mensaje: this.message, ...(this.detalles?.length ? { detalles: this.detalles } : {}) };
  }
}

export const validacion = (mensaje = "Los datos enviados no son válidos.", detalles?: DetalleError[]) =>
  new ApiError(400, "VALIDACION", mensaje, detalles);
export const noAutenticado = (mensaje = "Debes iniciar sesión para continuar.") =>
  new ApiError(401, "NO_AUTENTICADO", mensaje);
export const sinPermiso = (mensaje = "No tienes permiso para realizar esta acción.") =>
  new ApiError(403, "SIN_PERMISO", mensaje);
export const noEncontrado = (mensaje = "El recurso no existe.") => new ApiError(404, "NO_ENCONTRADO", mensaje);
export const conflicto = (mensaje: string, codigo = "CONFLICTO") => new ApiError(409, codigo, mensaje);
export const limiteExcedido = (mensaje = "Demasiadas peticiones. Intenta de nuevo en unos minutos.") =>
  new ApiError(429, "LIMITE_EXCEDIDO", mensaje);
export const dependenciaNoDisponible = (
  estado: 502 | 503 | 504 = 503,
  mensaje = "El servicio no está disponible en este momento. Intenta de nuevo.",
) => new ApiError(estado, "DEPENDENCIA_NO_DISPONIBLE", mensaje);
export const errorInterno = () => new ApiError(500, "ERROR_INTERNO", "Ocurrió un error inesperado.");

/** Estado HTTP de un código del contrato (los desconocidos se tratan como 500). */
export const estadoDeCodigo = (codigo: string): EstadoError =>
  (CODIGOS as Record<string, EstadoError>)[codigo] ?? 500;

type Envuelto = { code?: unknown; cause?: unknown; message?: unknown; name?: unknown } | undefined;

const recorrer = (error: unknown, fn: (e: NonNullable<Envuelto>) => boolean): boolean => {
  for (let e = error as Envuelto, i = 0; e && i < 10; e = e.cause as Envuelto, i++) if (fn(e)) return true;
  return false;
};

/** Código SQLSTATE de PostgreSQL, buscando dentro de las capas de Drizzle y de la Data API. */
export const codigoPg = (error: unknown): string | undefined => {
  let encontrado: string | undefined;
  recorrer(error, (e) => {
    if (typeof e.code === "string" && /^[0-9A-Z]{5}$/.test(e.code)) return (encontrado = e.code) !== undefined;
    // La Data API solo devuelve el mensaje de PostgreSQL.
    if (typeof e.message === "string" && e.message.includes("duplicate key value violates unique constraint"))
      return (encontrado = "23505") !== undefined;
    return false;
  });
  return encontrado;
};

export const esViolacionUnica = (error: unknown) => codigoPg(error) === "23505";

/** La Data API no pudo llegar a la base (reanudándose, saturada, etc.). */
export const esBaseNoDisponible = (error: unknown) =>
  recorrer(error, (e) =>
    ["DatabaseResumingException", "DatabaseUnavailableException", "ServiceUnavailableError"].includes(e.name as string),
  );
