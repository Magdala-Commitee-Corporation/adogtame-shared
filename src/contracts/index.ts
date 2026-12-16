import { operacionesAuth } from "./auth.js";
import type { Servicio } from "./comun.js";
import { operacionesDogs } from "./dogs.js";
import { operacionesRecommendation } from "./recommendation.js";
import { operacionesRequests } from "./requests.js";

export * from "./comun.js";
export * from "./auth.js";
export * from "./dogs.js";
export * from "./requests.js";
export * from "./recommendation.js";
export * from "./eventos.js";

/** Catálogo de operaciones internas por servicio (adog_MS.md §7). */
export const contratos = {
  auth: operacionesAuth,
  dogs: operacionesDogs,
  requests: operacionesRequests,
  recommendation: operacionesRecommendation,
} as const satisfies Record<Servicio, unknown>;

export type Contratos = typeof contratos;
