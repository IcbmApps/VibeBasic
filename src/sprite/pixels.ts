// The pixel grid of a `pixels:` look: rows split by |, frames by ||, one character per pixel, . for an empty one (spaces around a
// row are left out; a space inside one is empty too).
// Colours come from a palette ("r=red,R=darkred") or from the built-in letters. Strict about the grid, because a small model
// tends to write one row a character short.

import { COLOR_NAMES, parseColor, type Rgb } from './colors';
import { closest } from '../audio/recipe';

/** The built-in letters: lower case a colour, upper case a darker one. */
export const BUILTIN_PALETTE: Readonly<Record<string, string>> = {
  r: '#e43b44', R: '#a22633', g: '#63c74d', G: '#3e8948', b: '#0099db', B: '#124e89', y: '#fee761', Y: '#feae34',
  o: '#f77622', O: '#be4a2f', p: '#b55088', P: '#68386c', c: '#2ce8f5', C: '#0095e9', n: '#b86f50', N: '#733e39',
  s: '#8b9bb4', S: '#5a6988', w: '#ffffff', W: '#c0cbdc', k: '#181425', K: '#262b44', i: '#f6757a', I: '#e8b796',
};

export const BUILTIN_LETTERS = 'r red, g green, b blue, y yellow, o orange, p purple, c cyan, n brown, s grey, w white, k black, i pink (upper case darker)';

export const MAX_PIXELS = 64;
export const MAX_FRAMES = 16;

/** A frame: rows of colours, null for an empty pixel. */
export type PixelFrame = (Rgb | null)[][];

export interface ParsedGrid { frames: PixelFrame[]; w: number; h: number; errors: string[]; warnings: string[] }

const EMPTY = new Set(['.', ' ']);

/** Reads the grid text and the palette entries (one character each); `colorError` explains a palette colour that is not one. */
export function parseGrid(text: string, palette: ReadonlyMap<string, string>, pad: 'left' | 'right' = 'right'): ParsedGrid {
  const errors: string[] = [], warnings: string[] = [];
  const src = String(text ?? '').trim();
  if (!src) return { frames: [], w: 0, h: 0, errors: ['The pixels are empty. Write rows split by |, such as "pixels:.rr.|rrrr|.rr."'], warnings };
  const colours = new Map<string, Rgb>();
  for (const [ch, value] of palette) {
    const c = parseColor(value);
    if (c) colours.set(ch, c);
    else errors.push(colorError(value, `the palette letter "${ch}"`));
  }
  const frameTexts = src.split('||');
  if (frameTexts.length > MAX_FRAMES) errors.push(`The pixels have ${frameTexts.length} frames; at most ${MAX_FRAMES} are allowed.`);
  const frames: PixelFrame[] = [];
  // rows split by | ("..rr.. | .rrrr." may have spaces around the bars); a row of a different length is padded, not refused: a small
  // model cannot count characters, and asking it again gives the same rows (live qwen, "a tiny pink pig")
  const texts = frameTexts.slice(0, MAX_FRAMES).map(ft => ft.split('|').map(r => r.trim()));
  const w = Math.max(...texts.map(rows => Math.max(...rows.map(r => r.length)))), h = Math.max(...texts.map(rows => rows.length));
  if (w > MAX_PIXELS || h > MAX_PIXELS) errors.push(`The pixels are ${w} x ${h}; at most ${MAX_PIXELS} x ${MAX_PIXELS} are allowed.`);
  texts.forEach((rows, fi) => {
    const where = (r: number) => frameTexts.length > 1 ? `frame ${fi + 1}, row ${r + 1}` : `row ${r + 1}`;
    if (rows.length === 1 && rows[0] === '') { errors.push(`Frame ${fi + 1} of the pixels is empty.`); return; }
    const width = mostCommonLength(rows);
    rows.forEach((r, ri) => {
      if (r.length !== width) warnings.push(`${cap(where(ri))} of the pixels has ${r.length} characters, the others ${width}: the shorter rows get empty pixels on the ${pad}. Give every row the same length.`);
    });
    if (fi > 0 && (Math.max(...rows.map(r => r.length)) !== Math.max(...texts[0].map(r => r.length)) || rows.length !== texts[0].length)) {
      warnings.push(`Frame ${fi + 1} of the pixels is ${Math.max(...rows.map(r => r.length))} x ${rows.length}, frame 1 is ${Math.max(...texts[0].map(r => r.length))} x ${texts[0].length}: the smaller frames get empty pixels on the right and at the bottom.`);
    }
    const unknown = new Map<string, number>();
    const padded = Array.from({ length: h }, (_, ri) => pad === 'left' ? (rows[ri] ?? '').padStart(w, '.') : (rows[ri] ?? '').padEnd(w, '.'));
    const frame: PixelFrame = padded.map((r, ri) => [...r].map(ch => {
      if (EMPTY.has(ch)) return null;
      const c = colours.get(ch) ?? (palette.has(ch) ? null : parseBuiltin(ch));
      if (c === undefined) { if (!unknown.has(ch)) unknown.set(ch, ri); return null; }
      return c;
    }));
    for (const [ch, ri] of unknown) {
      errors.push(`"${ch}" in ${where(ri)} of the pixels is not in the palette. Add it (such as ${ch}=red) or use a built-in letter: ${BUILTIN_LETTERS}.`);
    }
    frames.push(frame);
  });
  return { frames, w, h, errors, warnings };
}

function parseBuiltin(ch: string): Rgb | undefined {
  const hex = BUILTIN_PALETTE[ch];
  return hex ? parseColor(hex) ?? undefined : undefined;
}

function mostCommonLength(rows: string[]): number {
  const count = new Map<number, number>();
  for (const r of rows) count.set(r.length, (count.get(r.length) ?? 0) + 1);
  let best = rows[0].length, n = 0;
  for (const [len, c] of count) if (c > n || (c === n && len === rows[0].length)) { best = len; n = c; }
  return best;
}

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** The message for a colour that is not one, naming the closest colour name. */
export function colorError(value: string, what: string): string {
  const near = closest(String(value).trim().toLowerCase().replace(/[\s_-]+/g, ''), COLOR_NAMES);
  return `"${String(value).trim()}" (${what}) is not a colour.${near ? ` Did you mean "${near}"?` : ''} `
    + 'Use a CSS name such as "red", "#rrggbb" or a VB colour number.';
}
