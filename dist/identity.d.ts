import { type ContextoAutorizador, type Identidad, type Rol } from "./contracts/comun.js";
/** Variables que `identidad()` deja en el contexto de Hono: `c.var.identidad`, `c.var.requestId`. */
export type VariablesIdentidad = {
    identidad: Identidad | null;
    requestId: string;
};
export type EntornoIdentidad = {
    Variables: VariablesIdentidad;
};
/** Roles de un Adoptante (manejo_roles.md §3): todos menos REFUGIO. */
export declare const ROLES_ADOPTANTE: readonly Rol[];
export declare const esAdoptante: (identidad: Identidad | null | undefined) => identidad is Identidad;
/** Convierte el contexto del autorizador (cadenas, vacías para un visitante) en una identidad o `null`. */
export declare const identidadDeContexto: (contexto: unknown) => Identidad | null;
/** Operación inversa: lo que el autorizador entrega a API Gateway. */
export declare const contextoDeIdentidad: (identidad: Identidad | null) => ContextoAutorizador;
/**
 * Lee la identidad solo de `event.requestContext.authorizer.lambda` (nunca del cliente) y el
 * identificador de petición. Para un visitante `c.var.identidad` es `null`.
 * Una identidad con rol desconocido se trata como visitante y se registra como anomalía.
 */
export declare const identidad: <E extends EntornoIdentidad = EntornoIdentidad>() => import("hono").MiddlewareHandler<E, string, {}, Response>;
/** Identidad de la petición o `NO_AUTENTICADO` (401). Útil dentro de un manejador. */
export declare const exigirIdentidad: (c: {
    var: VariablesIdentidad;
}) => Identidad;
/** Exige sesión: 401 `NO_AUTENTICADO` para un visitante. */
export declare const requiereSesion: <E extends EntornoIdentidad = EntornoIdentidad>() => import("hono").MiddlewareHandler<E, string, {}, Response>;
/** Exige sesión y que el rol sea uno de `roles`: 401 sin sesión, 403 `SIN_PERMISO` con otro rol. */
export declare const requiereRol: <E extends EntornoIdentidad = EntornoIdentidad>(...roles: Rol[]) => import("hono").MiddlewareHandler<E, string, {}, Response>;
/** Exige sesión y rol de Adoptante (MIEMBRO, RESCATISTA o ADMINISTRADOR). */
export declare const requiereAdoptante: <E extends EntornoIdentidad = EntornoIdentidad>() => import("hono").MiddlewareHandler<E, string, {}, Response>;
/**
 * Defensa contra CSRF (adog_ARCH.md §4.5): en peticiones que cambian datos, si llega la cabecera
 * `Origin` debe estar en la lista. Sin `Origin` (llamadas que no son de navegador) se permite.
 */
export declare const verificarOrigen: (permitidos: string[]) => import("hono").MiddlewareHandler<any, string, {}, Response>;
