import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { PLANTILLA_NOMBRES } from "./nombres.js";
import { construirEnlace, crearCorreoSes, renderizarCorreo } from "../src/adapters/email.js";
import { crearAlmacenamientoS3, detectarImagen, esClaveTemporal, MAX_BYTES_IMAGEN, validarImagen } from "../src/adapters/storage.js";
import { cat, jpegConExif, pngConTexto, txt, u8, webpConExif } from "./helpers.js";

describe("correo", () => {
  test("cada plantilla genera asunto, HTML y texto en español", () => {
    for (const p of PLANTILLA_NOMBRES) {
      const m = renderizarCorreo(p, { nombre: "Ana", enlace: "https://x.test/a?token=1", tipo: "rescatista", motivo: "Falta información" });
      assert.ok(m.asunto.length > 5 && m.html.includes("<html") && m.texto.includes("Ana"), p);
    }
  });

  test("escapa HTML en las variables y exige las obligatorias", () => {
    const m = renderizarCorreo("verificacionRechazada", { nombre: "<script>x</script>", tipo: "refugio", motivo: "a & b" });
    assert.ok(!m.html.includes("<script>"));
    assert.ok(m.html.includes("a &amp; b"));
    assert.throws(() => renderizarCorreo("confirmarCorreo", {}), /enlace/);
  });

  test("construye enlaces hacia las rutas de la web", () => {
    assert.equal(construirEnlace("https://dev.adogtame.vieerr.xyz/", "confirmarCorreo", "a+b"), "https://dev.adogtame.vieerr.xyz/confirmar-correo?token=a%2Bb");
    assert.equal(construirEnlace("https://x.test", "restablecerContrasena", "t"), "https://x.test/restablecer-contrasena?token=t");
    assert.equal(construirEnlace("https://x.test", "definirContrasena", "t"), "https://x.test/definir-contrasena?token=t");
    assert.equal(construirEnlace("https://x.test", "confirmarCambioCorreo", "t"), "https://x.test/confirmar-cambio-correo?token=t");
    assert.throws(() => construirEnlace("https://x.test", "verificacionAprobada", "t"));
  });

  test("envía por SES; en dev registra el enlace y tolera el sandbox", async () => {
    const enviados: any[] = [];
    const logs: string[] = [];
    const logger = { debug() {}, warn() {}, error() {}, con() { return logger; }, info: (m: string, c: any) => void logs.push(JSON.stringify(c)) } as never;
    const ok = crearCorreoSes({ remitente: "no-reply@adogtame.vieerr.xyz", cliente: { send: async (c: any) => void enviados.push(c.input) } as never, registrarEnlaces: true, logger });
    await ok.enviar({ plantilla: "confirmarCorreo", para: "ana@example.com", datos: { nombre: "Ana", enlace: "https://x.test/c?token=T" } });
    assert.equal(enviados[0].FromEmailAddress, "no-reply@adogtame.vieerr.xyz");
    assert.deepEqual(enviados[0].Destination.ToAddresses, ["ana@example.com"]);
    assert.ok(logs[0].includes("token=T") && !logs[0].includes("ana@example.com"));

    const rechazo = { send: async () => { throw Object.assign(new Error("not verified"), { name: "MessageRejected" }); } } as never;
    await crearCorreoSes({ remitente: "x@y.z", cliente: rechazo, registrarEnlaces: true, logger }).enviar({ plantilla: "confirmarCorreo", para: "b@c.d", datos: { enlace: "https://x" } });
    await assert.rejects(crearCorreoSes({ remitente: "x@y.z", cliente: rechazo, logger }).enviar({ plantilla: "confirmarCorreo", para: "b@c.d", datos: { enlace: "https://x" } }));
  });
});

describe("almacenamiento", () => {
  test("detecta el tipo por los bytes, no por lo que diga el cliente", () => {
    assert.equal(detectarImagen(jpegConExif())?.ext, "jpg");
    assert.equal(detectarImagen(pngConTexto())?.ext, "png");
    assert.equal(detectarImagen(webpConExif())?.ext, "webp");
    assert.equal(detectarImagen(txt("GIF89a....")), null);
    assert.equal(detectarImagen(txt("<?php echo 1; ?>")), null);
  });

  test("rechaza archivos falsos, vacíos y de más de 2 MB", () => {
    assert.throws(() => validarImagen(txt("esto no es una imagen")), (e: any) => e.status === 400);
    assert.throws(() => validarImagen(u8()), (e: any) => e.status === 400);
    assert.throws(() => validarImagen(cat(u8(0xff, 0xd8, 0xff), new Uint8Array(MAX_BYTES_IMAGEN))), /2 MB/);
    // JPEG truncado
    assert.throws(() => validarImagen(u8(0xff, 0xd8, 0xff, 0xe1, 0xff, 0xff)), (e: any) => e.status === 400);
  });

  test("quita los metadatos de JPEG, PNG y WebP y conserva la imagen", () => {
    const j = validarImagen(jpegConExif());
    assert.deepEqual([...j.bytes], [...cat(u8(0xff, 0xd8), u8(0xff, 0xe0, 0x00, 0x04, 0x4a, 0x46), u8(0xff, 0xda, 0x00, 0x02, 0x01, 0x02, 0x03, 0xff, 0xd9))]);
    const p = validarImagen(pngConTexto());
    assert.ok(!Buffer.from(p.bytes).includes("tEXt") && Buffer.from(p.bytes).includes("IDAT") && Buffer.from(p.bytes).includes("IEND"));
    const w = validarImagen(webpConExif());
    const b = Buffer.from(w.bytes);
    assert.ok(!b.includes("EXIF") && b.includes("VP8 "));
    assert.equal(b.readUInt32LE(4), b.length - 8); // tamaño RIFF recalculado
    assert.equal(b[20] & 0x08, 0); // bandera EXIF apagada
  });

  test("sube a tmp/ con nombre generado y promueve a la clave final borrando la temporal", async () => {
    const comandos: any[] = [];
    const s3 = crearAlmacenamientoS3({ bucket: "b", dominio: "dev.adogtame.vieerr.xyz", cliente: { send: async (c: any) => void comandos.push({ n: c.constructor.name, i: c.input }) } as never });
    const { clave, mime } = await s3.subirTemporal(pngConTexto());
    assert.match(clave, /^tmp\/[0-9a-f-]{36}\.png$/);
    assert.equal(mime, "image/png");
    assert.equal(comandos[0].n, "PutObjectCommand");
    assert.ok(!Buffer.from(comandos[0].i.Body).includes("tEXt"));
    const final = await s3.promover(clave, "perros/abc");
    assert.match(final, /^perros\/abc\/[0-9a-f-]{36}\.png$/);
    assert.deepEqual(comandos.slice(1).map((c) => c.n), ["CopyObjectCommand", "DeleteObjectCommand"]);
    assert.equal(comandos[2].i.Key, clave);
    assert.equal(s3.urlPublica(final), `https://dev.adogtame.vieerr.xyz/fotos/${final}`);
    await assert.rejects(s3.promover("perros/ajeno.png", "x"), (e: any) => e.status === 400);
    await assert.rejects(s3.promover("tmp/../secreto.png", "x"));
    assert.equal(esClaveTemporal(clave), true);
  });
});
