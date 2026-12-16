import { z } from "zod";
import { IdSchema } from "./comun.js";
/** Operaciones internas de `Requests` (adog_MS.md §5.5). */
export const operacionesRequests = {
    /** Rechaza las solicitudes pendientes de un perro (adoptado manualmente o eliminado). Idempotente y sin aviso. */
    rechazarPendientesDelPerro: {
        lectura: false,
        args: z.object({ idPerro: IdSchema }),
        resultado: z.object({ rechazadas: z.number().int().min(0) }),
    },
    /** ¿El correo está reservado por una solicitud de refugio pendiente? */
    existeSolicitudRefugioPendiente: {
        lectura: true,
        args: z.object({ correo: z.string().trim().toLowerCase().pipe(z.email().max(120)) }),
        resultado: z.object({ existe: z.boolean() }),
    },
};
