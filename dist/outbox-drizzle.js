/**
 * Outbox para servicios PostgreSQL (Auth, Dogs): el evento se guarda en la misma transacción que el
 * cambio y se publica justo después de la petición (adog_ARCH.md §4.2). Sin tareas programadas: un
 * evento que no salió lo reenvía la siguiente petición que use la base.
 *
 * Cada servicio declara su tabla `outbox` en su esquema de Drizzle (ver el README) y crea las
 * funciones con `crearOutboxDrizzle(outbox)`.
 */
import { asc, eq, isNull } from "drizzle-orm";
import { crearLogger } from "./logger.js";
/* eslint-enable @typescript-eslint/no-explicit-any */
export const MAX_POR_INVOCACION = 10;
export const crearOutboxDrizzle = (tabla, opciones = {}) => {
    const logger = opciones.logger ?? crearLogger(opciones.servicio ?? "outbox");
    /** Guarda un evento dentro de la transacción `tx` del cambio. */
    const encolar = (tx, tipo, datos) => tx.insert(tabla).values({ tipo, datos });
    /**
     * Publica los eventos pendientes, el más antiguo primero (hasta `MAX_POR_INVOCACION`). Entrega al
     * menos una vez: los consumidores son idempotentes. Si uno falla, se detiene para conservar el orden.
     */
    const publicarPendientes = async (db, publicar) => {
        const pendientes = await db
            .select()
            .from(tabla)
            .where(isNull(tabla.fechaEnvio))
            .orderBy(asc(tabla.fechaCambio))
            .limit(MAX_POR_INVOCACION);
        let enviados = 0;
        for (const fila of pendientes) {
            const evento = {
                idEvento: fila.idEvento,
                tipo: fila.tipo,
                fecha: new Date(fila.fechaCambio).toISOString(),
                datos: fila.datos,
            };
            try {
                await publicar(evento);
            }
            catch (error) {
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
