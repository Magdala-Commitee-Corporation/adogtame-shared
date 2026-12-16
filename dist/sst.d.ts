/**
 * Ayuda para `sst.config.ts` (adog_ARCH.md §4.2): una función Lambda suscrita **directamente** a los temas SNS
 * de otros servicios, con filtro por `tipo`, reintentos asíncronos de Lambda y una cola SQS como destino de
 * fallos (DLQ, sin consumidor: no cuesta nada mientras está vacía). No hay colas intermedias ni *event source
 * mappings*, así que no hay sondeo ni costo en reposo.
 *
 * Los globales de SST (`sst`, `aws`) no son visibles desde un módulo de `node_modules`: se pasan como argumento.
 *
 * ```ts
 * const { suscribirFuncionASns } = await import("@adogtame/shared/sst");
 * suscribirFuncionASns({
 *   sst, aws,
 *   nombre: "Events",
 *   funcion: { handler: "src/handlers/events.handler", timeout: "60 seconds", link: [sessions], environment: {...}, permissions: [...] },
 *   suscripciones: [
 *     { nombre: "Requests", topicArn: topicArn("requests"), tipos: ["RescatistaAprobado"] },
 *     { nombre: "Auth", topicArn: topicArn("auth"), tipos: ["CorreoSolicitado"] },
 *   ],
 * });
 * ```
 */
export interface SuscripcionSns {
    /** Sufijo del nombre lógico del recurso (único dentro de la función). */
    nombre: string;
    /** ARN del tema (de SSM `/adogtame/<stage>/topics/<publicador>-events-arn`). */
    topicArn: unknown;
    /** Tipos de evento que recibe de ese tema (atributo de mensaje `tipo`). */
    tipos: string[];
}
export interface OpcionesFuncionSns {
    /** Los globales `sst` y `aws` de `sst.config.ts`. */
    sst: any;
    aws: any;
    /** Nombre lógico de la función (y prefijo de la DLQ y de la configuración asíncrona). */
    nombre: string;
    /** Argumentos de `sst.aws.Function`: `handler`, `timeout`, `link`, `environment`, `permissions`... */
    funcion: Record<string, unknown> & {
        permissions?: unknown[];
    };
    suscripciones: SuscripcionSns[];
    /** Reintentos de Lambda tras el primer fallo (0 a 2). Por omisión 2. */
    reintentos?: 0 | 1 | 2;
    /** Antigüedad máxima de un evento reintentable, en segundos. Por omisión 3600. */
    edadMaximaSegundos?: number;
}
/** Crea la función, la DLQ, la configuración asíncrona y una suscripción por tema. Devuelve los recursos. */
export declare const suscribirFuncionASns: (opciones: OpcionesFuncionSns) => {
    funcion: any;
    dlq: any;
    asincrona: any;
    suscripciones: any[];
};
