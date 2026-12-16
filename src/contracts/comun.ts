import { z } from "zod";

export const SERVICIOS = ["auth", "dogs", "requests", "recommendation"] as const;
export type Servicio = (typeof SERVICIOS)[number];

export const ROLES = ["MIEMBRO", "RESCATISTA", "REFUGIO", "ADMINISTRADOR"] as const;
export type Rol = (typeof ROLES)[number];
export const RolSchema = z.enum(ROLES);

export const IdSchema = z.uuid();
/** Fecha y hora ISO 8601. */
export const FechaIsoSchema = z.iso.datetime({ offset: true });

/** Máximo de ids por llamada en lote (adog_MS.md §2.4). */
export const MAX_LOTE = 100;
export const LoteIdsSchema = z.array(IdSchema).max(MAX_LOTE);

/**
 * Identidad de una petición (adog_MS.md §2.1) tal como la entrega el
 * autorizador: cadenas vacías para un visitante. Los servicios no la leen
 * directamente, usan el middleware `identidad()`.
 */
export const ContextoAutorizadorSchema = z.object({
  idUsuario: z.string(),
  rol: z.union([RolSchema, z.literal("")]),
  idPersona: z.string(),
  idRefugio: z.string(),
});
export type ContextoAutorizador = z.infer<typeof ContextoAutorizadorSchema>;

/** Identidad de un usuario con sesión, ya interpretada. */
export const IdentidadSchema = z.object({
  idUsuario: IdSchema,
  rol: RolSchema,
  /** Perfil de persona (MIEMBRO, RESCATISTA, ADMINISTRADOR); `null` para REFUGIO. */
  idPersona: IdSchema.nullable(),
  /** Perfil de refugio (REFUGIO); `null` para los demás roles. */
  idRefugio: IdSchema.nullable(),
});
export type Identidad = z.infer<typeof IdentidadSchema>;
