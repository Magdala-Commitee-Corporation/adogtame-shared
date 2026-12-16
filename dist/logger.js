/**
 * Registro estructurado en JSON (una línea por entrada). Nunca escribe
 * contraseñas, tokens ni cookies, y recorta correos y teléfonos (RNF-08).
 */
const CLAVES_SECRETAS = /pass|contrasena|token|secret|cookie|authorization|hash|apikey|api_key/i;
const CLAVES_CONTACTO = /correo|email|telefono|phone|para$/i;
export const enmascararCorreo = (correo) => {
    const [local = "", dominio = ""] = correo.split("@");
    return dominio ? `${local.slice(0, 1)}***@${dominio}` : "***";
};
export const enmascararTelefono = (telefono) => (telefono.length > 4 ? `******${telefono.slice(-2)}` : "***");
const enmascararValor = (clave, valor) => {
    if (CLAVES_SECRETAS.test(clave))
        return "[oculto]";
    if (typeof valor === "string" && CLAVES_CONTACTO.test(clave)) {
        return valor.includes("@") ? enmascararCorreo(valor) : enmascararTelefono(valor);
    }
    return limpiar(valor, 0);
};
/** Copia un valor ocultando secretos y datos de contacto (profundidad máxima 4). */
export const limpiar = (valor, nivel = 0) => {
    if (valor === null || typeof valor !== "object")
        return valor;
    if (nivel >= 4)
        return "[...]";
    if (Array.isArray(valor))
        return valor.map((v) => limpiar(v, nivel + 1));
    if (valor instanceof Error)
        return { nombre: valor.name, mensaje: valor.message };
    return Object.fromEntries(Object.entries(valor).map(([k, v]) => [k, enmascararValor(k, v)]));
};
const ORDEN = { debug: 0, info: 1, warn: 2, error: 3 };
export const crearLogger = (servicio, base = {}, escribir = (l) => console.log(l), nivelMinimo = process.env.LOG_LEVEL || "info") => {
    const emitir = (nivel, mensaje, campos = {}) => {
        if (ORDEN[nivel] < (ORDEN[nivelMinimo] ?? 1))
            return;
        escribir(JSON.stringify({
            nivel,
            servicio,
            mensaje,
            fecha: new Date().toISOString(),
            ...limpiar({ ...base, ...campos }),
        }));
    };
    return {
        debug: (m, c) => emitir("debug", m, c),
        info: (m, c) => emitir("info", m, c),
        warn: (m, c) => emitir("warn", m, c),
        error: (m, c) => emitir("error", m, c),
        con: (campos) => crearLogger(servicio, { ...base, ...campos }, escribir, nivelMinimo),
    };
};
