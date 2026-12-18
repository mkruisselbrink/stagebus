// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { describe, expect, it } from 'vitest';
import {
  decodePng,
  encodePngCrop,
  runSliceScreenshotCli,
  sliceScreenshotFile,
} from './slice-screenshot.js';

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
    c = CRC_TABLE[(c ^ buf[i]!) & 0xff]! ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type: string, data: Buffer): Buffer {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function paethPredictor(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  return pb <= pc ? b : c;
}

interface SyntheticPngOptions {
  readonly bitDepth?: number;
  readonly interlace?: number;
  readonly filterPerRow?: (y: number) => number;
}

function buildSyntheticPng(
  width: number,
  height: number,
  colorType: 0 | 2 | 6,
  pixels: Buffer,
  options?: SyntheticPngOptions,
): Buffer {
  const bitDepth = options?.bitDepth ?? 8;
  const interlace = options?.interlace ?? 0;
  const bpp = colorType === 6 ? 4 : colorType === 2 ? 3 : 1;
  const stride = width * bpp;

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = bitDepth;
  ihdr[9] = colorType;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = interlace;

  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const filter = options?.filterPerRow ? options.filterPerRow(y) : 0;
    const dstRow = y * (stride + 1);
    const srcRow = y * stride;
    raw[dstRow] = filter;
    for (let i = 0; i < stride; i += 1) {
      const cur = pixels[srcRow + i] ?? 0;
      const a = i >= bpp ? (pixels[srcRow + i - bpp] ?? 0) : 0;
      const b = y > 0 ? (pixels[srcRow - stride + i] ?? 0) : 0;
      const c = y > 0 && i >= bpp ? (pixels[srcRow - stride + i - bpp] ?? 0) : 0;
      let encoded = cur;
      if (filter === 1) encoded = (cur - a) & 0xff;
      else if (filter === 2) encoded = (cur - b) & 0xff;
      else if (filter === 3) encoded = (cur - ((a + b) >> 1)) & 0xff;
      else if (filter === 4) encoded = (cur - paethPredictor(a, b, c)) & 0xff;
      raw[dstRow + 1 + i] = encoded;
    }
  }

  return Buffer.concat([
    PNG_SIG,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', zlib.deflateSync(raw)),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function makePatternPixels(width: number, height: number, bpp: 3 | 4): Buffer {
  const buf = Buffer.alloc(width * height * bpp);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const off = (y * width + x) * bpp;
      buf[off] = (x * 17 + y * 5) & 0xff;
      buf[off + 1] = (y * 29 + x * 3) & 0xff;
      buf[off + 2] = (x + y * 11) & 0xff;
      if (bpp === 4) buf[off + 3] = 255 - ((x + y) & 0x3f);
    }
  }
  return buf;
}

function inspectPng(buf: Buffer): {
  readonly signatureValid: boolean;
  readonly width: number;
  readonly height: number;
  readonly chunkTypes: string[];
  readonly allCrcsValid: boolean;
} {
  const signatureValid = buf.length >= 8 && buf.subarray(0, 8).equals(PNG_SIG);
  const chunkTypes: string[] = [];
  let allCrcsValid = true;
  let width = 0;
  let height = 0;
  let offset = 8;

  while (offset + 12 <= buf.length) {
    const len = buf.readUInt32BE(offset);
    const type = buf.toString('ascii', offset + 4, offset + 8);
    const dataStart = offset + 8;
    const dataEnd = dataStart + len;
    const actualCrc = buf.readUInt32BE(dataEnd);
    const expectedCrc = crc32(buf.subarray(offset + 4, dataEnd));
    if (actualCrc !== expectedCrc) allCrcsValid = false;
    chunkTypes.push(type);
    if (type === 'IHDR') {
      width = buf.readUInt32BE(dataStart);
      height = buf.readUInt32BE(dataStart + 4);
    }
    offset = dataEnd + 4;
    if (type === 'IEND') break;
  }

  return { signatureValid, width, height, chunkTypes, allCrcsValid };
}

describe('slice-screenshot', () => {
  it('decodes synthetic 8-bit RGB and RGBA PNGs across all five scanline filters', () => {
    const w = 6;
    const h = 5;
    const rgbaPixels = makePatternPixels(w, h, 4);
    const rgbaPng = buildSyntheticPng(w, h, 6, rgbaPixels, {
      filterPerRow: (y) => y % 5, // exercises 0=None, 1=Sub, 2=Up, 3=Avg, 4=Paeth
    });

    const decodedRgba = decodePng(rgbaPng);
    expect(decodedRgba.width).toBe(w);
    expect(decodedRgba.height).toBe(h);
    expect(decodedRgba.colorType).toBe(6);
    expect(decodedRgba.bpp).toBe(4);
    expect(decodedRgba.pixels.equals(rgbaPixels)).toBe(true);

    const rgbPixels = makePatternPixels(4, 3, 3);
    const rgbPng = buildSyntheticPng(4, 3, 2, rgbPixels, { filterPerRow: () => 4 });
    const decodedRgb = decodePng(rgbPng);
    expect(decodedRgb.colorType).toBe(2);
    expect(decodedRgb.bpp).toBe(3);
    expect(decodedRgb.pixels.equals(rgbPixels)).toBe(true);
  });

  it('rejects invalid signatures, unsupported formats, and unknown scanline filters', () => {
    expect(() => decodePng(Buffer.from('not-a-png'))).toThrow(/not a valid PNG/);
    expect(() => decodePng(PNG_SIG.subarray(0, 4))).toThrow(/not a valid PNG/);

    const grayscalePng = buildSyntheticPng(2, 2, 0, Buffer.alloc(4, 128));
    expect(() => decodePng(grayscalePng)).toThrow(/Unsupported PNG format/);

    const sixteenBitPng = buildSyntheticPng(2, 2, 6, Buffer.alloc(16), { bitDepth: 16 });
    expect(() => decodePng(sixteenBitPng)).toThrow(/Unsupported PNG format/);

    const interlacedPng = buildSyntheticPng(2, 2, 6, Buffer.alloc(16), { interlace: 1 });
    expect(() => decodePng(interlacedPng)).toThrow(/Unsupported PNG format/);

    const badFilterPng = buildSyntheticPng(2, 2, 6, Buffer.alloc(16), { filterPerRow: () => 9 });
    expect(() => decodePng(badFilterPng)).toThrow(/Unknown PNG scanline filter 9/);
  });

  it('encodePngCrop writes valid PNG header, IHDR, CRC32s, and exact cropped pixels with clamping', () => {
    const w = 8;
    const h = 6;
    const pixels = makePatternPixels(w, h, 4);
    const decoded = decodePng(buildSyntheticPng(w, h, 6, pixels));

    const crop = encodePngCrop(decoded, 2, 1, 4, 3);
    expect(crop).toMatchObject({ cx: 2, cy: 1, cw: 4, ch: 3 });

    const meta = inspectPng(crop.png);
    expect(meta).toEqual({
      signatureValid: true,
      width: 4,
      height: 3,
      chunkTypes: ['IHDR', 'IDAT', 'IEND'],
      allCrcsValid: true,
    });

    const roundTrip = decodePng(crop.png);
    expect(roundTrip.width).toBe(4);
    expect(roundTrip.height).toBe(3);
    for (let row = 0; row < 3; row += 1) {
      for (let col = 0; col < 4; col += 1) {
        const srcOff = ((1 + row) * w + (2 + col)) * 4;
        const dstOff = (row * 4 + col) * 4;
        expect(roundTrip.pixels.subarray(dstOff, dstOff + 4)).toEqual(
          pixels.subarray(srcOff, srcOff + 4),
        );
      }
    }

    // Out-of-bounds and degenerate crop sizes clamp cleanly within image dimensions
    const clampedNeg = encodePngCrop(decoded, -5, -2, 100, 100);
    expect({ cx: clampedNeg.cx, cy: clampedNeg.cy, cw: clampedNeg.cw, ch: clampedNeg.ch }).toEqual({
      cx: 0,
      cy: 0,
      cw: w,
      ch: h,
    });

    const clampedFar = encodePngCrop(decoded, 99.8, 99.2, 0, -4);
    expect({ cx: clampedFar.cx, cy: clampedFar.cy, cw: clampedFar.cw, ch: clampedFar.ch }).toEqual({
      cx: w - 1,
      cy: h - 1,
      cw: 1,
      ch: 1,
    });
    expect(decodePng(clampedFar.png).pixels).toEqual(
      pixels.subarray(((h - 1) * w + (w - 1)) * 4, ((h - 1) * w + w) * 4),
    );
  });

  it('sliceScreenshotFile handles explicit crop, overlapping bands, and wide-Retina sidebar trimming', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sbus-slice-test-'));
    try {
      // 1. Overlapping horizontal bands on a 20x520 RGBA PNG
      const w = 20;
      const h = 520;
      const pixels = makePatternPixels(w, h, 4);
      const inputPath = path.join(tmpDir, 'desktop-shot.png');
      fs.writeFileSync(inputPath, buildSyntheticPng(w, h, 6, pixels));

      const outBandsDir = path.join(tmpDir, 'nested', 'bands');
      const bands = sliceScreenshotFile(inputPath, outBandsDir, {
        bandHeight: 220,
        overlap: 60,
      });

      // step = 220 - 60 = 160 -> bands at y=0 (h=220), y=160 (h=220), y=320 (h=200)
      expect(bands.map((b) => ({ cx: b.cx, cy: b.cy, cw: b.cw, ch: b.ch }))).toEqual([
        { cx: 0, cy: 0, cw: 20, ch: 220 },
        { cx: 0, cy: 160, cw: 20, ch: 220 },
        { cx: 0, cy: 320, cw: 20, ch: 200 },
      ]);
      expect(bands.map((b) => path.basename(b.path))).toEqual([
        'desktop-shot-band-1.png',
        'desktop-shot-band-2.png',
        'desktop-shot-band-3.png',
      ]);

      const b1 = decodePng(fs.readFileSync(bands[0]!.path));
      const b2 = decodePng(fs.readFileSync(bands[1]!.path));
      // Verify 60px overlap rows match identically
      expect(b1.pixels.subarray(160 * w * 4, 220 * w * 4)).toEqual(
        b2.pixels.subarray(0, 60 * w * 4),
      );

      // 2. Explicit crop output
      const outCropDir = path.join(tmpDir, 'crop');
      const cropped = sliceScreenshotFile(inputPath, outCropDir, { crop: [4, 10, 10, 30] });
      expect(cropped).toHaveLength(1);
      expect(path.basename(cropped[0]!.path)).toBe('desktop-shot-crop.png');
      expect(decodePng(fs.readFileSync(cropped[0]!.path))).toMatchObject({ width: 10, height: 30 });

      // 3. Default 440px sidebar trim when width >= 2000
      const wideW = 2040;
      const wideH = 10;
      const widePath = path.join(tmpDir, 'wide.png');
      fs.writeFileSync(
        widePath,
        buildSyntheticPng(wideW, wideH, 2, Buffer.alloc(wideW * wideH * 3, 42)),
      );
      const wideBands = sliceScreenshotFile(widePath, path.join(tmpDir, 'wide-out'));
      expect(wideBands).toHaveLength(1);
      expect(wideBands[0]).toMatchObject({ cx: 440, cy: 0, cw: 1600, ch: 10 });
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('runSliceScreenshotCli parses flags and validates CLI arguments', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sbus-slice-cli-'));
    try {
      const inputPath = path.join(tmpDir, 'cli.png');
      fs.writeFileSync(inputPath, buildSyntheticPng(16, 16, 6, makePatternPixels(16, 16, 4)));

      const outDir = path.join(tmpDir, 'cli-out');
      const cropOut = runSliceScreenshotCli([inputPath, outDir, '--crop', '2,3,8,6']);
      expect(cropOut).toHaveLength(1);
      expect(cropOut[0]).toMatchObject({ cx: 2, cy: 3, cw: 8, ch: 6 });

      const bandOut = runSliceScreenshotCli([
        inputPath,
        path.join(tmpDir, 'cli-bands'),
        '--trim-sidebar',
        '4',
        '--band-height',
        '200',
        '--overlap',
        '20',
      ]);
      expect(bandOut[0]).toMatchObject({ cx: 4, cy: 0, cw: 12, ch: 16 });

      expect(() => runSliceScreenshotCli([inputPath])).toThrow(/Usage: slice-screenshot/);
      expect(() => runSliceScreenshotCli([inputPath, outDir, '--crop', '1,2,3'])).toThrow(
        /Invalid --crop value/,
      );
      expect(() => runSliceScreenshotCli([inputPath, outDir, '--crop', '1,2,bad,4'])).toThrow(
        /Invalid --crop value/,
      );
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
