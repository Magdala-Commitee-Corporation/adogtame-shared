import { z } from "zod";
/** Teléfono ecuatoriano: 10 dígitos que inician con 09 (RN). */
export declare const TELEFONO_REGEX: RegExp;
export declare const telefonoSchema: z.ZodString;
export declare const esTelefonoValido: (valor: string) => boolean;
/** Texto recortado de 1 a `max` caracteres. */
export declare const textoSchema: (max: number) => z.ZodString;
/** Texto opcional recortado (acepta `null`). */
export declare const textoOpcionalSchema: (max: number) => z.ZodOptional<z.ZodNullable<z.ZodString>>;
/** Correo en minúsculas, máximo 120 caracteres. */
export declare const correoSchema: z.ZodPipe<z.ZodString, z.ZodEmail>;
/** Edad en años cumplidos a una fecha (`YYYY-MM-DD`). */
export declare const edadEnAnios: (fechaNacimiento: string, hoy?: Date) => number;
export declare const esMayorDeEdad: (fechaNacimiento: string, hoy?: Date) => boolean;
/** Fecha `YYYY-MM-DD` de una persona mayor de 18 años. */
export declare const fechaNacimientoAdultaSchema: z.ZodISODate;
/**
 * Sanitiza un texto libre (RNF-21): normaliza Unicode, elimina caracteres de control
 * (salvo salto de línea y tabulación), etiquetas HTML y recorta espacios.
 */
export declare const sanitizarTexto: (valor: string) => string;
/** Versión de `textoSchema` que además sanitiza. */
export declare const textoSeguroSchema: (max: number) => z.ZodPipe<z.ZodPipe<z.ZodString, z.ZodTransform<string, string>>, z.ZodString>;
