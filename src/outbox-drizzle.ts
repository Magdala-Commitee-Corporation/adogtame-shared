/**
 * Outbox para servicios PostgreSQL (Auth, Dogs): el evento se guarda en la misma transacción que el
 * cambio y se publica justo después de la petición (adog_ARCH.md §4.2). Sin tareas programadas: un
 * evento que no salió lo reenvía la siguiente petición que use la base.
 *
 * Cada servicio declara su tabla `outbox` en su esquema de Drizzle (ver el README) y crea las
 * funciones con `crearOutboxDrizzle(outbox)`.
 */
import { asc, eq, isNull } from "drizzle-orm";
import type { AnyPgColumn, PgTable } from "drizzle-orm/pg-core";
import type { TipoEvento } from "./contracts/eventos.js";
import type { EventoSalida, Publicador } from "./events.js";
import { type Logger, crearLogger } from "./logger.js";

/** Columnas que debe tener la tabla `outbox` del servicio (nombres de propiedad de Drizzle). */
export type TablaOutbox = PgTable & {
  idEvento: AnyPgColumn;
  tipo: AnyPgColumn;
  datos: AnyPgColumn;
  fechaCambio: AnyPgColumn;
  fechaEnvio: AnyPgColumn;
};

// Tipos mínimos para no depender de la forma exacta de la base ni de la transacción de cada servicio.
/* eslint-disable @typescript-eslint/no-explicit-any */
type BaseLike = {
  select: (...a: any[]) => any;
  update: (...a: any[]) => any;
};
type TxLike = { insert: (...a: any[]) => any };
/* eslint-enable @typescript-eslint/no-explicit-any */

export const MAX_POR_INVOCACION = 10;

export interface FilaOutbox {
  idEvento: string;
  tipo: string;
  datos: unknown;
  fechaCambio: Date | string;
  fechaEnvio: Date | string | null;
}

export const crearOutboxDrizzle = (tabla: TablaOutbox, opciones: { servicio?: string; logger?: Logger } = {}) => {
  const logger = opciones.logger ?? crearLogger(opciones.servicio ?? "outbox");

  /** Guarda un evento dentro de la transacción `tx` del cambio. */
  const encolar = (tx: TxLike, tipo: TipoEvento, datos: Record<string, unknown>): Promise<unknown> =>
    tx.insert(tabla).values({ tipo, datos });

  /**
   * Publica los eventos pendientes, el más antiguo primero (hasta `MAX_POR_INVOCACION`). Entrega al
   * menos una vez: los consumidores son idempotentes. Si uno falla, se detiene para conservar el orden.
   */
  const publicarPendientes = async (db: BaseLike, publicar: Publicador): Promise<number> => {
    const pendientes: FilaOutbox[] = await db
      .select()
      .from(tabla)
      .where(isNull(tabla.fechaEnvio))
      .orderBy(asc(tabla.fechaCambio))
      .limit(MAX_POR_INVOCACION);
    let enviados = 0;
    for (const fila of pendientes) {
      const evento: EventoSalida = {
        idEvento: fila.idEvento,
        tipo: fila.tipo,
        fecha: new Date(fila.fechaCambio).toISOString(),
        datos: fila.datos,
      };
      try {
        await publicar(evento);
      } catch (error) {
        logger.error("falló la publicación del evento", { idEvento: fila.idEvento, error: String(error) });
        break;
      }
      await db.update(tabla).set({ fechaEnvio: new Date() }).where(eq(tabla.idEvento, fila.idEvento));
      enviados++;
    }
    return enviados;
  };

  return { encolar, publicarPendientes };
};
