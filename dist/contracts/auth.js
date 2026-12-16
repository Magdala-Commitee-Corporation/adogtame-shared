import { z } from "zod";
import { IdSchema, IdentidadSchema, LoteIdsSchema, RolSchema } from "./comun.js";
const CorreoSchema = z.string().trim().toLowerCase().pipe(z.email().max(120));
/** Datos públicos de un usuario para listados y fichas (nombre, foto, tipo de cuenta, verificación). */
export const PublicadorSchema = z.object({
    idUsuario: IdSchema,
    /** Nombre de la persona o del refugio. */
    nombre: z.string(),
    fotoPerfilUrl: z.string().nullable(),
    tipoCuenta: RolSchema,
    /** `true` para RESCATISTA y REFUGIO verificados (insignia). */
    verificado: z.boolean(),
    /** Cuenta dada de baja; el llamante decide cómo mostrarla. */
    eliminado: z.boolean(),
    /** Solo si se pidió `conContacto` (RN-15: con sesión). */
    contacto: z.object({ correo: z.string(), telefono: z.string() }).optional(),
});
export const SolicitanteSchema = z.object({
    idUsuario: IdSchema,
    nombre: z.string(),
    fotoPerfilUrl: z.string().nullable(),
    /** Teléfono vigente (RN-30). */
    telefono: z.string(),
    correo: z.string(),
    eliminado: z.boolean(),
});
export const DatosRefugioSchema = z.object({
    nombreInstitucion: z.string().trim().min(1).max(120),
    ubicacion: z.string().trim().min(1).max(255),
    telefono: z.string().regex(/^09\d{8}$/),
    descripcion: z.string().max(500).nullish(),
    fotoPerfilUrl: z.string().max(255).nullish(),
    fechaCreacion: z.iso.date().nullish(),
    paginaWeb: z.string().max(255).nullish(),
});
/** Operaciones internas de `Auth` (adog_MS.md §3.4). `lectura`: seguras de repetir. */
export const operacionesAuth = {
    /** La usa el autorizador. Devuelve la identidad y actualiza la última actividad; `null` si no hay sesión válida. */
    validarSesion: {
        lectura: true,
        args: z.object({ token: z.string().min(1).max(200) }),
        resultado: z.object({ identidad: IdentidadSchema.nullable() }),
    },
    /** Datos de varios usuarios en lote. Los ids desconocidos no aparecen en la respuesta. */
    obtenerPublicadores: {
        lectura: true,
        args: z.object({ ids: LoteIdsSchema, conContacto: z.boolean().default(false) }),
        resultado: z.object({ publicadores: z.array(PublicadorSchema) }),
    },
    /** Nombre, foto y contacto vigentes de los solicitantes (RN-30), en lote. */
    obtenerContactoSolicitante: {
        lectura: true,
        args: z.object({ ids: LoteIdsSchema }),
        resultado: z.object({ solicitantes: z.array(SolicitanteSchema) }),
    },
    /** ¿El correo pertenece a una cuenta, activa o eliminada? */
    existeCuentaConCorreo: {
        lectura: true,
        args: z.object({ correo: CorreoSchema }),
        resultado: z.object({ existe: z.boolean() }),
    },
    /** Escritura idempotente por `idSolicitud` (flujo F2). Error `CONFLICTO` si el correo ya está en uso. */
    crearCuentaRefugio: {
        lectura: false,
        args: z.object({ idSolicitud: IdSchema, correo: CorreoSchema, refugio: DatosRefugioSchema }),
        resultado: z.object({ idUsuario: IdSchema, idRefugio: IdSchema, creada: z.boolean() }),
    },
};
