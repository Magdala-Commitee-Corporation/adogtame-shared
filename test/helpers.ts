export const u8 = (...n: number[]) => Uint8Array.from(n);
export const txt = (s: string) => Uint8Array.from(Buffer.from(s, "latin1"));
export const cat = (...p: Uint8Array[]) => Uint8Array.from(Buffer.concat(p));
export const be32 = (n: number) => u8((n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255);
export const le32 = (n: number) => u8(n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255);

export const jpegConExif = () =>
  cat(
    u8(0xff, 0xd8),
    u8(0xff, 0xe0, 0x00, 0x04, 0x4a, 0x46), // APP0
    u8(0xff, 0xe1, 0x00, 0x08, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00), // APP1 EXIF
    u8(0xff, 0xfe, 0x00, 0x04, 0x68, 0x69), // comentario
    u8(0xff, 0xda, 0x00, 0x02, 0x01, 0x02, 0x03, 0xff, 0xd9), // SOS + datos
  );

const chunkPng = (tipo: string, datos: Uint8Array) => cat(be32(datos.length), txt(tipo), datos, u8(0, 0, 0, 0));
export const pngConTexto = () =>
  cat(
    u8(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a),
    chunkPng("IHDR", u8(0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0)),
    chunkPng("tEXt", txt("Author\0Ana")),
    chunkPng("IDAT", u8(1, 2, 3)),
    chunkPng("IEND", u8()),
  );

const chunkWebp = (tipo: string, datos: Uint8Array) => cat(txt(tipo), le32(datos.length), datos, datos.length % 2 ? u8(0) : u8());
export const webpConExif = () => {
  const cuerpo = cat(
    txt("WEBP"),
    chunkWebp("VP8X", u8(0x08, 0, 0, 0, 0, 0, 0, 0, 0, 0)),
    chunkWebp("EXIF", u8(1, 2, 3)),
    chunkWebp("VP8 ", u8(9, 9, 9, 9)),
  );
  return cat(txt("RIFF"), le32(cuerpo.length), cuerpo);
};
