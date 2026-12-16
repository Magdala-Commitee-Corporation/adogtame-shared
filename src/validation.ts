import { z } from "zod";

/** Teléfono ecuatoriano: 10 dígitos que inician con 09 (RN). */
export const TELEFONO_REGEX = /^09\d{8}$/;
export const telefonoSchema = z.string().regex(TELEFONO_REGEX, "El teléfono debe tener 10 dígitos e iniciar con 09.");
export const esTelefonoValido = (valor: string) => TELEFONO_REGEX.test(valor);

/** Texto recortado de 1 a `max` caracteres. */
export const textoSchema = (max: number) => z.string().trim().min(1).max(max);
/** Texto opcional recortado (acepta `null`). */
export const textoOpcionalSchema = (max: number) => z.string().trim().max(max).nullish();
/** Correo en minúsculas, máximo 120 caracteres. */
export const correoSchema = z.string().trim().toLowerCase().pipe(z.email().max(120));

/** Edad en años cumplidos a una fecha (`YYYY-MM-DD`). */
export const edadEnAnios = (fechaNacimiento: string, hoy = new Date()) => {
  const nacimiento = new Date(`${fechaNacimiento}T00:00:00Z`);
  let edad = hoy.getUTCFullYear() - nacimiento.getUTCFullYear();
  const mes = hoy.getUTCMonth() - nacimiento.getUTCMonth();
  if (mes < 0 || (mes === 0 && hoy.getUTCDate() < nacimiento.getUTCDate())) edad--;
  return edad;
};

export const esMayorDeEdad = (fechaNacimiento: string, hoy = new Date()) => edadEnAnios(fechaNacimiento, hoy) >= 18;

/** Fecha `YYYY-MM-DD` de una persona mayor de 18 años. */
export const fechaNacimientoAdultaSchema = z.iso.date().refine((f) => esMayorDeEdad(f), "Debe ser mayor de 18 años.");

/**
 * Sanitiza un texto libre (RNF-21): normaliza Unicode, elimina caracteres de control
 * (salvo salto de línea y tabulación), etiquetas HTML y recorta espacios.
 */
export const sanitizarTexto = (valor: string) =>
  valor
    .normalize("NFC")
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/<[^>]*>/g, "")
    .trim();

/** Versión de `textoSchema` que además sanitiza. */
export const textoSeguroSchema = (max: number) => z.string().transform(sanitizarTexto).pipe(z.string().min(1).max(max));

