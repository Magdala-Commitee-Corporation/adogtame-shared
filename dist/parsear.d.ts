import type { z } from "zod";
import { type DetalleError } from "./errors.js";
export declare const detallesDeZod: (error: z.ZodError) => DetalleError[];
/** Valida un valor con un esquema de zod; si falla lanza `VALIDACION` con el detalle por campo. */
export declare const parsear: <S extends z.ZodType>(esquema: S, valor: unknown) => z.output<S>;
