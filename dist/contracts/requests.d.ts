import { z } from "zod";
/** Operaciones internas de `Requests` (adog_MS.md §5.5). */
export declare const operacionesRequests: {
    /** Rechaza las solicitudes pendientes de un perro (adoptado manualmente o eliminado). Idempotente y sin aviso. */
    readonly rechazarPendientesDelPerro: {
        readonly lectura: false;
        readonly args: z.ZodObject<{
            idPerro: z.ZodUUID;
        }, z.core.$strip>;
        readonly resultado: z.ZodObject<{
            rechazadas: z.ZodNumber;
        }, z.core.$strip>;
    };
    /** ¿El correo está reservado por una solicitud de refugio pendiente? */
    readonly existeSolicitudRefugioPendiente: {
        readonly lectura: true;
        readonly args: z.ZodObject<{
            correo: z.ZodPipe<z.ZodString, z.ZodEmail>;
        }, z.core.$strip>;
        readonly resultado: z.ZodObject<{
            existe: z.ZodBoolean;
        }, z.core.$strip>;
    };
};
