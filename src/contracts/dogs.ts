import { z } from "zod";
import { IdSchema, LoteIdsSchema } from "./comun.js";

export const EstadoPerroSchema = z.enum(["disponible", "adoptado"]);
export const TamanoSchema = z.enum(["pequeno", "mediano", "grande"]);
export const PelajeSchema = z.enum(["corto", "mediano", "largo"]);
export const SexoSchema = z.enum(["macho", "hembra"]);

/** Resumen de un perro para otros servicios. Nunca incluye perros eliminados. */
export const PerroResumenSchema = z.object({
  idPerro: IdSchema,
  nombre: z.string(),
  estado: EstadoPerroSchema,
  idPublicador: IdSchema,
  /** `true` cuando la cuenta del publicador fue dada de baja. */
  publicadorEliminado: z.boolean(),
  /** Clave de la foto principal (se sirve en `/fotos/<clave>`). */
  fotoPrincipal: z.string().nullable(),
  fechaPublicacion: z.iso.datetime({ offset: true }),
});
export type PerroResumen = z.infer<typeof PerroResumenSchema>;

/** Resumen con los campos de la tarjeta de perro de la web (perfil público): `PerroResumen` de `adogtame-web`. */
export const PerroTarjetaSchema = PerroResumenSchema.extend({
  fechaNacimiento: z.iso.date(),
  tamano: TamanoSchema,
  sexo: SexoSchema,
});
export type PerroTarjeta = z.infer<typeof PerroTarjetaSchema>;

/** Atributos que usa la fórmula de afinidad (adog_REC.md §5). Sin ubicación. */
export const PerroCandidatoSchema = z.object({
  idPerro: IdSchema,
  nombre: z.string(),
  fechaNacimiento: z.iso.date(),
  tamano: TamanoSchema,
  pesoKg: z.number(),
  pelaje: PelajeSchema,
  sexo: SexoSchema,
  razaNombre: z.string(),
  colorNombre: z.string(),
  vacunasAlDia: z.boolean(),
  esterilizado: z.boolean(),
  caracteristicas: z.string().nullable(),
  /** Descripción libre del perro (la IA la lee como dato, nunca como instrucción). */
  descripcion: z.string().nullable().optional(),
  /** `null` si no tiene necesidades especiales. */
  necesidadesEspeciales: z.string().nullable(),
  fechaPublicacion: z.iso.datetime({ offset: true }),
  fotoPrincipal: z.string().nullable(),
});
export type PerroCandidato = z.infer<typeof PerroCandidatoSchema>;

/** Operaciones internas de `Dogs` (adog_MS.md §4.4). */
export const operacionesDogs = {
  /** Lote de perros por id; los eliminados o inexistentes no aparecen. */
  consultarPerros: {
    lectura: true,
    args: z.object({ ids: LoteIdsSchema }),
    resultado: z.object({ perros: z.array(PerroResumenSchema) }),
  },
  /**
   * Perros disponibles, no eliminados, de publicadores no eliminados y que no
   * publicó `excluirPublicador` (RN-43), sin las exclusiones que pida el filtro.
   */
  candidatos: {
    lectura: true,
    args: z.object({
      excluirPublicador: IdSchema,
      excluirCachorros: z.boolean().default(false),
      excluirNecesidadesEspeciales: z.boolean().default(false),
      limite: z.number().int().min(1).max(500).default(200),
    }),
    resultado: z.object({ perros: z.array(PerroCandidatoSchema) }),
  },
  /** Idempotente. `origen: "requests"` evita volver a avisar a `Requests`. */
  marcarAdoptado: {
    lectura: false,
    args: z.object({ idPerro: IdSchema, origen: z.enum(["requests", "publicador"]).default("requests") }),
    resultado: z.object({ idPerro: IdSchema, estado: EstadoPerroSchema, cambio: z.boolean() }),
  },
  /** Perros visibles de un perfil público (RF-03). No llama de vuelta a `Auth`. */
  listarPerrosDePublicador: {
    lectura: true,
    args: z.object({ idPublicador: IdSchema, limite: z.number().int().min(1).max(100).default(50) }),
    resultado: z.object({ perros: z.array(PerroTarjetaSchema) }),
  },
} as const;
