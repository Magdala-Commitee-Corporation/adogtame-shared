import type { z } from "zod";
import { ApiError, type DetalleError, validacion } from "./errors.js";

export const detallesDeZod = (error: z.ZodError): DetalleError[] =>
  error.issues.map((i) => ({ campo: i.path.join("."), mensaje: i.message }));

/** Valida un valor con un esquema de zod; si falla lanza `VALIDACION` con el detalle por campo. */
export const parsear = <S extends z.ZodType>(esquema: S, valor: unknown): z.output<S> => {
  const r = esquema.safeParse(valor);
  if (!r.success) throw validacion(undefined, detallesDeZod(r.error));
  return r.data;
};

/**
 * Detalles por campo para un esquema `strict`: a diferencia de `detallesDeZod`, una clave desconocida se
 * informa con su propio nombre (`correo`, `rol`...) para que el cliente sepa qué campo no se puede enviar.
 * `prefijosOmitidos` quita segmentos de la ruta (por ejemplo `"body"`).
 */
export const detallesDeCampos = (error: z.ZodError, prefijosOmitidos: string[] = []): DetalleError[] =>
  error.issues.flatMap((i) => {
    const ruta = i.path.filter((p) => !prefijosOmitidos.includes(String(p))).map(String);
    if (i.code === "unrecognized_keys") {
      return i.keys.map((k) => ({ campo: [...ruta, k].join("."), mensaje: "Este campo no se puede enviar." }));
    }
    return [{ campo: ruta.join("."), mensaje: i.message }];
  });

/** Como `parsear`, pero con `detallesDeCampos` y el mensaje «Revisa los datos ingresados.». */
export const parsearCampos = <S extends z.ZodType>(esquema: S, valor: unknown, prefijosOmitidos: string[] = []): z.output<S> => {
  const r = esquema.safeParse(valor);
  if (r.success) return r.data;
  throw new ApiError(400, "VALIDACION", "Revisa los datos ingresados.", detallesDeCampos(r.error, prefijosOmitidos));
};
