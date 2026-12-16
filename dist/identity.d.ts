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
/** Nombre de la cookie de sesión (adog_MS.md §3.2). */
export declare const COOKIE_SESION = "adog_sesion";
/**
 * `Set-Cookie` de la sesión: `HttpOnly; Secure; SameSite=Strict; Path=/`. Sin `Max-Age` fijo: la
 * inactividad la controla el servidor. Con `Strict` el navegador no envía la cookie en la primera
 * navegación que llega desde otro sitio (por ejemplo, al abrir un enlace de un correo); los flujos de
 * correo funcionan igual porque van con *token*.
 */
export declare const cookieDeSesion: (token: string) => string;
export declare const cookieCerrada: () => string;
/** Lee la cookie de sesión de un evento de API Gateway (payload 2.0: `cookies[]` o cabecera `cookie`). */
export declare const leerTokenDeCookies: (evento: {
    cookies?: string[];
    headers?: Record<string, string | undefined>;
}) => string | undefined;
/** Orígenes de la aplicación web (dev, producción y el servidor de desarrollo local). */
export declare const ORIGENES_PERMITIDOS: readonly string[];
/**
 * Defensa contra CSRF (adog_ARCH.md §4.5) en peticiones que cambian datos (todo menos GET, HEAD y OPTIONS):
 * - Con cabecera `Origin`: debe estar en la lista; si no, 403 `SIN_PERMISO`.
 * - Sin `Origin`: se permite solo si la petición **no** trae la cookie de sesión. Un navegador siempre envía
 *   `Origin` en estas peticiones, de modo que quien llega con la cookie pero sin `Origin` no es la web:
 *   se rechaza. Las llamadas sin cookie (`curl`, otros servicios, inicio de sesión y registro desde
 *   herramientas) siguen funcionando porque no hay sesión que abusar.
 */
export declare const verificarOrigen: (permitidos?: readonly string[]) => import("hono").MiddlewareHandler<any, string, {}, Response>;
