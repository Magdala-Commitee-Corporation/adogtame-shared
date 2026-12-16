import { S3Client } from "@aws-sdk/client-s3";
/** Tamaño máximo por foto: 2 MB (adog_ARCH.md §4.4). */
export declare const MAX_BYTES_IMAGEN: number;
export type TipoImagen = {
    ext: "jpg" | "png" | "webp";
    mime: "image/jpeg" | "image/png" | "image/webp";
};
/** Detecta el tipo por los primeros bytes (nunca por la extensión ni el `Content-Type` del cliente). */
export declare const detectarImagen: (b: Uint8Array) => TipoImagen | null;
export interface ImagenValida extends TipoImagen {
    /** Bytes sin metadatos. */
    bytes: Uint8Array;
}
/**
 * Valida una imagen subida: tamaño (máx. 2 MB), tipo real por sus bytes (JPEG, PNG o WebP) y estructura;
 * devuelve los bytes sin metadatos. Lanza `ApiError` `VALIDACION` (400) si no cumple.
 */
export declare const validarImagen: (entrada: Uint8Array) => ImagenValida;
/** Contrato del adaptador de almacenamiento (`IAlmacenamientoImagenes`). */
export interface AlmacenamientoImagenes {
    /** Valida y guarda en `tmp/<uuid>.<ext>`. Devuelve la clave temporal. */
    subirTemporal(bytes: Uint8Array): Promise<{
        clave: string;
        mime: string;
    }>;
    /** Copia `tmp/...` a `<prefijo>/<uuid>.<ext>` y borra la temporal. Devuelve la clave final. */
    promover(claveTemporal: string, prefijo: string): Promise<string>;
    eliminar(clave: string): Promise<void>;
    /** URL pública (`https://<dominio>/fotos/<clave>`). */
    urlPublica(clave: string): string;
}
export declare const esClaveTemporal: (clave: string) => boolean;
export interface OpcionesAlmacenamientoS3 {
    /** Nombre del bucket (SSM `/adogtame/<stage>/photos-bucket-name`). */
    bucket: string;
    /** Dominio público, por ejemplo `dev.adogtame.vieerr.xyz`. */
    dominio: string;
    cliente?: Pick<S3Client, "send">;
}
export declare const crearAlmacenamientoS3: (opciones: OpcionesAlmacenamientoS3) => AlmacenamientoImagenes;
