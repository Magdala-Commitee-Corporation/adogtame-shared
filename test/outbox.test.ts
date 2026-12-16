import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { jsonb, pgTable, timestamp, uuid, varchar } from "drizzle-orm/pg-core";
import { crearOutboxDrizzle } from "../src/outbox-drizzle.js";
import { type AccesoDynamo, crearOutboxDynamo, elementoOutbox } from "../src/outbox-dynamo.js";
import type { EventoSalida } from "../src/events.js";

const outbox = pgTable("outbox", {
  idEvento: uuid("id_evento").primaryKey().defaultRandom(),
  tipo: varchar("tipo", { length: 50 }).notNull(),
  datos: jsonb("datos").notNull(),
  fechaCambio: timestamp("fecha_cambio", { withTimezone: true }).notNull().defaultNow(),
  fechaEnvio: timestamp("fecha_envio", { withTimezone: true }),
});
const ID = "11111111-1111-4111-8111-111111111111";
const silencioso = { debug() {}, info() {}, warn() {}, error() {}, con() { return silencioso; } } as never;

const crearBase = async () => {
  const client = new PGlite();
  await client.exec(`CREATE TABLE outbox (id_evento uuid PRIMARY KEY DEFAULT gen_random_uuid(), tipo varchar(50) NOT NULL, datos jsonb NOT NULL, fecha_cambio timestamptz NOT NULL DEFAULT now(), fecha_envio timestamptz)`);
  return drizzle(client);
};

describe("outbox con Drizzle", () => {
  test("encola dentro de la transacción y publica en orden; un fallo conserva el resto", async () => {
    const db = await crearBase();
    const { encolar, publicarPendientes } = crearOutboxDrizzle(outbox as never, { logger: silencioso });
    await db.transaction(async (tx) => {
      await encolar(tx, "CuentaEliminada", { idUsuario: ID });
      await encolar(tx, "CuentaRestaurada", { idUsuario: ID });
    });
    const vistos: EventoSalida[] = [];
    let falla = true;
    const publicar = async (e: EventoSalida) => {
      if (falla && vistos.length === 1) throw new Error("SNS caído");
      vistos.push(e);
    };
    assert.equal(await publicarPendientes(db as never, publicar), 1);
    assert.equal(vistos[0].tipo, "CuentaEliminada");
    falla = false;
    assert.equal(await publicarPendientes(db as never, publicar), 1);
    assert.deepEqual(vistos.map((e) => e.tipo), ["CuentaEliminada", "CuentaRestaurada"]);
    assert.equal(await publicarPendientes(db as never, publicar), 0);
    assert.match(vistos[0].fecha, /^\d{4}-\d\d-\d\dT.*Z$/);
  });

  test("si la transacción se revierte, no queda evento", async () => {
    const db = await crearBase();
    const { encolar, publicarPendientes } = crearOutboxDrizzle(outbox as never);
    await assert.rejects(
      db.transaction(async (tx) => {
        await encolar(tx, "CuentaEliminada", { idUsuario: ID });
        throw new Error("rollback");
      }),
    );
    assert.equal(await publicarPendientes(db as never, async () => {}), 0);
  });
});

describe("outbox con DynamoDB", () => {
  const acceso = () => {
    const items: Record<string, any>[] = [];
    const a: AccesoDynamo = {
      consultarPendientes: async (_t, limite) => items.filter((i) => i.pendiente === "1").sort((x, y) => x.fecha.localeCompare(y.fecha)).slice(0, limite),
      marcarEnviado: async (_t, pk, f) => {
        const i = items.find((x) => x.pk === pk)!;
        delete i.pendiente;
        i.fechaEnvio = f;
      },
    };
    return { items, a };
  };

  test("el elemento Put lleva el evento pendiente y no pisa uno existente", () => {
    const el = elementoOutbox("tabla", "AdopcionAceptada", { idSolicitud: ID, idPerro: ID }, { idEvento: ID, fecha: "2026-01-01T00:00:00.000Z" });
    const put = (el as any).Put;
    assert.equal(put.Item.pk, `OUTBOX#${ID}`);
    assert.equal(put.Item.pendiente, "1");
    assert.equal(put.ConditionExpression, "attribute_not_exists(pk)");
  });

  test("publica los pendientes en orden y los marca como enviados", async () => {
    const { items, a } = acceso();
    const o = crearOutboxDynamo(a, "tabla", { logger: silencioso });
    for (const [i, fecha] of ["2026-01-01T00:00:02.000Z", "2026-01-01T00:00:01.000Z"].entries()) {
      const put = (o.elemento("AdopcionAceptada", { n: i }) as any).Put.Item;
      items.push({ ...put, fecha });
    }
    const vistos: string[] = [];
    assert.equal(await o.publicarPendientes(async (e) => void vistos.push(e.fecha)), 2);
    assert.deepEqual(vistos, ["2026-01-01T00:00:01.000Z", "2026-01-01T00:00:02.000Z"]);
    assert.equal(await o.publicarPendientes(async () => {}), 0);
  });

  test("ante un fallo se detiene y deja el resto pendiente", async () => {
    const { items, a } = acceso();
    const o = crearOutboxDynamo(a, "tabla", { logger: silencioso });
    items.push({ ...(o.elemento("PerroAdoptado", {}) as any).Put.Item, fecha: "2026-01-01T00:00:01.000Z" });
    assert.equal(await o.publicarPendientes(async () => { throw new Error("x"); }), 0);
    assert.equal(items[0].pendiente, "1");
  });
});
