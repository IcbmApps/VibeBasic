// Sprite recipes to pixels: a sprite sheet with every frame side by side, at one image pixel per sprite pixel (GameView draws it
// `size` times larger with smoothing off). Deterministic: the same recipe always gives the same pixels.
//
// A preset frame is made in steps: its template rows are filled (random cells by the seed, by position, so every frame makes the
// same choices) and mirrored, placed in a padded grid, changed by the frame's ops, cleaned of lone random pixels, outlined, and
// coloured with a light top and a dark bottom per material.

import { mix, parseColor, WHITE, BLACK, type Rgb } from './colors';
import { PRESETS, type FrameDef, type FrameOp, type SpriteAnim, type SpritePreset } from './presets';
import { spriteSpec, type Flip, type PixelsSpec, type PresetSpec, type SpriteSpec } from './recipe';
import type { PixelFrame } from './pixels';
import { pngDataUrl } from './png';

export interface SpriteSheet {
  /** The size of one frame in image pixels. */
  w: number;
  h: number;
  frames: number;
  /** RGBA of the sheet: the frames left to right, (w * frames) x h. */
  rgba: Uint8Array;
  /** How big each pixel is drawn. */
  size: number;
  anims: Record<string, SpriteAnim>;
  /** The animation that runs by itself, or null. */
  idle: string | null;
}

/** The fixed materials of the templates. */
const FIXED: Readonly<Record<string, string>> = {
  e: '#ffffff', o: '#1d1b2e', k: '#2b2b36', w: '#ffffff', y: '#ffd23f', s: '#f2c18d', h: '#7a4a24', g: '#a7b1bd', r: '#e43b44',
  f: '#ffa21f', c: '#6fd3ff',
};
const FIXED_RGB = new Map(Object.entries(FIXED).map(([k, v]) => [k, parseColor(v)!]));
/** Materials drawn flat (no light top or dark bottom). */
const FLAT = new Set(['e', 'o', 'k', 'w', 'f', '@']);
const OUTLINE = '@';
const RANDOM = 0x100;

/** A deterministic number in [0, 1) for a cell. */
export function cellRandom(seed: number, x: number, y: number, salt = 0): number {
  let h = (seed | 0) ^ Math.imul(x + 1, 0x27d4eb2d) ^ Math.imul(y + 1, 0x165667b1) ^ Math.imul(salt + 1, 0x9e3779b9);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** A grid of materials: the character code, with RANDOM set for cells that came from a random template cell. 0 is empty. */
class Grid {
  readonly cells: Uint16Array;
  constructor(readonly w: number, readonly h: number) { this.cells = new Uint16Array(w * h); }
  get(x: number, y: number): number { return x < 0 || y < 0 || x >= this.w || y >= this.h ? 0 : this.cells[y * this.w + x]; }
  set(x: number, y: number, v: number): void { if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.cells[y * this.w + x] = v; }
  mat(x: number, y: number): string { const v = this.get(x, y); return v ? String.fromCharCode(v & 0xff) : ''; }
  clone(): Grid { const g = new Grid(this.w, this.h); g.cells.set(this.cells); return g; }
}

const code = (m: string, random = false): number => m === '.' ? 0 : m.charCodeAt(0) | (random ? RANDOM : 0);

/** One template cell resolved: its material ('.' for empty) and whether it was random. */
function resolveCell(ch: string, r: number, detail: number): [string, boolean] {
  if (ch === '#' || ch === '.' || ch === 'a' || FIXED[ch]) return [ch, false];
  if (ch === '?') return [r < detail ? '#' : '.', true];
  if (ch === '+') return [r < (1 + detail) / 2 ? '#' : '.', true];
  if (ch === '-') return [r < detail / 2 ? '#' : '.', true];
  if (ch === 'x') return [r < detail ? 'a' : '#', false];
  const lower = ch.toLowerCase();
  if (ch !== lower && (lower === 'a' || FIXED[lower])) return [r < detail ? lower : '.', true];
  return ['.', false];
}

/** The template rows of a frame, mirrored and resolved, into a grid of the template's size. */
function templateGrid(p: SpritePreset, rows: string[], seed: number, detail: number): Grid {
  const mirrored = (p.mirror ?? 'x') === 'x';
  const half = rows[0]?.length ?? 0;
  const w = mirrored ? (p.odd ? half * 2 - 1 : half * 2) : half;
  const g = new Grid(w, rows.length);
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const [m, random] = resolveCell(row[x], cellRandom(seed, x, y), detail);
      const v = code(m, random);
      g.set(x, y, v);
      if (mirrored) g.set(w - 1 - x, y, v);
    }
  });
  return g;
}

/** Where the template sits in the padded frame. */
interface Box { x0: number; y0: number; w: number; h: number }

function applyOp(g: Grid, op: FrameOp, box: Box): Grid {
  const out = g.clone();
  if ('sink' in op) {
    const bandTop = box.y0 + box.h - op.sink;
    for (let y = bandTop; y >= 1; y--) for (let x = 0; x < g.w; x++) out.set(x, y, g.get(x, y - 1));
    for (let x = 0; x < g.w; x++) out.set(x, 0, 0);
  } else if ('lift' in op) {
    const bandTop = box.y0 + box.h - op.n, bottom = box.y0 + box.h - 1;
    const mid = box.x0 + Math.floor(box.w / 2);
    const [from, to] = op.lift === 'l' ? [0, mid] : [box.x0 + Math.ceil(box.w / 2), g.w];
    for (let x = from; x < to; x++) {
      for (let y = bandTop; y < bottom; y++) out.set(x, y, g.get(x, y + 1));
      out.set(x, bottom, 0);
    }
  } else if ('dy' in op) {
    for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) out.set(x, y, g.get(x, y - op.dy));
  } else if ('scaleX' in op) {
    const cx = box.x0 + box.w / 2;
    for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
      const sx = Math.floor(cx + (x + 0.5 - cx) / op.scaleX);
      out.set(x, y, sx >= 0 && sx < g.w ? g.get(sx, y) : 0);
    }
  } else if ('recolor' in op) {
    const [a, b] = op.recolor;
    for (let i = 0; i < out.cells.length; i++) if (out.cells[i] && String.fromCharCode(out.cells[i] & 0xff) === a) out.cells[i] = code(b) | (out.cells[i] & RANDOM);
  } else {
    for (const [x, y, m] of op.cells) out.set(box.x0 + x, box.y0 + y, code(m));
  }
  return out;
}

const NEIGHBOURS: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** Removes random pixels that touch nothing (a lone speck looks like dirt). */
function dropLoneRandom(g: Grid): void {
  const lone: number[] = [];
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
    const v = g.get(x, y);
    if (v & RANDOM && NEIGHBOURS.every(([dx, dy]) => !g.get(x + dx, y + dy))) lone.push(y * g.w + x);
  }
  for (const i of lone) g.cells[i] = 0;
}

function addOutline(g: Grid): void {
  const edge: number[] = [];
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
    if (!g.get(x, y) && NEIGHBOURS.some(([dx, dy]) => g.get(x + dx, y + dy))) edge.push(y * g.w + x);
  }
  for (const i of edge) g.cells[i] = code(OUTLINE);
}

/** The material frames of a preset, before colouring. */
function presetGrids(preset: SpritePreset, spec: PresetSpec): { grids: Grid[]; box: Box } {
  const rand0 = (x: number, y: number, salt: number) => cellRandom(spec.seed, x, y, salt);
  const p: SpritePreset = preset.build ? { ...preset, ...preset.build(spec.parts, rand0, spec.detail) } : preset;
  const outline = spec.outline !== null;
  const [px, py] = p.pad ?? [0, 0];
  const ox = px + (outline ? 1 : 0), oy = py + (outline ? 1 : 0);
  const rand = (x: number, y: number, salt: number) => cellRandom(spec.seed, x, y, salt);
  let templates: Grid[];
  if (p.make) {
    templates = p.make(rand, spec.detail).map(rows => {
      const g = new Grid(rows[0].length, rows.length);
      rows.forEach((row, y) => { for (let x = 0; x < row.length; x++) g.set(x, y, code(row[x])); });
      return g;
    });
  } else {
    const frameRows = (f: FrameDef | null): string[] => {
      const rows = [...(f?.template ?? p.template)];
      for (const [i, r] of Object.entries(f?.rows ?? {})) rows[Number(i)] = r;
      return rows;
    };
    templates = [null, ...(p.frames ?? [])].map(f => templateGrid(p, frameRows(f), spec.seed, spec.detail));
  }
  const box: Box = { x0: ox, y0: oy, w: templates[0].w, h: templates[0].h };
  const grids = templates.map((t, i) => {
    let g = new Grid(t.w + ox * 2, t.h + oy * 2);
    for (let y = 0; y < t.h; y++) for (let x = 0; x < t.w; x++) g.set(x + ox, y + oy, t.get(x, y));
    for (const [x, y, m] of p.extra ?? []) g.set(x + ox, y + oy, code(m));
    const def = p.make ? undefined : i === 0 ? undefined : p.frames?.[i - 1];
    for (const op of def?.ops ?? []) g = applyOp(g, op, box);
    dropLoneRandom(g);
    if (outline) addOutline(g);
    return g;
  });
  return { grids, box };
}

const light = (c: Rgb, shade: number): Rgb => mix(c, WHITE, 0.32 * shade);
const dark = (c: Rgb, shade: number): Rgb => mix(c, BLACK, 0.32 * shade);

function colourPreset(g: Grid, p: SpritePreset, spec: PresetSpec): (Rgb | null)[][] {
  const wrap = p.tile === true;
  const matAt = (x: number, y: number): string => wrap ? g.mat((x + g.w) % g.w, (y + g.h) % g.h) : g.mat(x, y);
  const rows: (Rgb | null)[][] = [];
  for (let y = 0; y < g.h; y++) {
    const row: (Rgb | null)[] = [];
    for (let x = 0; x < g.w; x++) {
      const m = g.mat(x, y);
      if (!m) { row.push(null); continue; }
      if (m === OUTLINE) { row.push(spec.outline); continue; }
      let c = m === '#' ? spec.color : m === 'a' ? spec.color2 : FIXED_RGB.get(m) ?? spec.color;
      if (!FLAT.has(m)) {
        if (matAt(x, y - 1) !== m) c = light(c, spec.shade);
        else if (matAt(x, y + 1) !== m) c = dark(c, spec.shade);
      }
      if (p.noise && (m === '#' || m === 'a')) {
        const k = 1 + (cellRandom(spec.seed, x, y, 99) - 0.5) * 2 * p.noise;
        c = c.map(v => Math.max(0, Math.min(255, Math.round(v * k)))) as Rgb;
      }
      row.push(c);
    }
    rows.push(row);
  }
  return rows;
}

function flipFrame(f: (Rgb | null)[][], flip: Flip): (Rgb | null)[][] {
  let rows = f;
  if (flip.includes('x')) rows = rows.map(r => [...r].reverse());
  if (flip.includes('y')) rows = [...rows].reverse();
  return rows;
}

/** A pixels frame with a one-pixel outline around it. */
function outlinePixels(f: PixelFrame, colour: Rgb): PixelFrame {
  const h = f.length + 2, w = (f[0]?.length ?? 0) + 2;
  const at = (x: number, y: number) => f[y - 1]?.[x - 1] ?? null;
  const out: PixelFrame = [];
  for (let y = 0; y < h; y++) {
    const row: (Rgb | null)[] = [];
    for (let x = 0; x < w; x++) row.push(at(x, y) ?? (NEIGHBOURS.some(([dx, dy]) => at(x + dx, y + dy)) ? colour : null));
    out.push(row);
  }
  return out;
}

function sheetOf(frames: (Rgb | null)[][][], size: number, anims: Record<string, SpriteAnim>, idle: string | null): SpriteSheet {
  const h = frames[0].length, w = frames[0][0]?.length ?? 0, n = frames.length;
  const rgba = new Uint8Array(w * n * h * 4);
  frames.forEach((f, i) => f.forEach((row, y) => row.forEach((c, x) => {
    if (!c) return;
    const at = (y * w * n + i * w + x) * 4;
    rgba[at] = c[0]; rgba[at + 1] = c[1]; rgba[at + 2] = c[2]; rgba[at + 3] = 255;
  })));
  return { w, h, frames: n, rgba, size, anims, idle };
}

function withSpeed(anims: Record<string, SpriteAnim>, idle: string | null, speed: number | null): [Record<string, SpriteAnim>, string | null] {
  const copy = Object.fromEntries(Object.entries(anims).map(([k, a]) => [k, { ...a, frames: [...a.frames] }]));
  if (speed === null || idle === null) return [copy, idle];
  if (speed === 0) return [copy, null];
  copy[idle].fps = speed;
  return [copy, idle];
}

function presetSheet(spec: PresetSpec): SpriteSheet {
  const p = PRESETS[spec.preset];
  const { grids } = presetGrids(p, spec);
  const frames = grids.map(g => flipFrame(colourPreset(g, p, spec), spec.flip));
  const [anims, idle] = withSpeed(p.anims, p.idle ?? null, spec.speed);
  return sheetOf(frames, spec.size, anims, idle);
}

const sameRgb = (a: Rgb | null, b: Rgb | null): boolean => !!a && !!b && a[0] === b[0] && a[1] === b[1] && a[2] === b[2];

/** A pixels frame tidied: a one-pixel hole (all four neighbours filled) gets its neighbours' most common colour, and a pixel that
 * touches nothing, not even at a corner, is dropped. For grids written by a small model, which slips a character here and there. */
export function cleanPixels(f: PixelFrame): PixelFrame {
  const at = (x: number, y: number) => f[y]?.[x] ?? null;
  const filled = f.reduce((n, row) => n + row.filter(Boolean).length, 0);
  return f.map((row, y) => row.map((c, x) => {
    if (c) {
      const lone = filled > 4 && [-1, 0, 1].every(dy => [-1, 0, 1].every(dx => (!dx && !dy) || !at(x + dx, y + dy)));
      return lone ? null : c;
    }
    const around = NEIGHBOURS.map(([dx, dy]) => at(x + dx, y + dy));
    if (around.some(n => !n)) return null;
    let best = around[0], most = 0;
    for (const n of around) { const k = around.filter(m => sameRgb(m, n)).length; if (k > most) { best = n; most = k; } }
    return best;
  }));
}

/** A pixels frame shaded like the presets: the top pixel of each colour area lighter, the bottom one darker. */
export function shadePixels(f: PixelFrame, shade: number): PixelFrame {
  if (shade <= 0) return f;
  return f.map((row, y) => row.map((c, x) => {
    if (!c) return c;
    if (!sameRgb(f[y - 1]?.[x] ?? null, c)) return light(c, shade);
    if (!sameRgb(f[y + 1]?.[x] ?? null, c)) return dark(c, shade);
    return c;
  }));
}

function pixelsSheet(spec: PixelsSpec): SpriteSheet {
  const frames = spec.frames.map(f0 => {
    let f = spec.clean ? cleanPixels(f0) : f0;
    f = shadePixels(f, spec.shade);
    return flipFrame(spec.outline ? outlinePixels(f, spec.outline) : f, spec.flip);
  });
  const n = frames.length;
  const base: Record<string, SpriteAnim> = n > 1 ? { play: { frames: frames.map((_, i) => i), fps: 8, loop: true } } : {};
  const [anims, idle] = withSpeed(base, n > 1 ? 'play' : null, spec.speed);
  return sheetOf(frames, spec.size, anims, idle);
}

/** The sprite sheet of a recipe or a parsed spec; throws a SpriteError for a bad recipe. */
export function generateSprite(recipe: string | SpriteSpec): SpriteSheet {
  const spec = typeof recipe === 'string' ? spriteSpec(recipe) : recipe;
  return spec.kind === 'preset' ? presetSheet(spec) : pixelsSheet(spec);
}

/** The sheet `k` times larger (nearest neighbour), for a picture file or a Picture object. */
export function scaleRgba(rgba: Uint8Array, w: number, h: number, k: number): Uint8Array {
  if (k === 1) return rgba;
  const W = w * k, out = new Uint8Array(W * h * k * 4);
  for (let y = 0; y < h * k; y++) for (let x = 0; x < W; x++) {
    const from = (Math.floor(y / k) * w + Math.floor(x / k)) * 4, to = (y * W + x) * 4;
    out[to] = rgba[from]; out[to + 1] = rgba[from + 1]; out[to + 2] = rgba[from + 2]; out[to + 3] = rgba[from + 3];
  }
  return out;
}

/** One frame of a sheet (frame null: the whole sheet), `scale` times larger, as RGBA with its size. */
export function sheetRgba(sheet: SpriteSheet, scale = 1, frame: number | null = null): { rgba: Uint8Array; w: number; h: number } {
  const W = sheet.w * sheet.frames;
  let rgba = sheet.rgba, w = W;
  if (frame !== null) {
    const f = ((Math.floor(frame) % sheet.frames) + sheet.frames) % sheet.frames;
    rgba = new Uint8Array(sheet.w * sheet.h * 4);
    for (let y = 0; y < sheet.h; y++) rgba.set(sheet.rgba.subarray((y * W + f * sheet.w) * 4, (y * W + (f + 1) * sheet.w) * 4), y * sheet.w * 4);
    w = sheet.w;
  }
  const k = Math.max(1, Math.round(scale));
  return { rgba: scaleRgba(rgba, w, sheet.h, k), w: w * k, h: sheet.h * k };
}

/** The sheet (or one frame) as a PNG data URL. */
export function sheetDataUrl(sheet: SpriteSheet, scale = 1, frame: number | null = null): string {
  const { rgba, w, h } = sheetRgba(sheet, scale, frame);
  return pngDataUrl(rgba, w, h);
}
