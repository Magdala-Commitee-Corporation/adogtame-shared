import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { crearConsumidorEventos, crearConsumidorSqs, crearPublicadorSns, leerEvento } from "../src/events.js";

const ID = "11111111-1111-4111-8111-111111111111";
let seq = 0;
const evento = (tipo: string, fecha: string, datos: unknown, idEvento = crypto.randomUUID()) => ({ idEvento, tipo, fecha, datos });
const registro = (e: unknown, envolver = true) => ({
  messageId: `m${++seq}`,
  body: JSON.stringify(envolver ? { Message: JSON.stringify(e), MessageAttributes: { tipo: { Value: (e as any).tipo } } } : e),
});
const lote = (...r: ReturnType<typeof registro>[]) => ({ Records: r }) as never;
const silencioso = { debug() {}, info() {}, warn() {}, error() {}, con() { return silencioso; } } as never;

describe("publicador SNS", () => {
  test("publica el cuerpo del evento con el atributo tipo", async () => {
    const enviados: any[] = [];
    const pub = crearPublicadorSns("arn:aws:sns:us-east-1:1:t", { send: async (c: any) => void enviados.push(c.input) } as never);
    await pub({ idEvento: ID, tipo: "CuentaEliminada", fecha: "2026-01-01T00:00:00.000Z", datos: { idUsuario: ID } });
    assert.equal(enviados[0].TopicArn, "arn:aws:sns:us-east-1:1:t");
    assert.equal(enviados[0].MessageAttributes.tipo.StringValue, "CuentaEliminada");
    assert.deepEqual(JSON.parse(enviados[0].Message), { idEvento: ID, tipo: "CuentaEliminada", fecha: "2026-01-01T00:00:00.000Z", datos: { idUsuario: ID } });
  });
});

describe("consumidor SQS", () => {
  const datosElim = (idUsuario = ID) => ({ idUsuario, fechaCambio: "2026-01-01T00:00:00.000Z" });

  test("lee eventos con y sin envoltorio de SNS", () => {
    const e = evento("PerroAdoptado", "2026-01-01T00:00:00.000Z", { idPerro: ID, motivo: "x" });
    assert.deepEqual(leerEvento(registro(e).body).evento, e);
    assert.deepEqual(leerEvento(registro(e, false).body).evento, e);
  });

  test("aplica el manejador por tipo, ignora los tipos sin manejador y descarta formatos inválidos", async () => {
    const aplicados: string[] = [];
    const h = crearConsumidorSqs({
      servicio: "t",
      logger: silencioso,
      manejadores: { CuentaEliminada: async (e) => void aplicados.push(e.datos.idUsuario) },
    });
    const r = await h(
      lote(
        registro(evento("CuentaEliminada", "2026-01-01T00:00:00.000Z", datosElim())),
        registro(evento("PerroAdoptado", "2026-01-01T00:00:00.000Z", { idPerro: ID, motivo: "x" })),
        registro(evento("CuentaEliminada", "2026-01-01T00:00:00.000Z", { idUsuario: "no-uuid" })),
      ),
    );
    assert.deepEqual(r, { batchItemFailures: [] });
    assert.deepEqual(aplicados, [ID]);
  });

  test("idempotencia: un idEvento ya procesado no se aplica de nuevo", async () => {
    const vistos = new Set<string>();
    let n = 0;
    const h = crearConsumidorSqs({
      servicio: "t",
      logger: silencioso,
      idempotencia: { yaProcesado: async (i) => vistos.has(i), marcarProcesado: async (i) => void vistos.add(i) },
      manejadores: { CuentaEliminada: async () => void n++ },
    });
    const e = evento("CuentaEliminada", "2026-01-01T00:00:00.000Z", datosElim());
    await h(lote(registro(e), registro(e)));
    await h(lote(registro(e)));
    assert.equal(n, 1);
  });

  test("orden: ignora el evento más antiguo que el último aplicado a la misma entidad", async () => {
    const fechas = new Map<string, string>();
    const aplicados: string[] = [];
    const h = crearConsumidorSqs({
      servicio: "t",
      logger: silencioso,
      orden: { ultimaFecha: async (k) => fechas.get(k), guardarFecha: async (k, f) => void fechas.set(k, f) },
      manejadores: {
        CuentaEliminada: { entidad: (e) => e.datos.idUsuario, aplicar: async (e) => void aplicados.push("eliminada") },
        CuentaRestaurada: { entidad: (e) => e.datos.idUsuario, aplicar: async () => void aplicados.push("restaurada") },
      },
    });
    const elim = evento("CuentaEliminada", "2026-01-01T10:00:00.000Z", datosElim());
    const rest = evento("CuentaRestaurada", "2026-01-01T11:00:00.000Z", datosElim());
    // Llegan en desorden en dos lotes distintos: la restauración primero.
    await h(lote(registro(rest)));
    await h(lote(registro(elim)));
    assert.deepEqual(aplicados, ["restaurada"]);
  });

  test("dentro de un lote se aplican por fecha del evento", async () => {
    const orden: string[] = [];
    const h = crearConsumidorSqs({
      servicio: "t",
      logger: silencioso,
      manejadores: { CuentaEliminada: async (e) => void orden.push(e.fecha), CuentaRestaurada: async (e) => void orden.push(e.fecha) },
    });
    await h(
      lote(
        registro(evento("CuentaRestaurada", "2026-01-01T11:00:00.000Z", datosElim())),
        registro(evento("CuentaEliminada", "2026-01-01T10:00:00.000Z", datosElim())),
      ),
    );
    assert.deepEqual(orden, ["2026-01-01T10:00:00.000Z", "2026-01-01T11:00:00.000Z"]);
  });

  test("un fallo devuelve solo ese registro a la cola y no se marca como procesado", async () => {
    const vistos = new Set<string>();
    const h = crearConsumidorSqs({
      servicio: "t",
      logger: silencioso,
      idempotencia: { yaProcesado: async (i) => vistos.has(i), marcarProcesado: async (i) => void vistos.add(i) },
      manejadores: {
        CuentaEliminada: async (e) => {
          if (e.datos.idUsuario === ID) throw new Error("falla");
        },
      },
    });
    const malo = registro(evento("CuentaEliminada", "2026-01-01T00:00:00.000Z", datosElim()));
    const bueno = registro(evento("CuentaEliminada", "2026-01-01T00:00:01.000Z", datosElim("22222222-2222-4222-8222-222222222222")));
    const r = await h(lote(malo, bueno));
    assert.deepEqual(r.batchItemFailures, [{ itemIdentifier: malo.messageId }]);
    assert.equal(vistos.size, 1);
  });
});

describe("consumidor con SNS directo", () => {
  const sns = (e: unknown, id = `s${++seq}`) => ({
    EventSource: "aws:sns",
    Sns: { MessageId: id, Message: JSON.stringify(e), MessageAttributes: { tipo: { Type: "String", Value: (e as any).tipo } } },
  });
  const ev = (idUsuario: string, fecha = "2026-01-01T00:00:00.000Z") => evento("CuentaEliminada", fecha, { idUsuario, fechaCambio: fecha });

  test("procesa Records[].Sns y no devuelve nada", async () => {
    const aplicados: string[] = [];
    const h = crearConsumidorEventos({ servicio: "t", logger: silencioso, manejadores: { CuentaEliminada: async (e) => void aplicados.push(e.datos.idUsuario) } });
    const r = await h({ Records: [sns(ev(ID))] } as never);
    assert.equal((r as unknown), undefined);
    assert.deepEqual(aplicados, [ID]);
  });

  test("un fallo lanza el error para que Lambda reintente, después de procesar el resto", async () => {
    const otro = "22222222-2222-4222-8222-222222222222";
    const aplicados: string[] = [];
    const h = crearConsumidorEventos({
      servicio: "t",
      logger: silencioso,
      manejadores: {
        CuentaEliminada: async (e) => {
          if (e.datos.idUsuario === ID) throw new Error("falla");
          aplicados.push(e.datos.idUsuario);
        },
      },
    });
    await assert.rejects(h({ Records: [sns(ev(ID)), sns(ev(otro, "2026-01-01T00:00:01.000Z"))] } as never), /falla/);
    assert.deepEqual(aplicados, [otro]);
  });

  test("toma el tipo del atributo si el cuerpo no lo trae y respeta la idempotencia", async () => {
    const vistos = new Set<string>();
    let n = 0;
    const h = crearConsumidorEventos({
      servicio: "t",
      logger: silencioso,
      idempotencia: { yaProcesado: async (i) => vistos.has(i), marcarProcesado: async (i) => void vistos.add(i) },
      manejadores: { CuentaEliminada: async () => void n++ },
    });
    const e = ev(ID);
    await h({ Records: [sns(e)] } as never);
    await h({ Records: [sns(e)] } as never);
    assert.equal(n, 1);
  });
});
