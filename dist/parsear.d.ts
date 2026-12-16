import type { z } from "zod";
import { type DetalleError } from "./errors.js";
export declare const detallesDeZod: (error: z.ZodError) => DetalleError[];
/** Valida un valor con un esquema de zod; si falla lanza `VALIDACION` con el detalle por campo. */
export declare const parsear: <S extends z.ZodType>(esquema: S, valor: unknown) => z.output<S>;
/**
 * Detalles por campo para un esquema `strict`: a diferencia de `detallesDeZod`, una clave desconocida se
 * informa con su propio nombre (`correo`, `rol`...) para que el cliente sepa qué campo no se puede enviar.
 * `prefijosOmitidos` quita segmentos de la ruta (por ejemplo `"body"`).
 */
export declare const detallesDeCampos: (error: z.ZodError, prefijosOmitidos?: string[]) => DetalleError[];
/** Como `parsear`, pero con `detallesDeCampos` y el mensaje «Revisa los datos ingresados.». */
export declare const parsearCampos: <S extends z.ZodType>(esquema: S, valor: unknown, prefijosOmitidos?: string[]) => z.output<S>;
