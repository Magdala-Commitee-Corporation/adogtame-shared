import { SESv2Client } from "@aws-sdk/client-sesv2";
import type { PlantillaCorreo } from "../contracts/eventos.js";
import { type Logger } from "../logger.js";
export interface MensajeCorreo {
    asunto: string;
    html: string;
    texto: string;
}
/** Rutas de la aplicación web a las que apuntan los enlaces (adog_ARCH.md, PLAN.md). */
export declare const RUTAS_ENLACE: Partial<Record<PlantillaCorreo, string>>;
/** `https://dev.adogtame.vieerr.xyz/confirmar-correo?token=...` */
export declare const construirEnlace: (baseWeb: string, plantilla: PlantillaCorreo, token: string) => string;
interface Plantilla {
    /** Variables obligatorias en `datos`. */
    requeridos: string[];
    render: (d: Record<string, string>) => MensajeCorreo;
}
/** Plantillas en español neutro de todos los correos del sistema. */
export declare const PLANTILLAS: Record<PlantillaCorreo, Plantilla>;
/** Genera el asunto y el cuerpo de una plantilla. Lanza si falta una variable obligatoria. */
export declare const renderizarCorreo: (plantilla: PlantillaCorreo, datos: Record<string, string>) => MensajeCorreo;
/** Contrato del adaptador de correo (`IServicioCorreo`). */
export interface ServicioCorreo {
    enviar(solicitud: {
        plantilla: PlantillaCorreo;
        para: string;
        datos: Record<string, string>;
    }): Promise<void>;
}
export interface OpcionesCorreoSes {
    /** `no-reply@adogtame.vieerr.xyz` (SSM `/adogtame/<stage>/email/sender`). */
    remitente: string;
    cliente?: Pick<SESv2Client, "send">;
    /**
     * Solo en `dev` (`EMAIL_LOG_LINKS=true`): escribe el enlace en el registro y no falla si SES
     * (en sandbox) rechaza una dirección no verificada.
     */
    registrarEnlaces?: boolean;
    logger?: Logger;
}
export declare const crearCorreoSes: (opciones: OpcionesCorreoSes) => ServicioCorreo;
export {};
