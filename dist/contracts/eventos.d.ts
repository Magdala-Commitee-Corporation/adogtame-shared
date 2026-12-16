import { z } from "zod";
export declare const CuentaEliminadaDatos: z.ZodObject<{
    idUsuario: z.ZodUUID;
    fechaCambio: z.ZodISODateTime;
}, z.core.$strip>;
export declare const CuentaRestauradaDatos: z.ZodObject<{
    idUsuario: z.ZodUUID;
    fechaCambio: z.ZodISODateTime;
}, z.core.$strip>;
export declare const RescatistaAprobadoDatos: z.ZodObject<{
    idSolicitud: z.ZodUUID;
    idUsuario: z.ZodUUID;
}, z.core.$strip>;
export declare const AdopcionAceptadaDatos: z.ZodObject<{
    idSolicitud: z.ZodUUID;
    idPerro: z.ZodUUID;
}, z.core.$strip>;
export declare const PerroAdoptadoDatos: z.ZodObject<{
    idPerro: z.ZodUUID;
    motivo: z.ZodString;
}, z.core.$strip>;
export declare const PerroEliminadoDatos: z.ZodObject<{
    idPerro: z.ZodUUID;
    motivo: z.ZodString;
}, z.core.$strip>;
export declare const PLANTILLAS_CORREO: readonly ["confirmarCorreo", "restablecerContrasena", "definirContrasena", "confirmarCambioCorreo", "verificacionAprobada", "verificacionRechazada"];
export type PlantillaCorreo = (typeof PLANTILLAS_CORREO)[number];
/**
 * `para`: destinatario. `datos`: variables de la plantilla (por ejemplo `{ nombre, enlace }`,
 * `{ nombre, tipo, motivo }`). No debe contener contraseñas.
 */
export declare const CorreoSolicitadoDatos: z.ZodObject<{
    plantilla: z.ZodEnum<{
        confirmarCambioCorreo: "confirmarCambioCorreo";
        confirmarCorreo: "confirmarCorreo";
        definirContrasena: "definirContrasena";
        restablecerContrasena: "restablecerContrasena";
        verificacionAprobada: "verificacionAprobada";
        verificacionRechazada: "verificacionRechazada";
    }>;
    para: z.ZodEmail;
    datos: z.ZodRecord<z.ZodString, z.ZodString>;
}, z.core.$strip>;
export declare const eventosSchemas: {
    readonly CuentaEliminada: z.ZodObject<{
        idEvento: z.ZodUUID;
        tipo: z.ZodLiteral<"CuentaEliminada">;
        fecha: z.ZodISODateTime;
        datos: z.ZodObject<{
            idUsuario: z.ZodUUID;
            fechaCambio: z.ZodISODateTime;
        }, z.core.$strip>;
    }, z.core.$strip>;
    readonly CuentaRestaurada: z.ZodObject<{
        idEvento: z.ZodUUID;
        tipo: z.ZodLiteral<"CuentaRestaurada">;
        fecha: z.ZodISODateTime;
        datos: z.ZodObject<{
            idUsuario: z.ZodUUID;
            fechaCambio: z.ZodISODateTime;
        }, z.core.$strip>;
    }, z.core.$strip>;
    readonly RescatistaAprobado: z.ZodObject<{
        idEvento: z.ZodUUID;
        tipo: z.ZodLiteral<"RescatistaAprobado">;
        fecha: z.ZodISODateTime;
        datos: z.ZodObject<{
            idSolicitud: z.ZodUUID;
            idUsuario: z.ZodUUID;
        }, z.core.$strip>;
    }, z.core.$strip>;
    readonly AdopcionAceptada: z.ZodObject<{
        idEvento: z.ZodUUID;
        tipo: z.ZodLiteral<"AdopcionAceptada">;
        fecha: z.ZodISODateTime;
        datos: z.ZodObject<{
            idSolicitud: z.ZodUUID;
            idPerro: z.ZodUUID;
        }, z.core.$strip>;
    }, z.core.$strip>;
    readonly PerroAdoptado: z.ZodObject<{
        idEvento: z.ZodUUID;
        tipo: z.ZodLiteral<"PerroAdoptado">;
        fecha: z.ZodISODateTime;
        datos: z.ZodObject<{
            idPerro: z.ZodUUID;
            motivo: z.ZodString;
        }, z.core.$strip>;
    }, z.core.$strip>;
    readonly PerroEliminado: z.ZodObject<{
        idEvento: z.ZodUUID;
        tipo: z.ZodLiteral<"PerroEliminado">;
        fecha: z.ZodISODateTime;
        datos: z.ZodObject<{
            idPerro: z.ZodUUID;
            motivo: z.ZodString;
        }, z.core.$strip>;
    }, z.core.$strip>;
    readonly CorreoSolicitado: z.ZodObject<{
        idEvento: z.ZodUUID;
        tipo: z.ZodLiteral<"CorreoSolicitado">;
        fecha: z.ZodISODateTime;
        datos: z.ZodObject<{
            plantilla: z.ZodEnum<{
                confirmarCambioCorreo: "confirmarCambioCorreo";
                confirmarCorreo: "confirmarCorreo";
                definirContrasena: "definirContrasena";
                restablecerContrasena: "restablecerContrasena";
                verificacionAprobada: "verificacionAprobada";
                verificacionRechazada: "verificacionRechazada";
            }>;
            para: z.ZodEmail;
            datos: z.ZodRecord<z.ZodString, z.ZodString>;
        }, z.core.$strip>;
    }, z.core.$strip>;
};
export type TipoEvento = keyof typeof eventosSchemas;
export type EventoDe<T extends TipoEvento> = z.infer<(typeof eventosSchemas)[T]>;
export type DatosDe<T extends TipoEvento> = EventoDe<T>["datos"];
export type Evento = {
    [T in TipoEvento]: EventoDe<T>;
}[TipoEvento];
/** Quién publica cada evento (cada servicio publica en el tema de su nombre). */
export declare const PUBLICADOR_DE: Record<TipoEvento, readonly ("auth" | "dogs" | "requests")[]>;
