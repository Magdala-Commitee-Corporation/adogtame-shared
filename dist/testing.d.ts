import { type Identidad } from "./contracts/comun.js";
/**
 * Entorno de Hono para pruebas: `app.request(ruta, init, entornoConIdentidad(ident))` simula lo que
 * entrega el autorizador. Sin argumento (o `null`) simula a un visitante.
 */
export declare const entornoConIdentidad: (ident?: Identidad | null) => {
    event: {
        requestContext: {
            requestId: string;
            authorizer: {
                lambda: {
                    idUsuario: string;
                    rol: "" | "ADMINISTRADOR" | "MIEMBRO" | "REFUGIO" | "RESCATISTA";
                    idPersona: string;
                    idRefugio: string;
                };
            };
        };
    };
};
