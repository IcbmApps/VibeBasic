// Sprite recipes: the look strings that make pixel-art sprites without picture files.
//   "sprite:alien:color=green,seed=3"     a preset (presets.ts) and tweaks
//   "pixels:.rr.|rRRr|.rr.:r=red,size=4"  a pixel grid of its own (pixels.ts) with a palette and tweaks
// Like sound recipes, the parser is strict about names (an unknown preset, key or colour names the closest valid one) and forgiving
// about numbers (units such as "3x" or "3px"; out-of-range values are clamped with a warning), because the text is often written
// by a small local model.

import { closest } from '../audio/recipe';
import { BLACK, CSS_COLORS, mix, parseColor, rgbHex, type Rgb } from './colors';
import { colorError, parseGrid, type PixelFrame } from './pixels';
import { PRESET_ALIASES, PRESET_NAMES, PRESETS, presetOf } from './presets';

export type Flip = '' | 'x' | 'y' | 'xy';

export interface PresetSpec {
  kind: 'preset';
  preset: string;
  color: Rgb;
  color2: Rgb;
  /** How big each pixel is drawn. */
  size: number;
  seed: number;
  /** The outline colour, or null for none. */
  outline: Rgb | null;
  shade: number;
  detail: number;
  flip: Flip;
  /** Frames per second of the animation that runs by itself (0: none); null keeps the preset's. */
  speed: number | null;
}

export interface PixelsSpec {
  kind: 'pixels';
  frames: PixelFrame[];
  w: number;
  h: number;
  size: number;
  outline: Rgb | null;
  flip: Flip;
  speed: number | null;
}

export type SpriteSpec = PresetSpec | PixelsSpec;

export interface ParsedSprite {
  spec: SpriteSpec | null;
  errors: string[];
  warnings: string[];
}

export class SpriteError extends Error {}

/** True for a look that is a sprite recipe ("sprite:..." or "pixels:..."). */
export const isSpriteLook = (text: string): boolean => /^\s*(sprite|pixels)\s*:/i.test(String(text ?? ''));

type KeyKind = 'color' | 'outline' | 'num' | 'flip';
interface KeyDef { key: string; kind: KeyKind; min?: number; max?: number; int?: boolean; help: string; pixels?: boolean }

export const KEYS: readonly KeyDef[] = [
  { key: 'color', kind: 'color', help: 'the main colour' },
  { key: 'color2', kind: 'color', help: 'the accent colour (eyes, windows, belt)' },
  { key: 'size', kind: 'num', min: 1, max: 8, int: true, help: 'how big each pixel is drawn, 1 to 8', pixels: true },
  { key: 'seed', kind: 'num', min: 0, max: 2 ** 31 - 1, int: true, help: 'which variant, a whole number' },
  { key: 'outline', kind: 'outline', help: 'the outline colour, or none', pixels: true },
  { key: 'shade', kind: 'num', min: 0, max: 1, help: 'light-to-dark shading, 0 to 1' },
  { key: 'detail', kind: 'num', min: 0, max: 1, help: 'how full the random parts are, 0 to 1' },
  { key: 'flip', kind: 'flip', help: 'x, y or xy', pixels: true },
  { key: 'speed', kind: 'num', min: 0, max: 30, help: 'frames per second of its own animation (0 stops it)', pixels: true },
];

const KEY_ALIASES: Record<string, string> = {
  colour: 'color', col: 'color', color1: 'color', colour1: 'color', main: 'color', maincolor: 'color', fill: 'color', body: 'color',
  colour2: 'color2', accent: 'color2', accentcolor: 'color2', secondary: 'color2', second: 'color2',
  scale: 'size', pixelsize: 'size', pixel: 'size', zoom: 'size', px: 'size',
  variant: 'seed', variation: 'seed', version: 'seed', random: 'seed', number: 'seed',
  border: 'outline', edge: 'outline', stroke: 'outline', outlinecolor: 'outline',
  shading: 'shade', light: 'shade', lighting: 'shade',
  density: 'detail', randomness: 'detail',
  mirror: 'flip', flipped: 'flip',
  fps: 'speed', rate: 'speed', animspeed: 'speed',
};

const FLIPS: Record<string, Flip> = { x: 'x', h: 'x', horizontal: 'x', y: 'y', v: 'y', vertical: 'y', xy: 'xy', yx: 'xy', both: 'xy', none: '', no: '', off: '' };

const OUTLINE_NONE = new Set(['none', 'no', 'off', 'false', '0', 'transparent']);

/** A number in a tweak ("3", "3x", "3px", "0.5"); NaN when it is not one. */
function numberOf(text: string): number {
  const m = /^([+-]?(?:\d+\.?\d*|\.\d+))\s*(x|px)?$/i.exec(text.trim());
  return m ? Number(m[1]) : NaN;
}

const didYouMean = (word: string, names: readonly string[]): string => {
  const c = closest(word, names);
  return c ? ` Did you mean "${c}"?` : '';
};

/** The preset closest to a misspelt word, through its name or an alias, or null. */
export function closestPreset(word: string): string | null {
  const c = closest(String(word ?? '').trim().toLowerCase(), [...PRESET_NAMES, ...Object.keys(PRESET_ALIASES)]);
  return c === null ? null : PRESETS[c] ? c : PRESET_ALIASES[c];
}

/** The outline a preset gets without an outline tweak: its main colour, much darker. */
export const autoOutline = (color: Rgb): Rgb => mix(color, BLACK, 0.72);

/** Reads a sprite recipe. Never throws. */
export function parseSprite(text: string): ParsedSprite {
  const src = String(text ?? '').trim();
  const m = /^(sprite|pixels)\s*:/i.exec(src);
  if (!m) return { spec: null, errors: [`"${src}" is not a sprite recipe: it starts with "sprite:" (such as "sprite:alien") or "pixels:".`], warnings: [] };
  const body = src.slice(m[0].length);
  return m[1].toLowerCase() === 'sprite' ? parsePreset(body) : parsePixels(body);
}

/** The sprite of a recipe; throws a SpriteError naming the first problem. */
export function spriteSpec(text: string): SpriteSpec {
  const r = parseSprite(text);
  if (!r.spec) throw new SpriteError(r.errors[0]);
  return r.spec;
}

interface Tweaks { values: Map<string, string>; palette: Map<string, string> }

/** Splits "key=value" items (by , ; or :) into tweaks and, for pixels, one-character palette entries. */
function readItems(text: string, errors: string[], forPixels: boolean): Tweaks {
  const values = new Map<string, string>(), palette = new Map<string, string>();
  const keyNames = KEYS.filter(k => !forPixels || k.pixels).map(k => k.key);
  for (const raw of text.split(/[,;:]/)) {
    const item = raw.trim();
    if (!item) continue;
    const eq = item.indexOf('=');
    if (eq < 0) {
      errors.push(forPixels
        ? `"${item}" needs a value: a palette letter (such as r=red) or a setting (such as size=4).`
        : `"${item}" needs a value, such as "${item.toLowerCase()}=1".`);
      continue;
    }
    const rawKey = item.slice(0, eq).trim();
    const value = item.slice(eq + 1).trim();
    if (forPixels && rawKey.length === 1) {
      if (rawKey === '.' || rawKey === '|') errors.push(`"${rawKey}" cannot be a palette letter: . is an empty pixel and | ends a row.`);
      else palette.set(rawKey, value);
      continue;
    }
    let key = rawKey.toLowerCase().replace(/[\s_-]/g, '');
    key = KEY_ALIASES[key] ?? key;
    const def = KEYS.find(k => k.key === key);
    if (!def) { errors.push(`Unknown sprite setting "${rawKey}".${didYouMean(key, keyNames) || ` Settings: ${keyNames.join(', ')}.`}`); continue; }
    if (forPixels && !def.pixels) {
      errors.push(def.kind === 'color'
        ? `A pixels look takes its colours from the palette (such as r=red), not from ${def.key}.`
        : `${def.key} is for sprite presets; a pixels look has ${keyNames.join(', ')}.`);
      continue;
    }
    values.set(def.key, value);
  }
  return { values, palette };
}

/** The value of a number tweak, clamped; undefined when not given or not a number (then an error is added). */
function num(t: Tweaks, key: string, errors: string[], warnings: string[]): number | undefined {
  const value = t.values.get(key);
  if (value === undefined) return undefined;
  const def = KEYS.find(k => k.key === key)!;
  let n = numberOf(value);
  if (!Number.isFinite(n)) { errors.push(`${key} needs a number (${def.help}), such as ${key}=${key === 'seed' ? 3 : key === 'size' ? 3 : key === 'speed' ? 8 : 0.5} (got "${value}").`); return undefined; }
  if (def.int) n = Math.round(n);
  if (n < def.min! || n > def.max!) {
    const c = Math.max(def.min!, Math.min(def.max!, n));
    warnings.push(`${key}=${value} is outside ${def.min} to ${def.max}; ${c} was used.`);
    n = c;
  }
  return n;
}

function flipOf(t: Tweaks, errors: string[]): Flip {
  const value = t.values.get('flip');
  if (value === undefined) return '';
  const f = FLIPS[value.trim().toLowerCase()];
  if (f === undefined) { errors.push(`flip needs x, y or xy (got "${value}").`); return ''; }
  return f;
}

/** The outline tweak: undefined when not given, null for none. */
function outlineOf(t: Tweaks, errors: string[]): Rgb | null | undefined {
  const value = t.values.get('outline');
  if (value === undefined) return undefined;
  const v = value.trim().toLowerCase();
  if (OUTLINE_NONE.has(v)) return null;
  if (v === 'true' || v === 'yes' || v === 'on' || v === 'auto') return undefined;
  const c = parseColor(value);
  if (!c) errors.push(colorError(value, 'outline'));
  return c ?? undefined;
}

function parsePreset(body: string): ParsedSprite {
  const errors: string[] = [], warnings: string[] = [];
  const cut = body.search(/[:,;]/);
  const word = (cut < 0 ? body : body.slice(0, cut)).trim();
  const rest = cut < 0 ? '' : body.slice(cut + 1);
  if (!word) return { spec: null, errors: [`The sprite has no preset. Write one after "sprite:", such as "sprite:alien". Presets: ${PRESET_NAMES.join(', ')}.`], warnings };
  const name = presetOf(word);
  if (!name) {
    const near = closestPreset(word);
    const hint = word.includes('=') ? ' A sprite recipe names its preset first, such as "sprite:alien:color=green".' : near ? ` Did you mean "${near}"?` : '';
    return { spec: null, errors: [`Unknown sprite preset "${word}".${hint || ` Presets: ${PRESET_NAMES.join(', ')}.`}`], warnings };
  }
  const p = PRESETS[name];
  const t = readItems(rest, errors, false);
  const colorTweak = (key: 'color' | 'color2', def: string): Rgb => {
    const value = t.values.get(key);
    if (value === undefined) return parseColor(def)!;
    const c = parseColor(value);
    if (!c) { errors.push(colorError(value, key)); return parseColor(def)!; }
    return c;
  };
  const color = colorTweak('color', p.color);
  const color2 = colorTweak('color2', p.color2);
  const outline = outlineOf(t, errors);
  const spec: PresetSpec = {
    kind: 'preset', preset: name, color, color2,
    size: num(t, 'size', errors, warnings) ?? p.size,
    seed: num(t, 'seed', errors, warnings) ?? 1,
    outline: outline === undefined ? (p.outline === false ? null : autoOutline(color)) : outline,
    shade: num(t, 'shade', errors, warnings) ?? p.shade ?? 0.7,
    detail: num(t, 'detail', errors, warnings) ?? p.detail ?? 0.5,
    flip: flipOf(t, errors),
    speed: num(t, 'speed', errors, warnings) ?? null,
  };
  return errors.length ? { spec: null, errors, warnings } : { spec, errors, warnings };
}

/**
 * The grid and the settings of a `pixels:` body. The colours belong after a colon; a model may write them as a last row instead
 * ("..rr|rrrr|color=r=red,o=orange", live qwen), so a row with = starts the settings, and a leading "color=" or "palette=" is dropped.
 */
export function splitPixels(body: string): { grid: string; items: string; warnings: string[] } {
  const cut = body.indexOf(':');
  let grid = cut < 0 ? body : body.slice(0, cut), items = cut < 0 ? '' : body.slice(cut + 1);
  const warnings: string[] = [];
  const rows = grid.split('|');
  const at = rows.findIndex(r => r.includes('='));
  if (at > 0) {
    items = [rows.slice(at).filter(r => r.trim()).join(','), items].filter(s => s.trim()).join(',');
    grid = rows.slice(0, at).join('|').replace(/\|+$/, '');
    warnings.push('The colours go after a colon, not in a row: "pixels:.rr.|rrrr:r=red" (read as that).');
  }
  items = items.replace(/^\s*(colou?rs?|palette)\s*[=:]\s*(?=\S\s*=)/i, '');
  return { grid, items, warnings };
}

function parsePixels(body: string): ParsedSprite {
  const errors: string[] = [], warnings: string[] = [];
  const split = splitPixels(body);
  const gridText = split.grid;
  warnings.push(...split.warnings);
  const t = readItems(split.items, errors, true);
  const grid = parseGrid(gridText, t.palette);
  errors.push(...grid.errors);
  warnings.push(...grid.warnings);
  const outline = outlineOf(t, errors);
  const spec: PixelsSpec = {
    kind: 'pixels', frames: grid.frames, w: grid.w, h: grid.h,
    size: num(t, 'size', errors, warnings) ?? 3,
    outline: outline !== undefined ? outline : t.values.has('outline') ? BLACK : null,   // outline=true: black
    flip: flipOf(t, errors),
    speed: num(t, 'speed', errors, warnings) ?? null,
  };
  return errors.length ? { spec: null, errors, warnings } : { spec, errors, warnings };
}

// ---------------------------------------------------------------------------------------------------------------
// Writing recipes (the sprite designer): a preset and the settings that differ from its defaults, in the shortest form.

/** A colour as a recipe writes it: its CSS name when it has one, else #rrggbb. */
export function colorText(c: Rgb): string {
  for (const [name, v] of CSS_COLORS) if (v[0] === c[0] && v[1] === c[1] && v[2] === c[2]) return name;
  return rgbHex(c);
}

const same = (a: Rgb | null, b: Rgb | null): boolean => a === b || (!!a && !!b && a[0] === b[0] && a[1] === b[1] && a[2] === b[2]);
const short = (n: number): string => String(Number(n.toFixed(2)));

/** The full spec of a preset with no tweaks. */
export function presetDefaults(preset: string): PresetSpec {
  return spriteSpec(`sprite:${PRESETS[preset] ? preset : 'hero'}`) as PresetSpec;
}

/** The recipe of a preset spec: "sprite:name" and only the settings that differ from the preset's. */
export function writePreset(spec: PresetSpec): string {
  const d = presetDefaults(spec.preset);
  const parts: string[] = [];
  if (!same(spec.color, d.color)) parts.push(`color=${colorText(spec.color)}`);
  if (!same(spec.color2, d.color2)) parts.push(`color2=${colorText(spec.color2)}`);
  if (spec.size !== d.size) parts.push(`size=${spec.size}`);
  if (spec.seed !== d.seed) parts.push(`seed=${spec.seed}`);
  const auto = PRESETS[spec.preset].outline === false ? null : autoOutline(spec.color);
  if (!same(spec.outline, auto)) parts.push(`outline=${spec.outline ? colorText(spec.outline) : 'none'}`);
  if (Math.abs(spec.shade - d.shade) > 0.005) parts.push(`shade=${short(spec.shade)}`);
  if (Math.abs(spec.detail - d.detail) > 0.005) parts.push(`detail=${short(spec.detail)}`);
  if (spec.flip) parts.push(`flip=${spec.flip}`);
  if (spec.speed !== null) parts.push(`speed=${short(spec.speed)}`);
  return `sprite:${spec.preset}${parts.length ? ':' + parts.join(',') : ''}`;
}
