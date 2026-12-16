import { validacion } from "./errors.js";
export const detallesDeZod = (error) => error.issues.map((i) => ({ campo: i.path.join("."), mensaje: i.message }));
/** Valida un valor con un esquema de zod; si falla lanza `VALIDACION` con el detalle por campo. */
export const parsear = (esquema, valor) => {
    const r = esquema.safeParse(valor);
    if (!r.success)
        throw validacion(undefined, detallesDeZod(r.error));
    return r.data;
};
