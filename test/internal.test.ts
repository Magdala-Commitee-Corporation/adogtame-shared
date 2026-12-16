import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { conErroresComoDependencia, crearClienteInterno, crearManejadorInterno, type SolicitudInterna } from "../src/internal.js";
import { ApiError, noEncontrado } from "../src/errors.js";

const ID = "11111111-1111-4111-8111-111111111111";

const handlerAuth = crearManejadorInterno("auth", {
  validarSesion: async ({ token }) => ({ identidad: token === "ok" ? { idUsuario: ID, rol: "MIEMBRO" as const, idPersona: ID, idRefugio: null } : null }),
  obtenerPublicadores: async () => {
    throw noEncontrado("No existe.");
  },
  obtenerContactoSolicitante: async () => {
    throw new Error("boom con datos internos");
  },
  existeCuentaConCorreo: async ({ correo }) => ({ existe: correo === "a@b.com" }),
  crearCuentaRefugio: async () => ({ idUsuario: ID, idRefugio: ID, creada: true }),
});
const sol = (extra: Partial<SolicitudInterna> = {}): SolicitudInterna => ({ op: "validarSesion", args: { token: "ok" }, caller: "dogs", requestId: "r1", ...extra });

describe("manejador interno", () => {
  test("ejecuta la operación y valida los argumentos con el contrato", async () => {
    const r = await handlerAuth(sol());
    assert.equal(r.ok, true);
    assert.equal((r as any).data.identidad.rol, "MIEMBRO");
    const bad = await handlerAuth(sol({ args: {} }));
    assert.equal(bad.ok, false);
    assert.equal((bad as any).error.codigo, "VALIDACION");
    // normaliza el correo con el esquema
    assert.deepEqual(await handlerAuth(sol({ op: "existeCuentaConCorreo", args: { correo: " A@B.com " } })), { ok: true, data: { existe: true } });
  });

  test("rechaza llamantes que no son servicios de Adogtame y operaciones desconocidas", async () => {
    const a = await handlerAuth(sol({ caller: "intruso" as never }));
    assert.equal((a as any).error.codigo, "SIN_PERMISO");
    const b = await handlerAuth(sol({ op: "nada" }));
    assert.equal((b as any).error.codigo, "NO_ENCONTRADO");
  });

  test("traduce ApiError y oculta los errores no previstos", async () => {
    const a = await handlerAuth(sol({ op: "obtenerPublicadores", args: { ids: [] } }));
    assert.deepEqual(a, { ok: false, error: { codigo: "NO_ENCONTRADO", mensaje: "No existe." } });
    const b = await handlerAuth(sol({ op: "obtenerContactoSolicitante", args: { ids: [] } }));
    assert.deepEqual(b, { ok: false, error: { codigo: "ERROR_INTERNO", mensaje: "Ocurrió un error inesperado." } });
  });
});

describe("cliente interno", () => {
  const cliente = (invocar: Parameters<typeof crearClienteInterno>[1]["invocar"], extra = {}) =>
    crearClienteInterno("auth", { llamante: "dogs", funcion: () => "fn-auth", invocar, ...extra });

  test("llama al manejador con caller y requestId y devuelve los datos", async () => {
    const vistos: SolicitudInterna[] = [];
    const c = cliente(async (_f, carga) => {
      vistos.push(carga);
      return handlerAuth(carga);
    });
    const r = await c.llamar("validarSesion", { token: "ok" }, { requestId: "abc" });
    assert.equal(r.identidad?.idUsuario, ID);
    assert.equal(vistos[0].caller, "dogs");
    assert.equal(vistos[0].requestId, "abc");
  });

  test("convierte la respuesta de error en ApiError con el código", async () => {
    const c = cliente(async (_f, carga) => handlerAuth(carga));
    await assert.rejects(c.llamar("obtenerPublicadores", { ids: [] }), (e: any) => e.status === 404 && e.codigo === "NO_ENCONTRADO");
  });

  test("reintenta una vez las lecturas y nunca las escrituras", async () => {
    let n = 0;
    const falla = async () => {
      n++;
      throw new Error("red");
    };
    await assert.rejects(cliente(falla).llamar("existeCuentaConCorreo", { correo: "a@b.com" }), (e: any) => e.status === 502 && e.codigo === "DEPENDENCIA_NO_DISPONIBLE");
    assert.equal(n, 2);
    n = 0;
    await assert.rejects(cliente(falla).llamar("crearCuentaRefugio", { idSolicitud: ID, correo: "a@b.com", refugio: { nombreInstitucion: "X", ubicacion: "Y", telefono: "0991234567" } }));
    assert.equal(n, 1);
  });

  test("tiempo agotado responde 504 y sin función configurada 503", async () => {
    const lento = cliente((_f, _c, señal) => new Promise((_, rej) => señal.addEventListener("abort", () => rej(Object.assign(new Error("abort"), { name: "AbortError" })))), { timeoutMs: 20 });
    await assert.rejects(lento.llamar("crearCuentaRefugio", { idSolicitud: ID, correo: "a@b.com", refugio: { nombreInstitucion: "X", ubicacion: "Y", telefono: "0991234567" } }), (e: any) => e.status === 504);
    const sin = crearClienteInterno("auth", { llamante: "dogs", funcion: () => undefined });
    await assert.rejects(sin.llamar("existeCuentaConCorreo", { correo: "a@b.com" }), (e: any) => e.status === 503);
  });
});

describe("conErroresComoDependencia", () => {
  const falla = (error: unknown) => ({ llamar: async () => { throw error; } });
  test("ERROR_INTERNO del otro servicio pasa a 502; un error de negocio se conserva", async () => {
    await assert.rejects(conErroresComoDependencia(falla(new ApiError(500, "ERROR_INTERNO", "x"))).llamar(), (e: ApiError) => e.status === 502 && e.codigo === "DEPENDENCIA_NO_DISPONIBLE");
    await assert.rejects(conErroresComoDependencia(falla(new ApiError(404, "NO_ENCONTRADO", "x"))).llamar(), (e: ApiError) => e.status === 404);
  });
  test("con errores: todos cualquier fallo es 503 con el mensaje dado y se registra", async () => {
    const vistos: unknown[] = [];
    const c = conErroresComoDependencia(falla(new Error("boom")), { errores: "todos", mensaje: "No pudimos comprobarlo.", alFallar: (e) => vistos.push(e) });
    await assert.rejects(c.llamar(), (e: ApiError) => e.status === 503 && e.message === "No pudimos comprobarlo.");
    assert.equal(vistos.length, 1);
    // Aunque el cliente ya lance DEPENDENCIA_NO_DISPONIBLE (502), el llamante recibe 503 con su mensaje.
    const caido = conErroresComoDependencia(falla(new ApiError(502, "DEPENDENCIA_NO_DISPONIBLE", "x")), { errores: "todos", mensaje: "No pudimos comprobarlo." });
    await assert.rejects(caido.llamar(), (e: ApiError) => e.status === 503 && e.message === "No pudimos comprobarlo.");
  });
});
