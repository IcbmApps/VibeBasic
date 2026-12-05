import { expect, test } from 'vitest';
import { base64, crc32, encodePng, pngDataUrl } from '../../src/sprite/png';

/** The chunks of a PNG file, with their CRCs checked. */
function chunks(png: Uint8Array): { type: string; data: Uint8Array }[] {
  const v = new DataView(png.buffer, png.byteOffset, png.byteLength);
  const out: { type: string; data: Uint8Array }[] = [];
  let at = 8;
  while (at < png.length) {
    const len = v.getUint32(at);
    const type = String.fromCharCode(...png.subarray(at + 4, at + 8));
    expect(v.getUint32(at + 8 + len), `CRC of ${type}`).toBe(crc32(png, at + 4, at + 8 + len));
    out.push({ type, data: png.subarray(at + 8, at + 8 + len) });
    at += 12 + len;
  }
  return out;
}

/** The bytes of a zlib stream made of stored blocks, with its Adler-32 checked. */
function inflateStored(z: Uint8Array): Uint8Array {
  expect([z[0], z[1]]).toEqual([0x78, 0x01]);
  const parts: number[] = [];
  let at = 2, last = 0;
  while (!last) {
    last = z[at] & 1;
    expect(z[at] >> 1, 'stored block').toBe(0);
    const len = z[at + 1] | (z[at + 2] << 8), nlen = z[at + 3] | (z[at + 4] << 8);
    expect(len ^ 0xffff).toBe(nlen);
    parts.push(...z.subarray(at + 5, at + 5 + len));
    at += 5 + len;
  }
  let a = 1, b = 0;
  for (const x of parts) { a = (a + x) % 65521; b = (b + a) % 65521; }
  expect(new DataView(z.buffer, z.byteOffset + at, 4).getUint32(0)).toBe(((b << 16) | a) >>> 0);
  return new Uint8Array(parts);
}

test('crc32 matches the known value', () => {
  expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
});

test('a PNG has the signature, IHDR, the pixels in IDAT and IEND, with good CRCs', () => {
  const rgba = new Uint8Array([255, 0, 0, 255, 0, 0, 0, 0, 0, 255, 0, 128, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  const png = encodePng(rgba, 3, 2);
  expect(Array.from(png.subarray(0, 8))).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const c = chunks(png);
  expect(c.map(x => x.type)).toEqual(['IHDR', 'IDAT', 'IEND']);
  const ih = new DataView(c[0].data.buffer, c[0].data.byteOffset, 13);
  expect([ih.getUint32(0), ih.getUint32(4), c[0].data[8], c[0].data[9], c[0].data[12]]).toEqual([3, 2, 8, 6, 0]);
  const raw = inflateStored(c[1].data);
  expect(raw.length).toBe(2 * (3 * 4 + 1));
  expect(raw[0]).toBe(0);
  expect(Array.from(raw.subarray(1, 13))).toEqual(Array.from(rgba.subarray(0, 12)));
  expect(raw[13]).toBe(0);
  expect(Array.from(raw.subarray(14))).toEqual(Array.from(rgba.subarray(12)));
  expect(c[2].data.length).toBe(0);
});

test('an image bigger than one stored block is split into several', () => {
  const w = 200, h = 100;
  const rgba = new Uint8Array(w * h * 4).map((_, i) => i * 7);
  const raw = inflateStored(chunks(encodePng(rgba, w, h))[1].data);
  expect(raw.length).toBe(h * (w * 4 + 1));
  expect(Array.from(raw.subarray(1 + 99 * (w * 4 + 1), 9 + 99 * (w * 4 + 1)))).toEqual(Array.from(rgba.subarray(99 * w * 4, 99 * w * 4 + 8)));
});

test('base64 and data URLs', () => {
  expect(base64(new TextEncoder().encode('Man'))).toBe('TWFu');
  expect(base64(new TextEncoder().encode('Ma'))).toBe('TWE=');
  expect(base64(new TextEncoder().encode('M'))).toBe('TQ==');
  expect(pngDataUrl(new Uint8Array(4), 1, 1)).toMatch(/^data:image\/png;base64,iVBORw0KGgo/);
});
