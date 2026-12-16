import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { Hono } from "hono";
import { z } from "zod";
import { ApiError, conflicto, cookieCerrada, cookieDeSesion, leerTokenDeCookies, parsearCampos, crearApp, esBaseNoDisponible, esViolacionUnica, estadoDeCodigo, parsear, requiereRol, requiereSesion, requiereAdoptante, verificarOrigen } from "../src/index.js";
import { entornoConIdentidad } from "../src/testing.js";

const ID = "11111111-1111-4111-8111-111111111111";
const ident = (rol: "MIEMBRO" | "REFUGIO" | "ADMINISTRADOR" | "RESCATISTA") => ({
  idUsuario: ID,
  rol,
  idPersona: rol === "REFUGIO" ? null : ID,
  idRefugio: rol === "REFUGIO" ? ID : null,
});
const json = async (r: Response) => (await r.json()) as any;

const montar = () => {
  const app = crearApp("test");
  app.get("/publica", (c) => c.json({ identidad: c.var.identidad }));
  app.get("/sesion", requiereSesion(), (c) => c.json({ ok: true }));
  app.get("/admin", requiereRol("ADMINISTRADOR"), (c) => c.json({ ok: true }));
  app.get("/adoptante", requiereAdoptante(), (c) => c.json({ ok: true }));
  app.get("/boom", () => {
    throw new Error("secreto interno");
  });
  app.get("/conflicto", () => {
    throw conflicto("Ya existe.");
  });
  app.post("/zod", async (c) => c.json(parsear(z.object({ n: z.number() }), await c.req.json())));
  return app;
};

describe("contrato de errores", () => {
  test("ApiError, zod, 404 y error interno usan { codigo, mensaje, detalles? }", async () => {
    const app = montar();
    const c = await app.request("/conflicto");
    assert.equal(c.status, 409);
    assert.deepEqual(await json(c), { codigo: "CONFLICTO", mensaje: "Ya existe." });

    const v = await app.request("/zod", { method: "POST", body: JSON.stringify({ n: "x" }) });
    assert.equal(v.status, 400);
    const cuerpo = await json(v);
    assert.equal(cuerpo.codigo, "VALIDACION");
    assert.equal(cuerpo.detalles[0].campo, "n");

    const nf = await app.request("/nada");
    assert.equal(nf.status, 404);
    assert.equal((await json(nf)).codigo, "NO_ENCONTRADO");

    const e = await app.request("/boom");
    assert.equal(e.status, 500);
    assert.deepEqual(await json(e), { codigo: "ERROR_INTERNO", mensaje: "Ocurrió un error inesperado." });
  });

  test("detecta errores de la base", () => {
    assert.equal(esViolacionUnica({ cause: { code: "23505" } }), true);
    assert.equal(esViolacionUnica(new Error("duplicate key value violates unique constraint \"x\"")), true);
    assert.equal(esViolacionUnica(new Error("otra cosa")), false);
    assert.equal(esBaseNoDisponible({ cause: { name: "DatabaseResumingException" } }), true);
    assert.equal(estadoDeCodigo("SIN_PERMISO"), 403);
    assert.equal(estadoDeCodigo("LO_QUE_SEA"), 500);
    assert.ok(new ApiError(404, "X", "m").cuerpo());
  });
});

describe("identidad y guardas", () => {
  test("un visitante tiene identidad null; la sesión se lee solo del autorizador", async () => {
    const app = montar();
    assert.equal((await json(await app.request("/publica", {}, entornoConIdentidad()))).identidad, null);
    // cabeceras del cliente no cuentan
    const falsa = await app.request("/publica", { headers: { "x-rol": "ADMINISTRADOR", "x-id-usuario": ID } }, entornoConIdentidad());
    assert.equal((await json(falsa)).identidad, null);
    // sin entorno de Lambda (pruebas locales) también es visitante
    assert.equal((await json(await app.request("/publica"))).identidad, null);
    const con = await json(await app.request("/publica", {}, entornoConIdentidad(ident("REFUGIO"))));
    assert.deepEqual(con.identidad, ident("REFUGIO"));
  });

  test("requiereSesion: 401 sin sesión", async () => {
    const app = montar();
    const r = await app.request("/sesion", {}, entornoConIdentidad());
    assert.equal(r.status, 401);
    assert.equal((await json(r)).codigo, "NO_AUTENTICADO");
    assert.equal((await app.request("/sesion", {}, entornoConIdentidad(ident("MIEMBRO")))).status, 200);
  });

  test("requiereRol: 401 sin sesión, 403 SIN_PERMISO con otro rol, 200 con el rol", async () => {
    const app = montar();
    assert.equal((await app.request("/admin", {}, entornoConIdentidad())).status, 401);
    const r = await app.request("/admin", {}, entornoConIdentidad(ident("MIEMBRO")));
    assert.equal(r.status, 403);
    assert.equal((await json(r)).codigo, "SIN_PERMISO");
    assert.equal((await app.request("/admin", {}, entornoConIdentidad(ident("ADMINISTRADOR")))).status, 200);
  });

  test("adoptante = MIEMBRO, RESCATISTA o ADMINISTRADOR; REFUGIO no", async () => {
    const app = montar();
    for (const rol of ["MIEMBRO", "RESCATISTA", "ADMINISTRADOR"] as const) {
      assert.equal((await app.request("/adoptante", {}, entornoConIdentidad(ident(rol)))).status, 200, rol);
    }
    assert.equal((await app.request("/adoptante", {}, entornoConIdentidad(ident("REFUGIO")))).status, 403);
  });

  test("un contexto sin rol válido se trata como visitante", async () => {
    const app = montar();
    const env = { event: { requestContext: { authorizer: { lambda: { idUsuario: ID, rol: "ROOT", idPersona: "", idRefugio: "" } } } } };
    assert.equal((await app.request("/sesion", {}, env)).status, 401);
  });

  test("verificarOrigen bloquea orígenes ajenos en peticiones que cambian datos", async () => {
    const app = new Hono();
    app.use("*", verificarOrigen(["https://dev.adogtame.vieerr.xyz"]));
    app.post("/x", (c) => c.text("ok"));
    app.get("/x", (c) => c.text("ok"));
    assert.equal((await app.request("/x", { method: "POST", headers: { origin: "https://malo.com" } })).status, 500); // sin onError => 500
    assert.equal((await app.request("/x", { method: "POST", headers: { origin: "https://dev.adogtame.vieerr.xyz" } })).status, 200);
    assert.equal((await app.request("/x", { method: "POST" })).status, 200);
    assert.equal((await app.request("/x", { headers: { origin: "https://malo.com" } })).status, 200);
  });

  test("sin Origin pasa solo si no hay cookie de sesión; crearApp lo aplica con la lista por omisión", async () => {
    const app = crearApp("t");
    app.post("/x", (c) => c.json({ ok: true }));
    const post = (headers: Record<string, string>) => app.request("/x", { method: "POST", headers });
    assert.equal((await post({})).status, 200); // curl, otro servicio, login
    assert.equal((await post({ origin: "https://dev.adogtame.vieerr.xyz" })).status, 200);
    assert.equal((await post({ origin: "http://localhost:5173", cookie: "adog_sesion=abc" })).status, 200);
    assert.equal((await post({ origin: "https://malo.com" })).status, 403);
    const sinOrigen = await post({ cookie: "otra=1; adog_sesion=abc" });
    assert.equal(sinOrigen.status, 403);
    assert.equal((await json(sinOrigen)).codigo, "SIN_PERMISO");
    assert.equal((await post({ cookie: "otra=1" })).status, 200);
    const sin = crearApp("t", undefined, { origenes: false });
    sin.post("/x", (c) => c.json({ ok: true }));
    assert.equal((await sin.request("/x", { method: "POST", headers: { origin: "https://malo.com" } })).status, 200);
  });

  test("la cookie de sesión es Strict y se lee del evento", () => {
    assert.match(cookieDeSesion("t"), /HttpOnly; Secure; SameSite=Strict; Path=\/$/);
    assert.match(cookieCerrada(), /SameSite=Strict.*Max-Age=0/);
    assert.equal(leerTokenDeCookies({ cookies: ["a=1", "adog_sesion=tok"] }), "tok");
    assert.equal(leerTokenDeCookies({ headers: { cookie: "a=1; adog_sesion=t2" } }), "t2");
    assert.equal(leerTokenDeCookies({ headers: {} }), undefined);
  });

  test("parsearCampos nombra las claves desconocidas", () => {
    const esquema = z.object({ a: z.string() }).strict();
    try {
      parsearCampos(esquema, { a: "x", rol: "ADMINISTRADOR" });
      assert.fail();
    } catch (e) {
      assert.equal((e as ApiError).status, 400);
      assert.deepEqual((e as ApiError).detalles, [{ campo: "rol", mensaje: "Este campo no se puede enviar." }]);
    }
  });
});
