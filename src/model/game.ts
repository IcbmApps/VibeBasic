// GameView (VibeBasic's own 2D game control): what the run session and the form window share.
//
// The run session owns the game (gameControl.ts): sprites, the camera, input and the per-tick draw list. After every tick it sends one
// frame, the whole visible state, as the prop `GameFrame` (a JSON string, replaced, never appended: a frame that the window did not get
// before the next one is simply skipped). Pictures are sent once, as the list `GameImages` (data URLs), and a frame names them by index.
//
// A sprite's look is a string a program can write without any picture file:
//   "rect:40x20:red"  "box:40:#ff8800"     a rectangle (W x H, or one side), any CSS colour name, #rgb / #rrggbb or a VB colour number
//   "circle:16:yellow"                       a circle of radius 16
//   "ellipse:40x20:blue"                     an ellipse
//   "text:Hello:24:white"                    text (size in px, colour)
//   "🚀" or any other short text             an emoji or text, 32 px
//   "ship.png"                               a picture file (relative to App.Path), or a Picture object
//   "sprite:alien:color=green"               a pixel-art sprite made by the sprite generator (sprite/recipe.ts), animated by itself
//   "pixels:.rr.|rrrr|.rr.:size=4"           a pixel grid of the program's own
// Colours and sizes in a look are only its starting values: Color, Width, Height, Text and Size can be changed later.

import { vbColorToCss } from './colors';
import { isSpriteLook, parseSprite } from '../sprite/recipe';

/** One sprite in a frame: [id, kind, x, y, w, h, angle (deg), alpha (0-1), flags, color (CSS), extra].
 *  x, y: the centre, in world px (in screen px when FIXED). extra: the text (TEXT), or [image, frame, frameW, frameH] (IMAGE). */
export type FrameSprite = [number, number, number, number, number, number, number, number, number, string, string | number[] | 0];

/** A game control (GameView or Game3DView): it reports its own keys and mouse, in the game's pixels. */
export const isGameType = (type: string | undefined): boolean => type === 'GameView' || type === 'Game3DView';

export const KIND = { rect: 0, ellipse: 1, text: 2, image: 3 } as const;
/** pixel: drawn with smoothing off (a generated sprite), whatever PixelArt says. */
export const FLAG = { flipX: 1, flipY: 2, fixed: 4, outline: 8, pixel: 16 } as const;

/** Screen drawing of one tick (screen px): text, line, rect, circle. */
export type DrawOp =
  | ['t', number, number, string, string, number]
  | ['l', number, number, number, number, string, number]
  | ['r', number, number, number, number, string, number]
  | ['c', number, number, number, string, number];

export interface GameFrame {
  /** The session's clock (ms) when the tick ended: the window spaces its frames by it. */
  t: number;
  /** The tick number; a jump of more than one tells the window it missed frames. */
  n: number;
  /** Camera: the world point at the top left of the view, and the zoom. */
  cam: [number, number, number];
  /** The logical screen size (the program's coordinates; the window scales it to the control). */
  scr: [number, number];
  /** Sprites, back to front. */
  s: FrameSprite[];
  d: DrawOp[];
}

export function encodeFrame({ t, n, cam, scr, s, d }: GameFrame): string {
  return JSON.stringify({ t, n, cam, scr, s, d });
}

/** A canonical frame's serialized scene, with its leading timing and sequence fields removed. */
export function frameSceneKey(frame: unknown): string | null {
  if (typeof frame !== 'string' || !frame.startsWith('{"t":')) return null;
  const timeEnd = frame.indexOf(',');
  const sequenceEnd = frame.indexOf(',', timeEnd + 1);
  if (!frame.startsWith(',"n":', timeEnd) || !frame.startsWith(',"cam":', sequenceEnd)) return null;
  return '{' + frame.slice(sequenceEnd + 1);
}

export function decodeFrame(s: unknown): GameFrame | null {
  if (typeof s !== 'string' || s === '') return null;
  try { return JSON.parse(s) as GameFrame; } catch { return null; }
}

/** A parsed look. `recipe`: a sprite recipe (kind IMAGE; the run session generates the picture). */
export interface Look { kind: number; w: number; h: number; color: string; text: string; size: number; file: string | null; recipe?: string }

const COLOR_RE = /^(#[0-9a-f]{3}|#[0-9a-f]{6}|[a-z]+)$/i;
const SIZE_RE = /^(\d+(?:\.\d+)?)(?:x(\d+(?:\.\d+)?))?$/i;
const PICTURE_RE = /\.(png|gif|jpe?g|bmp|webp|svg)$/i;

/** A colour in a look: a CSS name or #rgb / #rrggbb, or a VB colour number (`"circle:8:" & RGB(255, 0, 0)` gives "circle:8:255"). */
function color(s: string | undefined, def: string): string {
  const t = (s ?? '').trim();
  if (/^-?\d+$/.test(t)) return vbColorToCss(Number(t));
  if (/^&H[0-9a-f]+&?$/i.test(t)) return vbColorToCss(parseInt(t.replace(/^&H|&$/gi, ''), 16));
  return COLOR_RE.test(t) ? t : def;
}

/** The shape words of a look, with the other words a model tends to write for them. */
const SHAPES: Record<string, 'rect' | 'circle' | 'ellipse' | 'text'> = {
  rect: 'rect', box: 'rect', square: 'rect', rectangle: 'rect',
  circle: 'circle', ball: 'circle', dot: 'circle',
  ellipse: 'ellipse', oval: 'ellipse',
  text: 'text', label: 'text',
};
const isSize = (s: string | undefined): boolean => SIZE_RE.test((s ?? '').trim());
const isColor = (s: string | undefined): boolean => {
  const t = (s ?? '').trim();
  return COLOR_RE.test(t) || /^-?\d+$/.test(t) || /^&H[0-9a-f]+&?$/i.test(t);
};

const NUMBER_RE = /^\d+(\.\d+)?$/;

/** The size and colour fields of a shape look in their usual order: "rect:40:20:red" -> ["40x20", "red"], "circle:red:16" -> ["16", "red"].
 *  Two numbers stay size and colour: "circle:8:" & RGB(255, 0, 0) is "circle:8:255". */
function shapeFields(rest: string[]): [string | undefined, string | undefined] {
  if (rest.length >= 3 && NUMBER_RE.test(rest[0].trim()) && NUMBER_RE.test(rest[1].trim())) return [`${rest[0].trim()}x${rest[1].trim()}`, rest[2]];
  if (rest.length >= 2 && !isSize(rest[0]) && isColor(rest[0]) && isSize(rest[1])) return [rest[1], rest[0]];
  return [rest[0], rest[1]];
}

/** Parses a look string; a picture file name gives kind IMAGE with `file` set (its size comes from the picture). */
export function parseLook(spec: string): Look {
  const s = spec.trim();
  if (isSpriteLook(s)) return { kind: KIND.image, w: 0, h: 0, color: '', text: '', size: 0, file: null, recipe: s };
  const parts = s.split(':');
  const shape = parts.length > 1 ? SHAPES[parts[0].trim().toLowerCase()] : undefined;
  const [sizeText, colorText] = shape && shape !== 'text' ? shapeFields(parts.slice(1)) : [undefined, undefined];
  const size = (dw: number, dh = dw): [number, number] => {
    const m = SIZE_RE.exec((sizeText ?? '').trim());
    if (!m) return [dw, dh];
    const w = Number(m[1]);
    return [w, m[2] !== undefined ? Number(m[2]) : w];
  };
  if (shape === 'rect') {
    const [w, h] = size(32);
    return { kind: KIND.rect, w, h, color: color(colorText, 'white'), text: '', size: 0, file: null };
  }
  if (shape === 'circle') {
    const [r] = size(16);
    return { kind: KIND.ellipse, w: r * 2, h: r * 2, color: color(colorText, 'white'), text: '', size: 0, file: null };
  }
  if (shape === 'ellipse') {
    const [w, h] = size(32, 16);
    return { kind: KIND.ellipse, w, h, color: color(colorText, 'white'), text: '', size: 0, file: null };
  }
  if (shape === 'text') {
    const n = Number(parts[2]);
    return { kind: KIND.text, w: 0, h: 0, color: color(parts[3], 'white'), text: parts[1], size: n > 0 ? n : 24, file: null };
  }
  if (PICTURE_RE.test(s) && !/\s/.test(s.slice(-6))) return { kind: KIND.image, w: 0, h: 0, color: '', text: '', size: 0, file: s };
  return { kind: KIND.text, w: 0, h: 0, color: 'white', text: s, size: 32, file: null };
}

const LOOK_FORMS = '"rect:40x20:red", "circle:16:yellow" (radius), "ellipse:40x20:blue", "text:Hi:24:white", "sprite:alien" (pixel art), an emoji or a picture file';

/** What is wrong with a look a program writes as a literal (null: nothing). A look that would quietly show as text, such as
 *  "triangle:20:red" or "circle:big:red", is a mistake; a short text or an emoji is not. */
export function lookProblem(spec: string): string | null {
  const s = spec.trim();
  if (isSpriteLook(s)) return parseSprite(s).errors[0] ?? null;
  if (s === '' || PICTURE_RE.test(s)) return null;
  const parts = s.split(':');
  if (parts.length < 2 || /\s/.test(parts[0].trim())) return null;   // "🚀", "Hi", "Game: over"
  const head = parts[0].trim().toLowerCase();
  const shape = SHAPES[head];
  if (!shape) {
    if (!/^[a-z]+$/.test(head)) return null;
    return `"${s}" is not a look: there is no shape "${parts[0].trim()}", so the sprite would show this text. Use ${LOOK_FORMS}.`;
  }
  if (shape === 'text') {
    const n = parts[2]?.trim();
    if (n && !(Number(n) > 0)) return `"${s}": the third part of a text look is its size in px, such as "text:Hi:24:white".`;
    if (parts[3] !== undefined && !isColor(parts[3])) return `"${s}": "${parts[3].trim()}" is not a colour (a CSS name such as "red", "#rrggbb" or a VB colour number).`;
    return null;
  }
  const [sizeText, colorText] = shapeFields(parts.slice(1));
  const example = shape === 'circle' ? '"circle:16:yellow" (radius 16)' : `"${head}:40x20:red"`;
  if (!isSize(sizeText)) return `"${s}": "${(sizeText ?? '').trim()}" is not a size; write it as ${example}.`;
  if (colorText !== undefined && colorText.trim() !== '' && !isColor(colorText)) return `"${s}": "${colorText.trim()}" is not a colour (a CSS name such as "red", "#rrggbb" or a VB colour number).`;
  return null;
}

/** The game's logical screen (its coordinates) from ScreenWidth / ScreenHeight and the control's inside in px:
 *  both set: that size; one set: the other follows the control's shape; none: the control's size. */
export function gameScreen(screenWidth: number, screenHeight: number, w: number, h: number): [number, number] {
  const sw = Number(screenWidth) || 0, sh = Number(screenHeight) || 0;
  if (sw > 0 && sh > 0) return [sw, sh];
  if (sw > 0) return [sw, Math.round(sw * h / Math.max(1, w))];
  if (sh > 0) return [Math.round(sh * w / Math.max(1, h)), sh];
  return [Math.max(1, w), Math.max(1, h)];
}

/** The size text takes (a measure that works without a canvas: the window draws it centred on the same box). */
export function textBox(text: string, size: number): [number, number] {
  let units = 0;
  for (const ch of text) units += (ch.codePointAt(0) ?? 0) > 0x2000 ? 1.2 : 0.6;   // emoji and symbols are about square
  return [Math.max(1, units * size), size * 1.2];
}
