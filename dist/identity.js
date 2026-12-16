import { createMiddleware } from "hono/factory";
import { ContextoAutorizadorSchema, } from "./contracts/comun.js";
import { noAutenticado, sinPermiso } from "./errors.js";
/** Roles de un Adoptante (manejo_roles.md §3): todos menos REFUGIO. */
export const ROLES_ADOPTANTE = ["MIEMBRO", "RESCATISTA", "ADMINISTRADOR"];
export const esAdoptante = (identidad) => !!identidad && ROLES_ADOPTANTE.includes(identidad.rol);
/** Convierte el contexto del autorizador (cadenas, vacías para un visitante) en una identidad o `null`. */
export const identidadDeContexto = (contexto) => {
    const r = ContextoAutorizadorSchema.safeParse(contexto);
    if (!r.success)
        return null;
    const { idUsuario, rol, idPersona, idRefugio } = r.data;
    if (!idUsuario || !rol)
        return null;
    return { idUsuario, rol, idPersona: idPersona || null, idRefugio: idRefugio || null };
};
/** Operación inversa: lo que el autorizador entrega a API Gateway. */
export const contextoDeIdentidad = (identidad) => ({
    idUsuario: identidad?.idUsuario ?? "",
    rol: identidad?.rol ?? "",
    idPersona: identidad?.idPersona ?? "",
    idRefugio: identidad?.idRefugio ?? "",
});
/**
 * Lee la identidad solo de `event.requestContext.authorizer.lambda` (nunca del cliente) y el
 * identificador de petición. Para un visitante `c.var.identidad` es `null`.
 * Una identidad con rol desconocido se trata como visitante y se registra como anomalía.
 */
export const identidad = () => createMiddleware(async (c, next) => {
    const env = (c.env ?? {});
    const contexto = env.event?.requestContext?.authorizer?.lambda;
    const ident = identidadDeContexto(contexto);
    if (contexto?.idUsuario && !ident) {
        console.warn(JSON.stringify({ nivel: "warn", mensaje: "identidad sin rol válido" }));
    }
    c.set("identidad", ident);
    c.set("requestId", (c.req.header("x-request-id") ?? env.event?.requestContext?.requestId ?? crypto.randomUUID()));
    await next();
});
/** Identidad de la petición o `NO_AUTENTICADO` (401). Útil dentro de un manejador. */
export const exigirIdentidad = (c) => {
    const ident = c.var.identidad;
    if (!ident)
        throw noAutenticado();
    return ident;
};
/** Exige sesión: 401 `NO_AUTENTICADO` para un visitante. */
export const requiereSesion = () => createMiddleware(async (c, next) => {
    exigirIdentidad(c);
    await next();
});
/** Exige sesión y que el rol sea uno de `roles`: 401 sin sesión, 403 `SIN_PERMISO` con otro rol. */
export const requiereRol = (...roles) => createMiddleware(async (c, next) => {
    const ident = exigirIdentidad(c);
    if (!roles.includes(ident.rol))
        throw sinPermiso();
    await next();
});
/** Exige sesión y rol de Adoptante (MIEMBRO, RESCATISTA o ADMINISTRADOR). */
export const requiereAdoptante = () => requiereRol(...ROLES_ADOPTANTE);
/**
 * Defensa contra CSRF (adog_ARCH.md §4.5): en peticiones que cambian datos, si llega la cabecera
 * `Origin` debe estar en la lista. Sin `Origin` (llamadas que no son de navegador) se permite.
 */
export const verificarOrigen = (permitidos) => createMiddleware(async (c, next) => {
    if (!["GET", "HEAD", "OPTIONS"].includes(c.req.method)) {
        const origen = c.req.header("origin");
        if (origen && !permitidos.includes(origen))
            throw sinPermiso("Origen no permitido.");
    }
    await next();
});
