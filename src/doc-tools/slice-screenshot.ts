// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Zero-dependency 1:1 Retina PNG slicer and cropper for visual QA of dense CUJ
 * and documentation screenshots. Decodes standard 8-bit RGB/RGBA non-interlaced
 * PNGs using Node built-ins (`node:fs`, `node:zlib`) and emits overlapping horizontal
 * bands or explicit crops without downscaling.
 */

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

/** Decoded raw 8-bit RGB or RGBA pixel buffer extracted from a non-interlaced PNG. */
export interface DecodedPng {
  readonly width: number;
  readonly height: number;
  readonly colorType: number;
  readonly bpp: number;
  readonly pixels: Buffer;
}

/** Encoded PNG buffer and clamped pixel bounds returned by {@link encodePngCrop}. */
export interface PngCropResult {
  readonly png: Buffer;
  readonly cx: number;
  readonly cy: number;
  readonly cw: number;
  readonly ch: number;
}

/** Options controlling band slicing or explicit cropping in {@link sliceScreenshotFile}. */
export interface SliceScreenshotOptions {
  /** Left-edge pixels to trim (e.g. a fixed sidebar). Defaults to `440` when `width >= 2000`, else `0`. */
  readonly trimSidebar?: number;
  /** Height of each horizontal band in pixels. Defaults to `1150`. */
  readonly bandHeight?: number;
  /** Vertical overlap between adjacent bands in pixels. Defaults to `160`. */
  readonly overlap?: number;
  /** Optional explicit `[x, y, width, height]` pixel crop instead of horizontal banding. */
  readonly crop?: readonly [number, number, number, number];
}

/** Metadata describing a single sliced PNG file written by {@link sliceScreenshotFile}. */
export interface SlicedOutputFile {
  readonly path: string;
  readonly cx: number;
  readonly cy: number;
  readonly cw: number;
  readonly ch: number;
}

const PNG_SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  return pb <= pc ? b : c;
}

function makeChunk(type: string, data: Buffer): Buffer {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

/**
 * Decodes an 8-bit non-interlaced RGB or RGBA PNG buffer into raw scanline pixels.
 */
export function decodePng(fileBuf: Buffer): DecodedPng {
  if (fileBuf.length < 8 || !fileBuf.subarray(0, 8).equals(PNG_SIG)) {
    throw new Error('Input is not a valid PNG file.');
  }
  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlace = 0;
  const idatParts: Buffer[] = [];

  while (offset + 8 <= fileBuf.length) {
    const len = fileBuf.readUInt32BE(offset);
    const type = fileBuf.toString('ascii', offset + 4, offset + 8);
    const dataStart = offset + 8;
    const dataEnd = dataStart + len;
    if (type === 'IHDR') {
      width = fileBuf.readUInt32BE(dataStart);
      height = fileBuf.readUInt32BE(dataStart + 4);
      bitDepth = fileBuf[dataStart + 8];
      colorType = fileBuf[dataStart + 9];
      interlace = fileBuf[dataStart + 12];
    } else if (type === 'IDAT') {
      idatParts.push(fileBuf.subarray(dataStart, dataEnd));
    } else if (type === 'IEND') {
      break;
    }
    offset = dataEnd + 4;
  }

  if (bitDepth !== 8 || (colorType !== 2 && colorType !== 6) || interlace !== 0) {
    throw new Error(
      `Unsupported PNG format (bitDepth=${bitDepth}, colorType=${colorType}, interlace=${interlace}).`,
    );
  }

  const bpp = colorType === 6 ? 4 : 3;
  const stride = width * bpp;
  const inflated = zlib.inflateSync(Buffer.concat(idatParts));
  const pixels = Buffer.alloc(height * stride);

  for (let y = 0; y < height; y += 1) {
    const srcRow = y * (stride + 1);
    const filter = inflated[srcRow];
    const dstRow = y * stride;
    for (let i = 0; i < stride; i += 1) {
      const filt = inflated[srcRow + 1 + i];
      const a = i >= bpp ? pixels[dstRow + i - bpp] : 0;
      const b = y > 0 ? pixels[dstRow - stride + i] : 0;
      const c = y > 0 && i >= bpp ? pixels[dstRow - stride + i - bpp] : 0;
      let val = filt;
      if (filter === 1) val = (filt + a) & 0xff;
      else if (filter === 2) val = (filt + b) & 0xff;
      else if (filter === 3) val = (filt + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) val = (filt + paeth(a, b, c)) & 0xff;
      else if (filter !== 0) throw new Error(`Unknown PNG scanline filter ${filter}.`);
      pixels[dstRow + i] = val;
    }
  }

  return { width, height, colorType, bpp, pixels };
}

/**
 * Crops a rectangular region `(x, y, w, h)` from a {@link DecodedPng} and re-encodes it
 * as a valid 1:1 PNG buffer.
 */
export function encodePngCrop(
  img: DecodedPng,
  x: number,
  y: number,
  w: number,
  h: number,
): PngCropResult {
  const cx = Math.max(0, Math.min(img.width - 1, Math.trunc(x)));
  const cy = Math.max(0, Math.min(img.height - 1, Math.trunc(y)));
  const cw = Math.max(1, Math.min(img.width - cx, Math.trunc(w)));
  const ch = Math.max(1, Math.min(img.height - cy, Math.trunc(h)));

  const rowBytes = cw * img.bpp;
  const raw = Buffer.alloc((rowBytes + 1) * ch);
  const srcStride = img.width * img.bpp;

  for (let row = 0; row < ch; row += 1) {
    const dstOff = row * (rowBytes + 1);
    raw[dstOff] = 0;
    const srcOff = (cy + row) * srcStride + cx * img.bpp;
    img.pixels.copy(raw, dstOff + 1, srcOff, srcOff + rowBytes);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(cw, 0);
  ihdr.writeUInt32BE(ch, 4);
  ihdr[8] = 8;
  ihdr[9] = img.colorType;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw, { level: 6 });
  const png = Buffer.concat([
    PNG_SIG,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', idat),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
  return { png, cx, cy, cw, ch };
}

/**
 * Slices a Retina PNG file into overlapping 1:1 horizontal bands (or an explicit crop)
 * under `outDir` and returns the list of emitted output files and pixel bounds.
 */
export function sliceScreenshotFile(
  inputPath: string,
  outDir: string,
  options?: SliceScreenshotOptions,
): SlicedOutputFile[] {
  const img = decodePng(fs.readFileSync(inputPath));
  fs.mkdirSync(outDir, { recursive: true });
  const stem = path.basename(inputPath, path.extname(inputPath));

  if (options?.crop) {
    const [x, y, w, h] = options.crop;
    const res = encodePngCrop(img, x, y, w, h);
    const outPath = path.join(outDir, `${stem}-crop.png`);
    fs.writeFileSync(outPath, res.png);
    return [{ path: outPath, cx: res.cx, cy: res.cy, cw: res.cw, ch: res.ch }];
  }

  const trimX = options?.trimSidebar != null ? options.trimSidebar : img.width >= 2000 ? 440 : 0;
  const cropW = Math.max(1, img.width - trimX);
  const bandH = Math.max(200, options?.bandHeight ?? 1150);
  const overlap = Math.max(0, options?.overlap ?? 160);
  const step = Math.max(100, bandH - overlap);

  const outputs: SlicedOutputFile[] = [];
  let idx = 1;
  for (let y = 0; y < img.height; y += step) {
    const h = Math.min(bandH, img.height - y);
    const res = encodePngCrop(img, trimX, y, cropW, h);
    const outPath = path.join(outDir, `${stem}-band-${idx}.png`);
    fs.writeFileSync(outPath, res.png);
    outputs.push({ path: outPath, cx: res.cx, cy: res.cy, cw: res.cw, ch: res.ch });
    idx += 1;
    if (y + h >= img.height) break;
  }

  return outputs;
}

/**
 * Parses CLI arguments (`<input.png> <out-dir> [--trim-sidebar px] [--band-height px] [--overlap px] [--crop x,y,w,h]`)
 * and runs {@link sliceScreenshotFile}.
 */
export function runSliceScreenshotCli(
  argv: readonly string[] = process.argv.slice(2),
): SlicedOutputFile[] {
  const positional: string[] = [];
  let trimSidebar: number | undefined;
  let bandHeight: number | undefined;
  let overlap: number | undefined;
  let crop: readonly [number, number, number, number] | undefined;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--trim-sidebar') trimSidebar = Number(argv[++i]);
    else if (arg === '--band-height') bandHeight = Number(argv[++i]);
    else if (arg === '--overlap') overlap = Number(argv[++i]);
    else if (arg === '--crop') {
      const parts = String(argv[++i] ?? '')
        .split(',')
        .map(Number);
      if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) {
        throw new Error('Invalid --crop value; expected x,y,w,h finite numbers.');
      }
      crop = [parts[0], parts[1], parts[2], parts[3]];
    } else {
      positional.push(arg);
    }
  }

  if (positional.length < 2) {
    throw new Error(
      'Usage: slice-screenshot <input.png> <out-dir> [--trim-sidebar px] [--band-height px] [--overlap px] [--crop x,y,w,h]',
    );
  }

  return sliceScreenshotFile(positional[0], positional[1], {
    trimSidebar,
    bandHeight,
    overlap,
    crop,
  });
}
