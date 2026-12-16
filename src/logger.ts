/**
 * Registro estructurado en JSON (una línea por entrada). Nunca escribe
 * contraseñas, tokens ni cookies, y recorta correos y teléfonos (RNF-08).
 */

const CLAVES_SECRETAS = /pass|contrasena|token|secret|cookie|authorization|hash|apikey|api_key/i;
const CLAVES_CONTACTO = /correo|email|telefono|phone|para$/i;

export const enmascararCorreo = (correo: string) => {
  const [local = "", dominio = ""] = correo.split("@");
  return dominio ? `${local.slice(0, 1)}***@${dominio}` : "***";
};

export const enmascararTelefono = (telefono: string) => (telefono.length > 4 ? `******${telefono.slice(-2)}` : "***");

const enmascararValor = (clave: string, valor: unknown): unknown => {
  if (CLAVES_SECRETAS.test(clave)) return "[oculto]";
  if (typeof valor === "string" && CLAVES_CONTACTO.test(clave)) {
    return valor.includes("@") ? enmascararCorreo(valor) : enmascararTelefono(valor);
  }
  return limpiar(valor, 0);
};

/** Copia un valor ocultando secretos y datos de contacto (profundidad máxima 4). */
export const limpiar = (valor: unknown, nivel = 0): unknown => {
  if (valor === null || typeof valor !== "object") return valor;
  if (nivel >= 4) return "[...]";
  if (Array.isArray(valor)) return valor.map((v) => limpiar(v, nivel + 1));
  if (valor instanceof Error) return { nombre: valor.name, mensaje: valor.message };
  return Object.fromEntries(Object.entries(valor).map(([k, v]) => [k, enmascararValor(k, v)]));
};

export type Nivel = "debug" | "info" | "warn" | "error";
const ORDEN: Record<Nivel, number> = { debug: 0, info: 1, warn: 2, error: 3 };

export interface Logger {
  debug(mensaje: string, campos?: Record<string, unknown>): void;
  info(mensaje: string, campos?: Record<string, unknown>): void;
  warn(mensaje: string, campos?: Record<string, unknown>): void;
  error(mensaje: string, campos?: Record<string, unknown>): void;
  /** Logger con campos fijos adicionales (por ejemplo `requestId`). */
  con(campos: Record<string, unknown>): Logger;
}

export const crearLogger = (
  servicio: string,
  base: Record<string, unknown> = {},
  escribir: (linea: string) => void = (l) => console.log(l),
  nivelMinimo: Nivel = (process.env.LOG_LEVEL as Nivel) || "info",
): Logger => {
  const emitir = (nivel: Nivel, mensaje: string, campos: Record<string, unknown> = {}) => {
    if (ORDEN[nivel] < (ORDEN[nivelMinimo] ?? 1)) return;
    escribir(
      JSON.stringify({
        nivel,
        servicio,
        mensaje,
        fecha: new Date().toISOString(),
        ...(limpiar({ ...base, ...campos }) as object),
      }),
    );
  };
  return {
    debug: (m, c) => emitir("debug", m, c),
    info: (m, c) => emitir("info", m, c),
    warn: (m, c) => emitir("warn", m, c),
    error: (m, c) => emitir("error", m, c),
    con: (campos) => crearLogger(servicio, { ...base, ...campos }, escribir, nivelMinimo),
  };
};
