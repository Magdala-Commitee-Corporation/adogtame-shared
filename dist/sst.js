/**
 * Ayuda para `sst.config.ts` (adog_ARCH.md §4.2): una función Lambda suscrita **directamente** a los temas SNS
 * de otros servicios, con filtro por `tipo`, reintentos asíncronos de Lambda y una cola SQS como destino de
 * fallos (DLQ, sin consumidor: no cuesta nada mientras está vacía). No hay colas intermedias ni *event source
 * mappings*, así que no hay sondeo ni costo en reposo.
 *
 * Usa los globales de SST (`sst`, `aws`), por eso se importa dentro de `run()`:
 *
 * ```ts
 * const { suscribirFuncionASns } = await import("@adogtame/shared/sst");
 * suscribirFuncionASns({
 *   nombre: "Events",
 *   funcion: { handler: "src/handlers/events.handler", timeout: "60 seconds", link: [sessions], environment: {...}, permissions: [...] },
 *   suscripciones: [
 *     { nombre: "Requests", topicArn: topicArn("requests"), tipos: ["RescatistaAprobado"] },
 *     { nombre: "Auth", topicArn: topicArn("auth"), tipos: ["CorreoSolicitado"] },
 *   ],
 * });
 * ```
 */
/** Crea la función, la DLQ, la configuración asíncrona y una suscripción por tema. Devuelve los recursos. */
export const suscribirFuncionASns = (opciones) => {
    const g = globalThis;
    const { sst, aws } = g;
    if (!sst?.aws || !aws)
        throw new Error("suscribirFuncionASns solo funciona dentro de sst.config.ts (faltan los globales de SST).");
    const dlq = new sst.aws.Queue(`${opciones.nombre}Dlq`);
    const funcion = new sst.aws.Function(opciones.nombre, {
        ...opciones.funcion,
        permissions: [...(opciones.funcion.permissions ?? []), { actions: ["sqs:SendMessage"], resources: [dlq.arn] }],
    });
    // Los eventos de SNS llegan como invocación asíncrona: Lambda reintenta y, agotado, envía el evento a la DLQ.
    const asincrona = new aws.lambda.FunctionEventInvokeConfig(`${opciones.nombre}Async`, {
        functionName: funcion.name,
        maximumRetryAttempts: opciones.reintentos ?? 2,
        maximumEventAgeInSeconds: opciones.edadMaximaSegundos ?? 3600,
        destinationConfig: { onFailure: { destination: dlq.arn } },
    });
    const suscripciones = opciones.suscripciones.map((s) => sst.aws.SnsTopic.subscribe(`${opciones.nombre}${s.nombre}`, s.topicArn, funcion, { filter: { tipo: s.tipos } }));
    return { funcion, dlq, asincrona, suscripciones };
};
