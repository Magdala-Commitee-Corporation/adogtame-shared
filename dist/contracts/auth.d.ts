import { z } from "zod";
/** Datos públicos de un usuario para listados y fichas (nombre, foto, tipo de cuenta, verificación). */
export declare const PublicadorSchema: z.ZodObject<{
    idUsuario: z.ZodUUID;
    nombre: z.ZodString;
    fotoPerfilUrl: z.ZodNullable<z.ZodString>;
    tipoCuenta: z.ZodEnum<{
        ADMINISTRADOR: "ADMINISTRADOR";
        MIEMBRO: "MIEMBRO";
        REFUGIO: "REFUGIO";
        RESCATISTA: "RESCATISTA";
    }>;
    verificado: z.ZodBoolean;
    eliminado: z.ZodBoolean;
    contacto: z.ZodOptional<z.ZodObject<{
        correo: z.ZodString;
        telefono: z.ZodString;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type Publicador = z.infer<typeof PublicadorSchema>;
export declare const SolicitanteSchema: z.ZodObject<{
    idUsuario: z.ZodUUID;
    nombre: z.ZodString;
    fotoPerfilUrl: z.ZodNullable<z.ZodString>;
    telefono: z.ZodString;
    correo: z.ZodString;
    eliminado: z.ZodBoolean;
}, z.core.$strip>;
export type Solicitante = z.infer<typeof SolicitanteSchema>;
export declare const DatosRefugioSchema: z.ZodObject<{
    nombreInstitucion: z.ZodString;
    ubicacion: z.ZodString;
    telefono: z.ZodString;
    descripcion: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    fotoPerfilUrl: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    fechaCreacion: z.ZodOptional<z.ZodNullable<z.ZodISODate>>;
    paginaWeb: z.ZodOptional<z.ZodNullable<z.ZodString>>;
}, z.core.$strip>;
/** Operaciones internas de `Auth` (adog_MS.md §3.4). `lectura`: seguras de repetir. */
export declare const operacionesAuth: {
    /** La usa el autorizador. Devuelve la identidad y actualiza la última actividad; `null` si no hay sesión válida. */
    readonly validarSesion: {
        readonly lectura: true;
        readonly args: z.ZodObject<{
            token: z.ZodString;
        }, z.core.$strip>;
        readonly resultado: z.ZodObject<{
            identidad: z.ZodNullable<z.ZodObject<{
                idUsuario: z.ZodUUID;
                rol: z.ZodEnum<{
                    ADMINISTRADOR: "ADMINISTRADOR";
                    MIEMBRO: "MIEMBRO";
                    REFUGIO: "REFUGIO";
                    RESCATISTA: "RESCATISTA";
                }>;
                idPersona: z.ZodNullable<z.ZodUUID>;
                idRefugio: z.ZodNullable<z.ZodUUID>;
            }, z.core.$strip>>;
        }, z.core.$strip>;
    };
    /** Datos de varios usuarios en lote. Los ids desconocidos no aparecen en la respuesta. */
    readonly obtenerPublicadores: {
        readonly lectura: true;
        readonly args: z.ZodObject<{
            ids: z.ZodArray<z.ZodUUID>;
            conContacto: z.ZodDefault<z.ZodBoolean>;
        }, z.core.$strip>;
        readonly resultado: z.ZodObject<{
            publicadores: z.ZodArray<z.ZodObject<{
                idUsuario: z.ZodUUID;
                nombre: z.ZodString;
                fotoPerfilUrl: z.ZodNullable<z.ZodString>;
                tipoCuenta: z.ZodEnum<{
                    ADMINISTRADOR: "ADMINISTRADOR";
                    MIEMBRO: "MIEMBRO";
                    REFUGIO: "REFUGIO";
                    RESCATISTA: "RESCATISTA";
                }>;
                verificado: z.ZodBoolean;
                eliminado: z.ZodBoolean;
                contacto: z.ZodOptional<z.ZodObject<{
                    correo: z.ZodString;
                    telefono: z.ZodString;
                }, z.core.$strip>>;
            }, z.core.$strip>>;
        }, z.core.$strip>;
    };
    /** Nombre, foto y contacto vigentes de los solicitantes (RN-30), en lote. */
    readonly obtenerContactoSolicitante: {
        readonly lectura: true;
        readonly args: z.ZodObject<{
            ids: z.ZodArray<z.ZodUUID>;
        }, z.core.$strip>;
        readonly resultado: z.ZodObject<{
            solicitantes: z.ZodArray<z.ZodObject<{
                idUsuario: z.ZodUUID;
                nombre: z.ZodString;
                fotoPerfilUrl: z.ZodNullable<z.ZodString>;
                telefono: z.ZodString;
                correo: z.ZodString;
                eliminado: z.ZodBoolean;
            }, z.core.$strip>>;
        }, z.core.$strip>;
    };
    /** ¿El correo pertenece a una cuenta, activa o eliminada? */
    readonly existeCuentaConCorreo: {
        readonly lectura: true;
        readonly args: z.ZodObject<{
            correo: z.ZodPipe<z.ZodString, z.ZodEmail>;
        }, z.core.$strip>;
        readonly resultado: z.ZodObject<{
            existe: z.ZodBoolean;
        }, z.core.$strip>;
    };
    /** Escritura idempotente por `idSolicitud` (flujo F2). Error `CONFLICTO` si el correo ya está en uso. */
    readonly crearCuentaRefugio: {
        readonly lectura: false;
        readonly args: z.ZodObject<{
            idSolicitud: z.ZodUUID;
            correo: z.ZodPipe<z.ZodString, z.ZodEmail>;
            refugio: z.ZodObject<{
                nombreInstitucion: z.ZodString;
                ubicacion: z.ZodString;
                telefono: z.ZodString;
                descripcion: z.ZodOptional<z.ZodNullable<z.ZodString>>;
                fotoPerfilUrl: z.ZodOptional<z.ZodNullable<z.ZodString>>;
                fechaCreacion: z.ZodOptional<z.ZodNullable<z.ZodISODate>>;
                paginaWeb: z.ZodOptional<z.ZodNullable<z.ZodString>>;
            }, z.core.$strip>;
        }, z.core.$strip>;
        readonly resultado: z.ZodObject<{
            idUsuario: z.ZodUUID;
            idRefugio: z.ZodUUID;
            creada: z.ZodBoolean;
        }, z.core.$strip>;
    };
};
