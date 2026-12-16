import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { crearLogger, enmascararCorreo, edadEnAnios, esMayorDeEdad, esTelefonoValido, sanitizarTexto, contextoDeIdentidad, identidadDeContexto, contratos, eventosSchemas, PLANTILLAS_CORREO, SERVICIOS } from "../src/index.js";

describe("logger", () => {
  test("no registra contraseñas, tokens ni datos de contacto completos", () => {
    const lineas: string[] = [];
    const log = crearLogger("auth", { requestId: "r1" }, (l) => lineas.push(l), "debug");
    log.info("login", { correo: "ana@example.com", contrasena: "secreta123", token: "abc", sesion: { cookie: "x", telefono: "0991234567" }, ok: true });
    const l = JSON.parse(lineas[0]);
    assert.equal(l.contrasena, "[oculto]");
    assert.equal(l.token, "[oculto]");
    assert.equal(l.sesion.cookie, "[oculto]");
    assert.equal(l.correo, "a***@example.com");
    assert.equal(l.sesion.telefono, "******67");
    assert.equal(l.requestId, "r1");
    assert.ok(!lineas[0].includes("secreta123") && !lineas[0].includes("0991234567"));
    assert.equal(enmascararCorreo("x"), "***");
  });

  test("respeta el nivel mínimo y los campos fijos de con()", () => {
    const lineas: string[] = [];
    const log = crearLogger("s", {}, (l) => lineas.push(l), "warn").con({ a: 1 });
    log.info("no");
    log.error("si");
    assert.equal(lineas.length, 1);
    assert.equal(JSON.parse(lineas[0]).a, 1);
  });
});

describe("validación", () => {
  test("teléfono, mayoría de edad y sanitización", () => {
    assert.equal(esTelefonoValido("0991234567"), true);
    for (const t of ["1991234567", "099123456", "09912345678", "09a1234567"]) assert.equal(esTelefonoValido(t), false, t);
    const hoy = new Date("2026-06-15T12:00:00Z");
    assert.equal(edadEnAnios("2008-06-15", hoy), 18);
    assert.equal(esMayorDeEdad("2008-06-16", hoy), false);
    assert.equal(esMayorDeEdad("2008-06-15", hoy), true);
    assert.equal(sanitizarTexto("  Hola <b>mundo</b>\u0000\n "), "Hola mundo");
  });
});

describe("identidad y contratos", () => {
  test("el contexto del autorizador va y viene; vacío es visitante", () => {
    const ID = "11111111-1111-4111-8111-111111111111";
    const i = { idUsuario: ID, rol: "REFUGIO" as const, idPersona: null, idRefugio: ID };
    assert.deepEqual(contextoDeIdentidad(i), { idUsuario: ID, rol: "REFUGIO", idPersona: "", idRefugio: ID });
    assert.deepEqual(identidadDeContexto(contextoDeIdentidad(i)), i);
    assert.equal(identidadDeContexto(contextoDeIdentidad(null)), null);
    assert.equal(identidadDeContexto(undefined), null);
  });

  test("hay contrato para cada operación interna y cada evento del PLAN", () => {
    assert.deepEqual(Object.keys(contratos.auth).sort(), ["crearCuentaRefugio", "existeCuentaConCorreo", "obtenerContactoSolicitante", "obtenerPublicadores", "validarSesion"]);
    assert.deepEqual(Object.keys(contratos.dogs).sort(), ["candidatos", "consultarPerros", "listarPerrosDePublicador", "marcarAdoptado"]);
    assert.deepEqual(Object.keys(contratos.requests).sort(), ["existeSolicitudRefugioPendiente", "rechazarPendientesDelPerro"]);
    assert.deepEqual(Object.keys(eventosSchemas).sort(), ["AdopcionAceptada", "CorreoSolicitado", "CuentaEliminada", "CuentaRestaurada", "PerroAdoptado", "PerroEliminado", "RescatistaAprobado"]);
    assert.equal(SERVICIOS.length, 4);
    assert.equal(PLANTILLAS_CORREO.length, 6);
  });

  test("los lotes están limitados a 100 ids", () => {
    const id = "11111111-1111-4111-8111-111111111111";
    assert.ok(contratos.auth.obtenerPublicadores.args.safeParse({ ids: Array(100).fill(id) }).success);
    assert.ok(!contratos.auth.obtenerPublicadores.args.safeParse({ ids: Array(101).fill(id) }).success);
  });

  test("CorreoSolicitado exige plantilla conocida y destinatario", () => {
    const base = { idEvento: "11111111-1111-4111-8111-111111111111", tipo: "CorreoSolicitado", fecha: "2026-01-01T00:00:00.000Z" };
    assert.ok(eventosSchemas.CorreoSolicitado.safeParse({ ...base, datos: { plantilla: "confirmarCorreo", para: "a@b.com", datos: { enlace: "x" } } }).success);
    assert.ok(!eventosSchemas.CorreoSolicitado.safeParse({ ...base, datos: { plantilla: "otra", para: "a@b.com", datos: {} } }).success);
  });
});

describe("idempotencia en DynamoDB", () => {
  test("guarda EVENT#<id> con TTL y lo reconoce", async () => {
    const { crearIdempotenciaDynamo } = await import("../src/idempotencia-dynamo.js");
    const items = new Map<string, Record<string, unknown>>();
    const cliente = {
      send: async (c: any) => {
        if (c.constructor.name === "PutCommand") items.set(c.input.Item.pk, c.input.Item);
        return { Item: c.constructor.name === "GetCommand" ? items.get(c.input.Key.pk) : undefined };
      },
    };
    const i = crearIdempotenciaDynamo(cliente, "t", { ahora: () => new Date("2026-01-01T00:00:00Z"), dias: 1 });
    assert.equal(await i.yaProcesado("a"), false);
    await i.marcarProcesado("a");
    assert.equal(await i.yaProcesado("a"), true);
    assert.equal(items.get("EVENT#a")?.expiraEn, Math.floor(Date.parse("2026-01-02T00:00:00Z") / 1000));
  });
});
