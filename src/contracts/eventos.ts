import { z } from "zod";
import { FechaIsoSchema, IdSchema } from "./comun.js";

/** Sobre común de todo evento (adog_ARCH.md §4.2): `{ idEvento, tipo, fecha, datos }`. */
const sobre = <T extends string, D extends z.ZodType>(tipo: T, datos: D) =>
  z.object({ idEvento: IdSchema, tipo: z.literal(tipo), fecha: FechaIsoSchema, datos });

export const CuentaEliminadaDatos = z.object({ idUsuario: IdSchema, fechaCambio: FechaIsoSchema });
export const CuentaRestauradaDatos = z.object({ idUsuario: IdSchema, fechaCambio: FechaIsoSchema });
export const RescatistaAprobadoDatos = z.object({ idSolicitud: IdSchema, idUsuario: IdSchema });
export const AdopcionAceptadaDatos = z.object({ idSolicitud: IdSchema, idPerro: IdSchema });
export const PerroAdoptadoDatos = z.object({ idPerro: IdSchema, motivo: z.string().min(1).max(100) });
export const PerroEliminadoDatos = z.object({ idPerro: IdSchema, motivo: z.string().min(1).max(100) });

export const PLANTILLAS_CORREO = [
  "confirmarCorreo",
  "restablecerContrasena",
  "definirContrasena",
  "confirmarCambioCorreo",
  "verificacionAprobada",
  "verificacionRechazada",
] as const;
export type PlantillaCorreo = (typeof PLANTILLAS_CORREO)[number];

/**
 * `para`: destinatario. `datos`: variables de la plantilla (por ejemplo `{ nombre, enlace }`,
 * `{ nombre, tipo, motivo }`). No debe contener contraseñas.
 */
export const CorreoSolicitadoDatos = z.object({
  plantilla: z.enum(PLANTILLAS_CORREO),
  para: z.email(),
  datos: z.record(z.string(), z.string()),
});

export const eventosSchemas = {
  CuentaEliminada: sobre("CuentaEliminada", CuentaEliminadaDatos),
  CuentaRestaurada: sobre("CuentaRestaurada", CuentaRestauradaDatos),
  RescatistaAprobado: sobre("RescatistaAprobado", RescatistaAprobadoDatos),
  AdopcionAceptada: sobre("AdopcionAceptada", AdopcionAceptadaDatos),
  PerroAdoptado: sobre("PerroAdoptado", PerroAdoptadoDatos),
  PerroEliminado: sobre("PerroEliminado", PerroEliminadoDatos),
  CorreoSolicitado: sobre("CorreoSolicitado", CorreoSolicitadoDatos),
} as const;

export type TipoEvento = keyof typeof eventosSchemas;
export type EventoDe<T extends TipoEvento> = z.infer<(typeof eventosSchemas)[T]>;
export type DatosDe<T extends TipoEvento> = EventoDe<T>["datos"];
export type Evento = { [T in TipoEvento]: EventoDe<T> }[TipoEvento];

/** Quién publica cada evento (cada servicio publica en el tema de su nombre). */
export const PUBLICADOR_DE: Record<TipoEvento, readonly ("auth" | "dogs" | "requests")[]> = {
  CuentaEliminada: ["auth"],
  CuentaRestaurada: ["auth"],
  RescatistaAprobado: ["requests"],
  AdopcionAceptada: ["requests"],
  PerroAdoptado: ["dogs"],
  PerroEliminado: ["dogs"],
  CorreoSolicitado: ["auth", "requests"],
};
