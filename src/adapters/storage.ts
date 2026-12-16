import { CopyObjectCommand, DeleteObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { validacion } from "../errors.js";

/** Tamaño máximo por foto: 2 MB (adog_ARCH.md §4.4). */
export const MAX_BYTES_IMAGEN = 2 * 1024 * 1024;

export type TipoImagen = { ext: "jpg" | "png" | "webp"; mime: "image/jpeg" | "image/png" | "image/webp" };

const mensajeFormato = () => validacion("La imagen debe ser JPEG, PNG o WebP.");

/** Detecta el tipo por los primeros bytes (nunca por la extensión ni el `Content-Type` del cliente). */
export const detectarImagen = (b: Uint8Array): TipoImagen | null => {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { ext: "jpg", mime: "image/jpeg" };
  if (b.length >= 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((v, i) => b[i] === v)) return { ext: "png", mime: "image/png" };
  if (b.length >= 12 && ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 12) === "WEBP") return { ext: "webp", mime: "image/webp" };
  return null;
};

const ascii = (b: Uint8Array, desde: number, hasta: number) => String.fromCharCode(...b.subarray(desde, hasta));
const unir = (partes: Uint8Array[]) => {
  const out = new Uint8Array(partes.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of partes) {
    out.set(p, o);
    o += p.length;
  }
  return out;
};

// ---------- Eliminación de metadatos (RNF-22) ----------

/** JPEG: quita los segmentos APP1..APP15 (EXIF, XMP, ICC...) y los comentarios; conserva APP0 y la imagen. */
const limpiarJpeg = (b: Uint8Array): Uint8Array => {
  const partes: Uint8Array[] = [b.subarray(0, 2)];
  let i = 2;
  while (i < b.length) {
    if (b[i] !== 0xff) throw mensajeFormato();
    const marcador = b[i + 1];
    if (marcador === 0xff) {
      i++; // relleno
      continue;
    }
    if (marcador === 0xd9) {
      partes.push(b.subarray(i, i + 2));
      return unir(partes);
    }
    if (marcador === 0xda) {
      partes.push(b.subarray(i)); // datos de la imagen hasta el final
      return unir(partes);
    }
    if (marcador >= 0xd0 && marcador <= 0xd8) {
      partes.push(b.subarray(i, i + 2));
      i += 2;
      continue;
    }
    if (i + 4 > b.length) throw mensajeFormato();
    const largo = (b[i + 2] << 8) | b[i + 3];
    if (largo < 2 || i + 2 + largo > b.length) throw mensajeFormato();
    const quitar = (marcador >= 0xe1 && marcador <= 0xef) || marcador === 0xfe;
    if (!quitar) partes.push(b.subarray(i, i + 2 + largo));
    i += 2 + largo;
  }
  throw mensajeFormato();
};

const PNG_QUITAR = new Set(["tEXt", "zTXt", "iTXt", "eXIf", "tIME"]);

/** PNG: quita los bloques de texto, EXIF y fecha. */
const limpiarPng = (b: Uint8Array): Uint8Array => {
  const partes: Uint8Array[] = [b.subarray(0, 8)];
  let i = 8;
  let visto = false;
  const vista = new DataView(b.buffer, b.byteOffset, b.byteLength);
  while (i + 12 <= b.length) {
    const largo = vista.getUint32(i);
    const tipo = ascii(b, i + 4, i + 8);
    const fin = i + 12 + largo;
    if (fin > b.length) throw mensajeFormato();
    if (!PNG_QUITAR.has(tipo)) partes.push(b.subarray(i, fin));
    i = fin;
    if (tipo === "IEND") {
      visto = true;
      break;
    }
  }
  if (!visto) throw mensajeFormato();
  return unir(partes);
};

/** WebP: quita los bloques EXIF y XMP y sus banderas en VP8X; recalcula el tamaño RIFF. */
const limpiarWebp = (b: Uint8Array): Uint8Array => {
  const vista = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const partes: Uint8Array[] = [];
  let i = 12;
  while (i + 8 <= b.length) {
    const tipo = ascii(b, i, i + 4);
    const largo = vista.getUint32(i + 4, true);
    const fin = i + 8 + largo + (largo % 2);
    if (i + 8 + largo > b.length) throw mensajeFormato();
    if (tipo !== "EXIF" && tipo !== "XMP ") {
      const bloque = b.slice(i, Math.min(fin, b.length));
      if (tipo === "VP8X" && largo >= 1) bloque[8] &= ~(0x08 | 0x04);
      partes.push(bloque);
    }
    i = fin;
  }
  const cuerpo = unir(partes);
  const cabecera = new Uint8Array(12);
  cabecera.set(b.subarray(0, 12));
  new DataView(cabecera.buffer).setUint32(4, cuerpo.length + 4, true);
  return unir([cabecera, cuerpo]);
};

export interface ImagenValida extends TipoImagen {
  /** Bytes sin metadatos. */
  bytes: Uint8Array;
}

/**
 * Valida una imagen subida: tamaño (máx. 2 MB), tipo real por sus bytes (JPEG, PNG o WebP) y estructura;
 * devuelve los bytes sin metadatos. Lanza `ApiError` `VALIDACION` (400) si no cumple.
 */
export const validarImagen = (entrada: Uint8Array): ImagenValida => {
  if (entrada.length === 0) throw validacion("La imagen está vacía.");
  if (entrada.length > MAX_BYTES_IMAGEN) throw validacion("La imagen no puede superar 2 MB.");
  const tipo = detectarImagen(entrada);
  if (!tipo) throw mensajeFormato();
  const bytes = tipo.ext === "jpg" ? limpiarJpeg(entrada) : tipo.ext === "png" ? limpiarPng(entrada) : limpiarWebp(entrada);
  return { ...tipo, bytes };
};

// ---------- Adaptador ----------

/** Contrato del adaptador de almacenamiento (`IAlmacenamientoImagenes`). */
export interface AlmacenamientoImagenes {
  /** Valida y guarda en `tmp/<uuid>.<ext>`. Devuelve la clave temporal. */
  subirTemporal(bytes: Uint8Array): Promise<{ clave: string; mime: string }>;
  /** Copia `tmp/...` a `<prefijo>/<uuid>.<ext>` y borra la temporal. Devuelve la clave final. */
  promover(claveTemporal: string, prefijo: string): Promise<string>;
  eliminar(clave: string): Promise<void>;
  /** URL pública (`https://<dominio>/fotos/<clave>`). */
  urlPublica(clave: string): string;
}

const CLAVE_TMP = /^tmp\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/;
const PREFIJO = /^[a-z0-9][a-z0-9/_-]{0,80}$/;

export const esClaveTemporal = (clave: string) => CLAVE_TMP.test(clave);

export interface OpcionesAlmacenamientoS3 {
  /** Nombre del bucket (SSM `/adogtame/<stage>/photos-bucket-name`). */
  bucket: string;
  /** Dominio público, por ejemplo `dev.adogtame.vieerr.xyz`. */
  dominio: string;
  cliente?: Pick<S3Client, "send">;
}

export const crearAlmacenamientoS3 = (opciones: OpcionesAlmacenamientoS3): AlmacenamientoImagenes => {
  const s3 = opciones.cliente ?? new S3Client({});
  return {
    async subirTemporal(entrada) {
      const imagen = validarImagen(entrada);
      const clave = `tmp/${crypto.randomUUID()}.${imagen.ext}`;
      await s3.send(
        new PutObjectCommand({
          Bucket: opciones.bucket,
          Key: clave,
          Body: imagen.bytes,
          ContentType: imagen.mime,
          CacheControl: "public, max-age=31536000, immutable",
        }),
      );
      return { clave, mime: imagen.mime };
    },
    async promover(claveTemporal, prefijo) {
      if (!esClaveTemporal(claveTemporal)) throw validacion("La clave de la foto no es válida.");
      if (!PREFIJO.test(prefijo)) throw new Error("Prefijo de almacenamiento inválido");
      const ext = claveTemporal.split(".").pop()!;
      const final = `${prefijo}/${crypto.randomUUID()}.${ext}`;
      await s3.send(
        new CopyObjectCommand({ Bucket: opciones.bucket, CopySource: `${opciones.bucket}/${claveTemporal}`, Key: final }),
      );
      await s3.send(new DeleteObjectCommand({ Bucket: opciones.bucket, Key: claveTemporal }));
      return final;
    },
    async eliminar(clave) {
      await s3.send(new DeleteObjectCommand({ Bucket: opciones.bucket, Key: clave }));
    },
    urlPublica: (clave) => `https://${opciones.dominio}/fotos/${clave}`,
  };
};
