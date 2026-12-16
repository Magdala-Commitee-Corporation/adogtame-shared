import type { z } from "zod";
import { type DetalleError, validacion } from "./errors.js";

export const detallesDeZod = (error: z.ZodError): DetalleError[] =>
  error.issues.map((i) => ({ campo: i.path.join("."), mensaje: i.message }));

/** Valida un valor con un esquema de zod; si falla lanza `VALIDACION` con el detalle por campo. */
export const parsear = <S extends z.ZodType>(esquema: S, valor: unknown): z.output<S> => {
  const r = esquema.safeParse(valor);
  if (!r.success) throw validacion(undefined, detallesDeZod(r.error));
  return r.data;
};
