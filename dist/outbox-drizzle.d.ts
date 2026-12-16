import type { AnyPgColumn, PgTable } from "drizzle-orm/pg-core";
import type { TipoEvento } from "./contracts/eventos.js";
import type { Publicador } from "./events.js";
import { type Logger } from "./logger.js";
/** Columnas que debe tener la tabla `outbox` del servicio (nombres de propiedad de Drizzle). */
export type TablaOutbox = PgTable & {
    idEvento: AnyPgColumn;
    tipo: AnyPgColumn;
    datos: AnyPgColumn;
    fechaCambio: AnyPgColumn;
    fechaEnvio: AnyPgColumn;
};
type BaseLike = {
    select: (...a: any[]) => any;
    update: (...a: any[]) => any;
};
type TxLike = {
    insert: (...a: any[]) => any;
};
export declare const MAX_POR_INVOCACION = 10;
export interface FilaOutbox {
    idEvento: string;
    tipo: string;
    datos: unknown;
    fechaCambio: Date | string;
    fechaEnvio: Date | string | null;
}
export declare const crearOutboxDrizzle: (tabla: TablaOutbox, opciones?: {
    servicio?: string;
    logger?: Logger;
}) => {
    encolar: (tx: TxLike, tipo: TipoEvento, datos: Record<string, unknown>) => Promise<unknown>;
    publicarPendientes: (db: BaseLike, publicar: Publicador) => Promise<number>;
};
export {};
