import { SESv2Client, SendEmailCommand } from "@aws-sdk/client-sesv2";
import { crearLogger, enmascararCorreo } from "../logger.js";
/** Rutas de la aplicación web a las que apuntan los enlaces (adog_ARCH.md, PLAN.md). */
export const RUTAS_ENLACE = {
    confirmarCorreo: "/confirmar-correo",
    restablecerContrasena: "/restablecer-contrasena",
    definirContrasena: "/definir-contrasena",
    confirmarCambioCorreo: "/confirmar-cambio-correo",
};
/** `https://dev.adogtame.vieerr.xyz/confirmar-correo?token=...` */
export const construirEnlace = (baseWeb, plantilla, token) => {
    const ruta = RUTAS_ENLACE[plantilla];
    if (!ruta)
        throw new Error(`La plantilla ${plantilla} no lleva enlace`);
    return `${baseWeb.replace(/\/$/, "")}${ruta}?token=${encodeURIComponent(token)}`;
};
const esc = (v) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const marco = (titulo, cuerpoHtml) => `<!doctype html><html lang="es"><body style="font-family:Arial,Helvetica,sans-serif;color:#222;max-width:560px;margin:auto;padding:16px">` +
    `<h2 style="margin:0 0 16px">${esc(titulo)}</h2>${cuerpoHtml}` +
    `<p style="color:#777;font-size:12px;margin-top:32px">Adogtame. Si no reconoces este mensaje, puedes ignorarlo.</p></body></html>`;
const boton = (enlace, texto) => `<p><a href="${esc(enlace)}" style="display:inline-block;background:#e8590c;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none">${esc(texto)}</a></p>` +
    `<p style="font-size:13px">Si el botón no funciona, copia este enlace en tu navegador:<br>${esc(enlace)}</p>`;
const saludo = (d) => (d.nombre ? `Hola, ${d.nombre}.` : "Hola.");
const conEnlace = (asunto, titulo, intro, accion, vigencia) => ({
    requeridos: ["enlace"],
    render: (d) => ({
        asunto,
        html: marco(titulo, `<p>${esc(saludo(d))}</p><p>${esc(intro)}</p>${boton(d.enlace, accion)}<p>${esc(vigencia)}</p>`),
        texto: `${saludo(d)}\n\n${intro}\n\n${d.enlace}\n\n${vigencia}`,
    }),
});
/** Plantillas en español neutro de todos los correos del sistema. */
export const PLANTILLAS = {
    confirmarCorreo: conEnlace("Confirma tu correo en Adogtame", "Confirma tu correo", "Gracias por registrarte en Adogtame. Para activar tu cuenta, confirma tu correo electrónico.", "Confirmar correo", "El enlace es de un solo uso y vence en 24 horas."),
    restablecerContrasena: conEnlace("Restablece tu contraseña de Adogtame", "Restablece tu contraseña", "Recibimos una solicitud para restablecer tu contraseña. Si fuiste tú, define una nueva con este enlace.", "Restablecer contraseña", "El enlace es de un solo uso y vence en 10 minutos. Si no lo pediste, ignora este mensaje: tu contraseña no cambia."),
    definirContrasena: conEnlace("Define tu contraseña de Adogtame", "Define tu contraseña", "Tu cuenta de Adogtame ya está lista. Define tu contraseña para empezar a usarla; este mismo paso confirma tu correo.", "Definir contraseña", "El enlace es de un solo uso y vence en 10 minutos. Si venció, usa «Olvidé mi contraseña» en la página de inicio de sesión."),
    confirmarCambioCorreo: conEnlace("Confirma tu nuevo correo en Adogtame", "Confirma tu nuevo correo", "Pediste cambiar el correo de tu cuenta de Adogtame a esta dirección. Confírmalo para completar el cambio.", "Confirmar nuevo correo", "El enlace es de un solo uso y vence en 10 minutos. Si no fuiste tú, ignora este mensaje: tu correo actual no cambia."),
    verificacionAprobada: {
        requeridos: ["tipo"],
        render: (d) => {
            const cuerpo = d.tipo === "refugio" ? "Tu solicitud de verificación como refugio fue aprobada." : "Tu solicitud de verificación como rescatista fue aprobada. Ya puedes publicar perros con la insignia de rescatista verificado.";
            return {
                asunto: "Tu solicitud de verificación fue aprobada",
                html: marco("Solicitud aprobada", `<p>${esc(saludo(d))}</p><p>${esc(cuerpo)}</p>`),
                texto: `${saludo(d)}\n\n${cuerpo}`,
            };
        },
    },
    verificacionRechazada: {
        requeridos: ["tipo"],
        render: (d) => {
            const que = d.tipo === "refugio" ? "como refugio" : "como rescatista";
            const motivo = d.motivo ? `Motivo: ${d.motivo}` : "";
            return {
                asunto: "Resultado de tu solicitud de verificación",
                html: marco("Solicitud rechazada", `<p>${esc(saludo(d))}</p><p>Tu solicitud de verificación ${esc(que)} no fue aprobada.</p>${motivo ? `<p>${esc(motivo)}</p>` : ""}<p>Puedes enviar una nueva solicitud cuando quieras.</p>`),
                texto: `${saludo(d)}\n\nTu solicitud de verificación ${que} no fue aprobada.${motivo ? `\n${motivo}` : ""}\n\nPuedes enviar una nueva solicitud cuando quieras.`,
            };
        },
    },
};
/** Genera el asunto y el cuerpo de una plantilla. Lanza si falta una variable obligatoria. */
export const renderizarCorreo = (plantilla, datos) => {
    const p = PLANTILLAS[plantilla];
    if (!p)
        throw new Error(`Plantilla de correo desconocida: ${plantilla}`);
    for (const campo of p.requeridos)
        if (!datos[campo])
            throw new Error(`Falta "${campo}" para la plantilla ${plantilla}`);
    return p.render(datos);
};
export const crearCorreoSes = (opciones) => {
    const cliente = opciones.cliente ?? new SESv2Client({});
    const logger = opciones.logger ?? crearLogger("correo");
    return {
        async enviar({ plantilla, para, datos }) {
            const mensaje = renderizarCorreo(plantilla, datos);
            if (opciones.registrarEnlaces && datos.enlace) {
                logger.info("enlace de correo (solo dev)", { plantilla, destinatario: enmascararCorreo(para), enlace: datos.enlace });
            }
            try {
                await cliente.send(new SendEmailCommand({
                    FromEmailAddress: opciones.remitente,
                    Destination: { ToAddresses: [para] },
                    Content: {
                        Simple: {
                            Subject: { Data: mensaje.asunto, Charset: "UTF-8" },
                            Body: { Html: { Data: mensaje.html, Charset: "UTF-8" }, Text: { Data: mensaje.texto, Charset: "UTF-8" } },
                        },
                    },
                }));
            }
            catch (error) {
                const nombre = error.name;
                // En sandbox SES rechaza las direcciones no verificadas: en dev basta con el enlace del registro.
                if (opciones.registrarEnlaces && ["MessageRejected", "AccountSuspendedException", "SendingPausedException"].includes(nombre)) {
                    logger.warn("SES rechazó el envío (sandbox); se omite en dev", { plantilla, destinatario: enmascararCorreo(para), error: nombre });
                    return;
                }
                throw error;
            }
        },
    };
};
