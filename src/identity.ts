import { createMiddleware } from "hono/factory";
import {
  ContextoAutorizadorSchema,
  type ContextoAutorizador,
  type Identidad,
  type Rol,
} from "./contracts/comun.js";
import { noAutenticado, sinPermiso } from "./errors.js";

/** Variables que `identidad()` deja en el contexto de Hono: `c.var.identidad`, `c.var.requestId`. */
export type VariablesIdentidad = { identidad: Identidad | null; requestId: string };
export type EntornoIdentidad = { Variables: VariablesIdentidad };

/** Roles de un Adoptante (manejo_roles.md §3): todos menos REFUGIO. */
export const ROLES_ADOPTANTE: readonly Rol[] = ["MIEMBRO", "RESCATISTA", "ADMINISTRADOR"];

export const esAdoptante = (identidad: Identidad | null | undefined): identidad is Identidad =>
  !!identidad && ROLES_ADOPTANTE.includes(identidad.rol);

/** Convierte el contexto del autorizador (cadenas, vacías para un visitante) en una identidad o `null`. */
export const identidadDeContexto = (contexto: unknown): Identidad | null => {
  const r = ContextoAutorizadorSchema.safeParse(contexto);
  if (!r.success) return null;
  const { idUsuario, rol, idPersona, idRefugio } = r.data;
  if (!idUsuario || !rol) return null;
  return { idUsuario, rol, idPersona: idPersona || null, idRefugio: idRefugio || null };
};

/** Operación inversa: lo que el autorizador entrega a API Gateway. */
export const contextoDeIdentidad = (identidad: Identidad | null): ContextoAutorizador => ({
  idUsuario: identidad?.idUsuario ?? "",
  rol: identidad?.rol ?? "",
  idPersona: identidad?.idPersona ?? "",
  idRefugio: identidad?.idRefugio ?? "",
});

type EntornoLambda = { event?: { requestContext?: { authorizer?: { lambda?: unknown }; requestId?: string } } };

/**
 * Lee la identidad solo de `event.requestContext.authorizer.lambda` (nunca del cliente) y el
 * identificador de petición. Para un visitante `c.var.identidad` es `null`.
 * Una identidad con rol desconocido se trata como visitante y se registra como anomalía.
 */
export const identidad = <E extends EntornoIdentidad = EntornoIdentidad>() => createMiddleware<E>(async (c, next) => {
  const env = (c.env ?? {}) as EntornoLambda;
  const contexto = env.event?.requestContext?.authorizer?.lambda as ContextoAutorizador | undefined;
  const ident = identidadDeContexto(contexto);
  if (contexto?.idUsuario && !ident) {
    console.warn(JSON.stringify({ nivel: "warn", mensaje: "identidad sin rol válido" }));
  }
  c.set("identidad", ident as never);
  c.set("requestId", (c.req.header("x-request-id") ?? env.event?.requestContext?.requestId ?? crypto.randomUUID()) as never);
  await next();
});

/** Identidad de la petición o `NO_AUTENTICADO` (401). Útil dentro de un manejador. */
export const exigirIdentidad = (c: { var: VariablesIdentidad }): Identidad => {
  const ident = c.var.identidad;
  if (!ident) throw noAutenticado();
  return ident;
};

/** Exige sesión: 401 `NO_AUTENTICADO` para un visitante. */
export const requiereSesion = <E extends EntornoIdentidad = EntornoIdentidad>() =>
  createMiddleware<E>(async (c, next) => {
    exigirIdentidad(c);
    await next();
  });

/** Exige sesión y que el rol sea uno de `roles`: 401 sin sesión, 403 `SIN_PERMISO` con otro rol. */
export const requiereRol = <E extends EntornoIdentidad = EntornoIdentidad>(...roles: Rol[]) =>
  createMiddleware<E>(async (c, next) => {
    const ident = exigirIdentidad(c);
    if (!roles.includes(ident.rol)) throw sinPermiso();
    await next();
  });

/** Exige sesión y rol de Adoptante (MIEMBRO, RESCATISTA o ADMINISTRADOR). */
export const requiereAdoptante = <E extends EntornoIdentidad = EntornoIdentidad>() => requiereRol<E>(...ROLES_ADOPTANTE);

/** Nombre de la cookie de sesión (adog_MS.md §3.2). */
export const COOKIE_SESION = "adog_sesion";

/**
 * `Set-Cookie` de la sesión: `HttpOnly; Secure; SameSite=Strict; Path=/`. Sin `Max-Age` fijo: la
 * inactividad la controla el servidor. Con `Strict` el navegador no envía la cookie en la primera
 * navegación que llega desde otro sitio (por ejemplo, al abrir un enlace de un correo); los flujos de
 * correo funcionan igual porque van con *token*.
 */
export const cookieDeSesion = (token: string) => `${COOKIE_SESION}=${token}; HttpOnly; Secure; SameSite=Strict; Path=/`;
export const cookieCerrada = () => `${COOKIE_SESION}=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0`;

/** Lee la cookie de sesión de un evento de API Gateway (payload 2.0: `cookies[]` o cabecera `cookie`). */
export const leerTokenDeCookies = (evento: { cookies?: string[]; headers?: Record<string, string | undefined> }): string | undefined => {
  const lista = evento.cookies?.length
    ? evento.cookies
    : (evento.headers?.cookie ?? evento.headers?.Cookie ?? "").split(";");
  for (const parte of lista) {
    const i = parte.indexOf("=");
    if (i > 0 && parte.slice(0, i).trim() === COOKIE_SESION) return decodeURIComponent(parte.slice(i + 1).trim());
  }
  return undefined;
};

/** Orígenes de la aplicación web (dev, producción y el servidor de desarrollo local). */
export const ORIGENES_PERMITIDOS: readonly string[] = [
  "https://dev.adogtame.vieerr.xyz",
  "https://adogtame.vieerr.xyz",
  "http://localhost:5173",
];

/**
 * Defensa contra CSRF (adog_ARCH.md §4.5) en peticiones que cambian datos (todo menos GET, HEAD y OPTIONS):
 * - Con cabecera `Origin`: debe estar en la lista; si no, 403 `SIN_PERMISO`.
 * - Sin `Origin`: se permite solo si la petición **no** trae la cookie de sesión. Un navegador siempre envía
 *   `Origin` en estas peticiones, de modo que quien llega con la cookie pero sin `Origin` no es la web:
 *   se rechaza. Las llamadas sin cookie (`curl`, otros servicios, inicio de sesión y registro desde
 *   herramientas) siguen funcionando porque no hay sesión que abusar.
 */
export const verificarOrigen = (permitidos: readonly string[] = ORIGENES_PERMITIDOS) =>
  createMiddleware(async (c, next) => {
    if (!["GET", "HEAD", "OPTIONS"].includes(c.req.method)) {
      const origen = c.req.header("origin");
      if (origen) {
        if (!permitidos.includes(origen)) throw sinPermiso("Origen no permitido.");
      } else if (leerTokenDeCookies({ headers: { cookie: c.req.header("cookie") } }) !== undefined) {
        throw sinPermiso("Origen no permitido.");
      }
    }
    await next();
  });
