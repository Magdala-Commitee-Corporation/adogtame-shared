import { z } from "zod";
export declare const SERVICIOS: readonly ["auth", "dogs", "requests", "recommendation"];
export type Servicio = (typeof SERVICIOS)[number];
export declare const ROLES: readonly ["MIEMBRO", "RESCATISTA", "REFUGIO", "ADMINISTRADOR"];
export type Rol = (typeof ROLES)[number];
export declare const RolSchema: z.ZodEnum<{
    ADMINISTRADOR: "ADMINISTRADOR";
    MIEMBRO: "MIEMBRO";
    REFUGIO: "REFUGIO";
    RESCATISTA: "RESCATISTA";
}>;
export declare const IdSchema: z.ZodUUID;
/** Fecha y hora ISO 8601. */
export declare const FechaIsoSchema: z.ZodISODateTime;
/** Máximo de ids por llamada en lote (adog_MS.md §2.4). */
export declare const MAX_LOTE = 100;
export declare const LoteIdsSchema: z.ZodArray<z.ZodUUID>;
/**
 * Identidad de una petición (adog_MS.md §2.1) tal como la entrega el
 * autorizador: cadenas vacías para un visitante. Los servicios no la leen
 * directamente, usan el middleware `identidad()`.
 */
export declare const ContextoAutorizadorSchema: z.ZodObject<{
    idUsuario: z.ZodString;
    rol: z.ZodUnion<readonly [z.ZodEnum<{
        ADMINISTRADOR: "ADMINISTRADOR";
        MIEMBRO: "MIEMBRO";
        REFUGIO: "REFUGIO";
        RESCATISTA: "RESCATISTA";
    }>, z.ZodLiteral<"">]>;
    idPersona: z.ZodString;
    idRefugio: z.ZodString;
}, z.core.$strip>;
export type ContextoAutorizador = z.infer<typeof ContextoAutorizadorSchema>;
/** Identidad de un usuario con sesión, ya interpretada. */
export declare const IdentidadSchema: z.ZodObject<{
    idUsuario: z.ZodUUID;
    rol: z.ZodEnum<{
        ADMINISTRADOR: "ADMINISTRADOR";
        MIEMBRO: "MIEMBRO";
        REFUGIO: "REFUGIO";
        RESCATISTA: "RESCATISTA";
    }>;
    idPersona: z.ZodNullable<z.ZodUUID>;
    idRefugio: z.ZodNullable<z.ZodUUID>;
}, z.core.$strip>;
export type Identidad = z.infer<typeof IdentidadSchema>;
