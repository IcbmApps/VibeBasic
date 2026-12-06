// The sprite designer's pixel editor works on this model of a `pixels:` look: the grid as characters (frames of rows), the palette
// as written, and the tweaks. It reads a look, changes cells (pencil, mirror, fill), resizes, adds and removes frames, turns a
// generated sheet into a grid ("Convert to pixels"), and writes the look again. Pure: no DOM.

import { colorText, mirrorFrame, parseSprite, splitPixels, type Flip } from './recipe';
import { BUILTIN_PALETTE, MAX_FRAMES, MAX_PIXELS } from './pixels';
import type { SpriteSheet } from './generate';
import { parseColor, type Rgb } from './colors';

export interface PixelModel {
  /** Frames of rows, one character a pixel, '.' empty. Every row and frame has the same size. */
  frames: string[][];
  /** Palette letters and their colours as written ("r" -> "red"), in order. */
  palette: [string, string][];
  size: number;
  /** The outline colour as written, or null for none. */
  outline: string | null;
  flip: Flip;
  speed: number | null;
  /** Light-to-dark shading, 0 for none. */
  shade: number;
  clean: boolean;
}

export const EMPTY = '.';

/** The characters a new palette entry may get, best first (letters that are not built-in colours first). */
const FREE_CHARS = 'adefhjlmqtuvxzADEFHJLMQTUVXZ0123456789rgbyopcnswkiRGBYOPCNSWKI#*+-@$%&!?<>^~';

export const width = (m: PixelModel): number => m.frames[0]?.[0]?.length ?? 0;
export const height = (m: PixelModel): number => m.frames[0]?.length ?? 0;

/** A blank grid. */
export function blankModel(w = 8, h = 8): PixelModel {
  return { frames: [Array.from({ length: h }, () => EMPTY.repeat(w))], palette: [], size: 4, outline: null, flip: '', speed: null, shade: 0, clean: false };
}

/** The model of a `pixels:` look, or null when it is not a valid one. */
export function readPixels(text: string): PixelModel | null {
  const r = parseSprite(text);
  if (!r.spec || r.spec.kind !== 'pixels') return null;
  const { grid, items } = splitPixels(text.trim().replace(/^pixels\s*:/i, ''));
  // rows and frames of different sizes are padded with empty pixels, as the parser draws them; a mirrored grid is written out in full
  const mirror = mirrorOf(items);
  const w = mirror.includes('x') ? r.spec.w / 2 : r.spec.w, h = mirror.includes('y') ? r.spec.h / 2 : r.spec.h;
  const pad = (row: string) => mirror.includes('x') ? row.padStart(w, EMPTY) : row.padEnd(w, EMPTY);
  const frames = grid.trim().split('||').slice(0, MAX_FRAMES)
    .map(f => { const rows = f.split('|').map(row => row.trim()); return Array.from({ length: h }, (_, y) => [...pad(rows[y] ?? '')]); })
    .map(f => mirrorFrame(f, mirror).map(row => row.join('')));
  const palette: [string, string][] = [];
  let outline: string | null = null;
  for (const raw of items.split(/[,;:]/)) {
    const eq = raw.indexOf('=');
    if (eq < 0) continue;
    const key = raw.slice(0, eq).trim(), value = raw.slice(eq + 1).trim();
    if (key.length === 1) palette.push([key, value]);
    else if (/^(outline|border|edge|stroke|outlinecolor)$/i.test(key.replace(/[\s_-]/g, ''))) outline = r.spec.outline ? (parseColor(value) ? value : 'black') : null;   // outline=true: black
  }
  return { frames, palette, size: r.spec.size, outline, flip: r.spec.flip, speed: r.spec.speed, shade: r.spec.shade, clean: r.spec.clean };
}

/** The mirror setting of a pixels look's settings text ('' when none). */
function mirrorOf(items: string): Flip {
  const m = /(?:^|[,;:])\s*(?:mirror|mirrored|symmetric|symmetry)\s*=\s*([^,;:]*)/i.exec(items);
  if (!m) return '';
  const r = parseSprite(`pixels:r:mirror=${m[1].trim()}`).spec;
  return r?.kind === 'pixels' ? (r.w === 2 ? (r.h === 2 ? 'xy' : 'x') : r.h === 2 ? 'y' : '') : '';
}

/** The look text of a model. */
export function writePixels(m: PixelModel): string {
  const items = [...m.palette.map(([k, v]) => `${k}=${v}`)];
  if (m.size !== 3) items.push(`size=${m.size}`);
  if (m.outline) items.push(`outline=${m.outline}`);
  if (m.flip) items.push(`flip=${m.flip}`);
  if (m.speed !== null) items.push(`speed=${m.speed}`);
  if (m.shade > 0) items.push(`shade=${Number(m.shade.toFixed(2))}`);
  if (m.clean) items.push('clean=true');
  return `pixels:${m.frames.map(f => f.join('|')).join('||')}${items.length ? ':' + items.join(',') : ''}`;
}

/** The colour text of a character: its palette entry, else its built-in colour, else null (empty or unknown). */
export function colorOf(m: PixelModel, ch: string): string | null {
  if (ch === EMPTY || ch === ' ') return null;
  return m.palette.find(([k]) => k === ch)?.[1] ?? BUILTIN_PALETTE[ch] ?? null;
}

const setChar = (row: string, x: number, ch: string): string => row.slice(0, x) + ch + row.slice(x + 1);

/** The model with one cell set (and its mirror image across the middle when `mirror`). */
export function setCell(m: PixelModel, frame: number, x: number, y: number, ch: string, mirror = false): PixelModel {
  const w = width(m);
  if (x < 0 || y < 0 || x >= w || y >= height(m)) return m;
  const frames = m.frames.map((f, i) => i !== frame ? f : f.map((row, ry) => {
    if (ry !== y) return row;
    let r = setChar(row, x, ch);
    if (mirror) r = setChar(r, w - 1 - x, ch);
    return r;
  }));
  return { ...m, frames };
}

/** The model with the area of same characters around (x, y) filled with `ch` (4 neighbours). */
export function fillCells(m: PixelModel, frame: number, x: number, y: number, ch: string): PixelModel {
  const rows = m.frames[frame]?.map(r => [...r]);
  if (!rows || y < 0 || y >= rows.length || x < 0 || x >= rows[0].length) return m;
  const from = rows[y][x];
  if (from === ch) return m;
  const stack: [number, number][] = [[x, y]];
  while (stack.length) {
    const [cx, cy] = stack.pop()!;
    if (cy < 0 || cy >= rows.length || cx < 0 || cx >= rows[0].length || rows[cy][cx] !== from) continue;
    rows[cy][cx] = ch;
    stack.push([cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]);
  }
  return { ...m, frames: m.frames.map((f, i) => i === frame ? rows.map(r => r.join('')) : f) };
}

/** The model cropped or padded (with empty cells, at the right and bottom) to w x h, within the limits. */
export function resize(m: PixelModel, w: number, h: number): PixelModel {
  const W = Math.max(1, Math.min(MAX_PIXELS, Math.round(w))), H = Math.max(1, Math.min(MAX_PIXELS, Math.round(h)));
  const frames = m.frames.map(f => Array.from({ length: H }, (_, y) => (f[y] ?? '').slice(0, W).padEnd(W, EMPTY)));
  return { ...m, frames };
}

/** The model with a copy of frame `after` added after it (at most MAX_FRAMES). */
export function addFrame(m: PixelModel, after: number): PixelModel {
  if (m.frames.length >= MAX_FRAMES) return m;
  const frames = [...m.frames];
  frames.splice(after + 1, 0, [...(m.frames[after] ?? m.frames[0])]);
  return { ...m, frames };
}

export function removeFrame(m: PixelModel, frame: number): PixelModel {
  if (m.frames.length <= 1) return m;
  return { ...m, frames: m.frames.filter((_, i) => i !== frame) };
}

/** The model with a palette entry for `color` (an existing one with the same colour is reused); returns the model and its character. */
export function addColor(m: PixelModel, color: string): [PixelModel, string] {
  const have = m.palette.find(([, v]) => v.toLowerCase() === color.toLowerCase());
  if (have) return [m, have[0]];
  const used = new Set([...m.palette.map(([k]) => k), ...m.frames.flat().join('')]);
  const ch = [...FREE_CHARS].find(c => !used.has(c));
  if (!ch) return [m, m.palette[0]?.[0] ?? 'r'];
  return [{ ...m, palette: [...m.palette, [ch, color]] }, ch];
}

/** A generated sheet as a pixel grid: each colour gets a palette letter (close colours are merged when there are too many). */
export function modelFromSheet(sheet: SpriteSheet): PixelModel {
  const W = sheet.w * sheet.frames, n = Math.min(sheet.frames, MAX_FRAMES);
  const read = (f: number, x: number, y: number): Rgb | null => {
    const i = (y * W + f * sheet.w + x) * 4;
    return sheet.rgba[i + 3] ? [sheet.rgba[i], sheet.rgba[i + 1], sheet.rgba[i + 2]] : null;
  };
  let step = 1;
  const key = (c: Rgb) => c.map(v => Math.min(255, Math.round(v / step) * step)).join(',');
  for (; ;) {
    const seen = new Set<string>();
    for (let f = 0; f < n; f++) for (let y = 0; y < sheet.h; y++) for (let x = 0; x < sheet.w; x++) { const c = read(f, x, y); if (c) seen.add(key(c)); }
    if (seen.size <= FREE_CHARS.length || step >= 128) break;
    step *= 2;
  }
  let m: PixelModel = { frames: [], palette: [], size: sheet.size, outline: null, flip: '', speed: null, shade: 0, clean: false };
  const chars = new Map<string, string>();
  for (let f = 0; f < n; f++) {
    const rows: string[] = [];
    for (let y = 0; y < sheet.h; y++) {
      let row = '';
      for (let x = 0; x < sheet.w; x++) {
        const c = read(f, x, y);
        if (!c) { row += EMPTY; continue; }
        const k = key(c);
        let ch = chars.get(k);
        if (!ch) {
          const [r, g, b] = k.split(',').map(Number);
          [m, ch] = addColor(m, colorText([r, g, b]));
          chars.set(k, ch);
        }
        row += ch;
      }
      rows.push(row);
    }
    m = { ...m, frames: [...m.frames, rows] };
  }
  return m;
}
