/** Contrato de errores común (adog_MS.md §2.3): `{ codigo, mensaje, detalles? }`. */
export type EstadoError = 400 | 401 | 403 | 404 | 409 | 429 | 500 | 502 | 503 | 504;
/** Códigos estables del contrato. Un servicio puede añadir códigos de negocio propios (p. ej. `CORREO_EN_USO`) con su estado. */
export declare const CODIGOS: {
    readonly VALIDACION: 400;
    readonly NO_AUTENTICADO: 401;
    readonly SIN_PERMISO: 403;
    readonly NO_ENCONTRADO: 404;
    readonly CONFLICTO: 409;
    readonly LIMITE_EXCEDIDO: 429;
    readonly DEPENDENCIA_NO_DISPONIBLE: 503;
    readonly ERROR_INTERNO: 500;
};
export interface DetalleError {
    campo: string;
    mensaje: string;
}
export interface CuerpoError {
    codigo: string;
    mensaje: string;
    detalles?: DetalleError[];
}
export declare class ApiError extends Error {
    readonly status: EstadoError;
    readonly codigo: string;
    readonly detalles?: DetalleError[] | undefined;
    constructor(status: EstadoError, codigo: string, mensaje: string, detalles?: DetalleError[] | undefined);
    cuerpo(): CuerpoError;
}
export declare const validacion: (mensaje?: string, detalles?: DetalleError[]) => ApiError;
export declare const noAutenticado: (mensaje?: string) => ApiError;
export declare const sinPermiso: (mensaje?: string) => ApiError;
export declare const noEncontrado: (mensaje?: string) => ApiError;
export declare const conflicto: (mensaje: string, codigo?: string) => ApiError;
export declare const limiteExcedido: (mensaje?: string) => ApiError;
export declare const dependenciaNoDisponible: (estado?: 502 | 503 | 504, mensaje?: string) => ApiError;
export declare const errorInterno: () => ApiError;
/** Estado HTTP de un código del contrato (los desconocidos se tratan como 500). */
export declare const estadoDeCodigo: (codigo: string) => EstadoError;
/** Código SQLSTATE de PostgreSQL, buscando dentro de las capas de Drizzle y de la Data API. */
export declare const codigoPg: (error: unknown) => string | undefined;
export declare const esViolacionUnica: (error: unknown) => boolean;
/** La Data API no pudo llegar a la base (reanudándose, saturada, etc.). */
export declare const esBaseNoDisponible: (error: unknown) => boolean;
