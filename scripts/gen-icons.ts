// Generates PWA icons (amber "E" brand mark on dark slate) as PNG files.
// Run: bun scripts/gen-icons.ts
import { deflateSync } from "node:zlib";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

/* ---------------------------- PNG encoder ---------------------------- */
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();
function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Uint8Array): Uint8Array {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const typeBuf = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])));
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}
function encodePNG(width: number, height: number, rgba: Uint8Array): Uint8Array {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  // raw scanlines: filter byte 0 + RGBA row
  const raw = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y++) {
    raw[y * (1 + width * 4)] = 0;
    rgba.subarray(y * width * 4, (y + 1) * width * 4).forEach(
      (v, i) => (raw[y * (1 + width * 4) + 1 + i] = v),
    );
  }
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([sig, chunk("IHDR", ihdr), chunk("IDAT", idat), chunk("IEND", Buffer.alloc(0))]);
}

/* ------------------------------ drawing ------------------------------ */
const DARK = [15, 23, 42, 255]; // #0f172a slate-900
const AMBER = [245, 158, 11, 255]; // #f59e0b
function drawIcon(size: number): Uint8Array {
  const px = new Uint8Array(size * size * 4);
  const cx = size / 2;
  const r = size * 0.37; // circle radius (72% diameter → inside maskable safe zone)
  // "E" rectangles (fractions of size)
  const rects = [
    [0.30, 0.34, 0.385, 0.66], // stem
    [0.30, 0.34, 0.62, 0.41], // top bar
    [0.30, 0.495, 0.58, 0.505], // mid bar
    [0.30, 0.59, 0.62, 0.66], // bottom bar
  ];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cx;
      const inCircle = dx * dx + dy * dy <= r * r;
      let inE = false;
      if (inCircle) {
        for (const [x0, y0, x1, y1] of rects) {
          if (x >= x0 * size && x < x1 * size && y >= y0 * size && y < y1 * size) {
            inE = true;
            break;
          }
        }
      }
      const c = inCircle ? (inE ? DARK : AMBER) : DARK;
      const i = (y * size + x) * 4;
      px[i] = c[0];
      px[i + 1] = c[1];
      px[i + 2] = c[2];
      px[i + 3] = c[3];
    }
  }
  return encodePNG(size, size, px);
}

const outDir = join(process.cwd(), "public", "icons");
await mkdir(outDir, { recursive: true });
await writeFile(join(outDir, "icon-192.png"), drawIcon(192));
await writeFile(join(outDir, "icon-512.png"), drawIcon(512));
console.log("icons written to", outDir);
