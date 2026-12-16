/**
 * Registro estructurado en JSON (una línea por entrada). Nunca escribe
 * contraseñas, tokens ni cookies, y recorta correos y teléfonos (RNF-08).
 */
export declare const enmascararCorreo: (correo: string) => string;
export declare const enmascararTelefono: (telefono: string) => string;
/** Copia un valor ocultando secretos y datos de contacto (profundidad máxima 4). */
export declare const limpiar: (valor: unknown, nivel?: number) => unknown;
export type Nivel = "debug" | "info" | "warn" | "error";
export interface Logger {
    debug(mensaje: string, campos?: Record<string, unknown>): void;
    info(mensaje: string, campos?: Record<string, unknown>): void;
    warn(mensaje: string, campos?: Record<string, unknown>): void;
    error(mensaje: string, campos?: Record<string, unknown>): void;
    /** Logger con campos fijos adicionales (por ejemplo `requestId`). */
    con(campos: Record<string, unknown>): Logger;
}
export declare const crearLogger: (servicio: string, base?: Record<string, unknown>, escribir?: (linea: string) => void, nivelMinimo?: Nivel) => Logger;
