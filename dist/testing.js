import { contextoDeIdentidad } from "./identity.js";
/**
 * Entorno de Hono para pruebas: `app.request(ruta, init, entornoConIdentidad(ident))` simula lo que
 * entrega el autorizador. Sin argumento (o `null`) simula a un visitante.
 */
export const entornoConIdentidad = (ident = null) => ({
    event: { requestContext: { requestId: "test", authorizer: { lambda: contextoDeIdentidad(ident) } } },
});
