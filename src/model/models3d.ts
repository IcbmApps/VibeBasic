// Ready-made low-poly models for Game3DView ("model:soldier", "model:barrel:color=red"), so that a program, and above all a small
// local AI model, need not build a soldier or a house out of boxes every time. A model is a few parts (boxes, spheres, cylinders,
// cones and pyramids) that the run session adds as one object: an invisible root the size of the whole model, which moves,
// collides and is picked, with the parts riding on it (run/objects/game3dControl.ts).
//
// Settings after the name, separated by commas: color= (the main colour), color2= (the second one), size= (a scale factor). A bare
// colour is the main colour: "model:car:blue". Models stand on the ground at Y = 0 and face +Z (Yaw 0), as objects do.
//
// A program can design models of its own (Game3DView.DefineModel "shop", parts...), one part a line of text such as
// "box 6 3 5 0 0 0 main" (parseModelParts), and add them like the ready-made ones: "model:shop", "model:shop:color=red".

import { parseColor } from '../sprite/colors';
import { SHAPE, rotation } from './game3d';
import { generate, GEN_KINDS, GEN_NAMES, rng } from './generate3d';
import { isTextureName } from './textures3d';
import { LIBRARY, LIBRARY_NAMES } from './library3d';

/** A part's colour: the model's main or second colour, or a fixed one. */
type PartColor = 'main' | 'second' | string;

/** One part: its shape, its whole size (W x H x D), where its centre is (Y from the ground), its turn and its colour. */
export interface ModelPart {
  kind: number; w: number; h: number; d: number; x: number; y: number; z: number;
  yaw: number; pitch: number; roll: number;
  color: PartColor; texture?: string; tile?: number; glow?: boolean;
}

/** A model as the run session adds it: the size of the whole (W x H x D, for the root's box), and the parts with their centres
 *  relative to the centre of that box. */
export interface Model { w: number; h: number; d: number; main: number; second: number; scale: number; parts: (Omit<ModelPart, 'color'> & { color: number; role: 'main' | 'second' | 'fixed' })[] }

/** A model's definition: its two colours and its parts. */
export interface Def { main: string; second: string; parts: ModelPart[] }

const P = (kind: number, w: number, h: number, d: number, x: number, bottom: number, z: number, color: PartColor,
  more: Partial<Pick<ModelPart, 'yaw' | 'pitch' | 'roll' | 'texture' | 'tile' | 'glow'>> = {}): ModelPart =>
  ({ kind, w, h, d, x, y: bottom + h / 2, z, yaw: 0, pitch: 0, roll: 0, color, ...more });
/** A box standing on `bottom`. */
const box = (w: number, h: number, d: number, x: number, bottom: number, z: number, color: PartColor, more = {}): ModelPart =>
  P(SHAPE.box, w, h, d, x, bottom, z, color, more);
/** A sphere of radius r (or squashed: w, h, d) standing on `bottom`. */
const ball = (w: number, h: number, d: number, x: number, bottom: number, z: number, color: PartColor, more = {}): ModelPart =>
  P(SHAPE.sphere, w, h, d, x, bottom, z, color, more);
/** An upright cylinder of radius r. */
const cyl = (r: number, h: number, x: number, bottom: number, z: number, color: PartColor, more = {}): ModelPart =>
  P(SHAPE.cylinder, r * 2, h, r * 2, x, bottom, z, color, more);
/** A cylinder lying along X (wheels) or along Z (gun barrels), centred at height y. */
const rodX = (r: number, len: number, x: number, y: number, z: number, color: PartColor): ModelPart =>
  ({ kind: SHAPE.cylinder, w: r * 2, h: len, d: r * 2, x, y, z, yaw: 0, pitch: 0, roll: 90, color });
const rodZ = (r: number, len: number, x: number, y: number, z: number, color: PartColor): ModelPart =>
  ({ kind: SHAPE.cylinder, w: r * 2, h: len, d: r * 2, x, y, z, yaw: 0, pitch: 90, roll: 0, color });
const cone = (r: number, h: number, x: number, bottom: number, z: number, color: PartColor): ModelPart =>
  P(SHAPE.cone, r * 2, h, r * 2, x, bottom, z, color);
const pyramid = (w: number, h: number, d: number, x: number, bottom: number, z: number, color: PartColor): ModelPart =>
  P(SHAPE.pyramid, w, h, d, x, bottom, z, color);

const SKIN = '#d9a77e', BOOT = '#2a2018', WOOD = '#6b4a2b', DARK = '#26262a', GLASS = '#9ec7e0', STEEL = '#55585e';

/** A standing figure facing +Z, 1.8 tall; `rifle`: holding one in front. */
function figure(rifle: boolean): ModelPart[] {
  const parts = [
    box(0.2, 0.8, 0.22, -0.12, 0.1, 0, 'second'), box(0.2, 0.8, 0.22, 0.12, 0.1, 0, 'second'),       // legs
    box(0.22, 0.12, 0.3, -0.12, 0, 0.04, BOOT), box(0.22, 0.12, 0.3, 0.12, 0, 0.04, BOOT),          // boots
    box(0.5, 0.6, 0.3, 0, 0.88, 0, 'main'),                                                       // body
    box(0.52, 0.08, 0.32, 0, 0.88, 0, DARK),                                                      // belt
    box(0.14, 0.58, 0.16, -0.33, 0.9, 0, 'main'), box(0.14, 0.58, 0.16, 0.33, 0.9, 0, 'main'),       // arms
    box(0.24, 0.26, 0.24, 0, 1.5, 0, SKIN),                                                       // head
  ];
  if (rifle) {
    parts.push(ball(0.36, 0.2, 0.38, 0, 1.66, 0, 'main'));                                        // helmet
    parts.push(box(0.07, 0.1, 0.9, 0.18, 1.12, 0.3, WOOD), box(0.04, 0.04, 0.3, 0.18, 1.17, 0.85, DARK));   // rifle and barrel
  } else parts.push(box(0.26, 0.08, 0.26, 0, 1.74, 0, 'second'));                                  // hair
  return parts;
}

const MODELS: Record<string, Def> = {
  soldier: { main: '#5b6b3a', second: '#4a5530', parts: figure(true) },
  person: { main: '#3a6ea5', second: '#2d3a4f', parts: figure(false) },
  tree: { main: '#3f8f3a', second: WOOD, parts: [cyl(0.2, 1.6, 0, 0, 0, 'second'), ball(2.2, 2, 2.2, 0, 1.3, 0, 'main'), ball(1.4, 1.3, 1.4, 0.3, 2.6, 0.1, 'main')] },
  pine: { main: '#2f6b3a', second: WOOD, parts: [cyl(0.15, 0.9, 0, 0, 0, 'second'), cone(1.2, 1.6, 0, 0.6, 0, 'main'), cone(0.9, 1.4, 0, 1.5, 0, 'main'), cone(0.6, 1.2, 0, 2.3, 0, 'main')] },
  bush: { main: '#4a8f3a', second: '#3a7a30', parts: [ball(1.2, 0.8, 1.1, -0.2, 0, 0, 'main'), ball(0.9, 0.7, 0.9, 0.35, 0, 0.1, 'second')] },
  rock: { main: '#7d7a72', second: '#68655e', parts: [ball(1.4, 0.9, 1.2, 0, 0, 0, 'main'), ball(0.7, 0.5, 0.7, 0.6, 0, 0.3, 'second')] },
  house: {
    main: '#c8b48c', second: '#8b3a2a', parts: [
      box(4, 2.5, 4, 0, 0, 0, 'main'), pyramid(4.6, 1.6, 4.6, 0, 2.5, 0, 'second'),
      box(0.9, 1.8, 0.1, 0, 0, 2.02, WOOD), box(0.8, 0.7, 0.1, -1.25, 1.1, 2.02, GLASS), box(0.8, 0.7, 0.1, 1.25, 1.1, 2.02, GLASS),
    ],
  },
  barracks: {
    main: '#7a6040', second: '#4f4a3a', parts: [
      box(6, 2.4, 3, 0, 0, 0, 'main', { texture: 'wood', tile: 2 }), pyramid(6.4, 1.2, 3.4, 0, 2.4, 0, 'second'),
      box(1, 1.9, 0.1, 0, 0, 1.52, DARK), box(0.9, 0.6, 0.1, -1.9, 1.2, 1.52, GLASS), box(0.9, 0.6, 0.1, 1.9, 1.2, 1.52, GLASS),
    ],
  },
  tent: { main: '#8f8a5a', second: '#5d5a3a', parts: [pyramid(3, 2, 3, 0, 0, 0, 'main'), box(0.7, 1.1, 0.05, 0, 0, 1.2, 'second')] },
  tower: {
    main: '#6b4a2b', second: '#4f3a24', parts: [
      box(0.25, 4, 0.25, -1, 0, -1, 'main'), box(0.25, 4, 0.25, 1, 0, -1, 'main'), box(0.25, 4, 0.25, -1, 0, 1, 'main'), box(0.25, 4, 0.25, 1, 0, 1, 'main'),
      box(2.8, 0.2, 2.8, 0, 4, 0, 'second'),
      box(2.8, 0.6, 0.08, 0, 4.2, -1.36, 'main'), box(2.8, 0.6, 0.08, 0, 4.2, 1.36, 'main'), box(0.08, 0.6, 2.8, -1.36, 4.2, 0, 'main'), box(0.08, 0.6, 2.8, 1.36, 4.2, 0, 'main'),
      box(0.15, 1.3, 0.15, -1.3, 4.2, -1.3, 'main'), box(0.15, 1.3, 0.15, 1.3, 4.2, -1.3, 'main'), box(0.15, 1.3, 0.15, -1.3, 4.2, 1.3, 'main'), box(0.15, 1.3, 0.15, 1.3, 4.2, 1.3, 'main'),
      pyramid(3.4, 1.1, 3.4, 0, 5.5, 0, 'second'),
    ],
  },
  bunker: {
    main: '#8a8a80', second: '#b8a878', parts: [
      box(4, 1.6, 3, 0, 0, 0, 'main', { texture: 'stone', tile: 2 }), box(2.4, 0.25, 0.1, 0, 0.95, 1.52, DARK),
      ...[-1.5, -0.9, -0.3, 0.3, 0.9, 1.5].map(x => box(0.58, 0.3, 0.4, x, 0, 2, 'second')),
      ...[-1.2, -0.6, 0, 0.6, 1.2].map(x => box(0.58, 0.3, 0.4, x, 0.3, 2, 'second')),
    ],
  },
  wall: { main: '#9a5a44', second: '#7d7a72', parts: [box(4, 2, 0.4, 0, 0, 0, 'main', { texture: 'bricks', tile: 1 }), box(4.1, 0.15, 0.5, 0, 2, 0, 'second')] },
  fence: {
    main: '#8a6a44', second: '#6b4a2b', parts: [
      box(0.12, 1, 0.12, -1.5, 0, 0, 'second'), box(0.12, 1, 0.12, 0, 0, 0, 'second'), box(0.12, 1, 0.12, 1.5, 0, 0, 'second'),
      box(3.1, 0.1, 0.06, 0, 0.35, 0, 'main'), box(3.1, 0.1, 0.06, 0, 0.75, 0, 'main'),
    ],
  },
  barrel: {
    main: '#8b2a1a', second: DARK, parts: [
      cyl(0.35, 1, 0, 0, 0, 'main'), cyl(0.37, 0.05, 0, 0.2, 0, 'second'), cyl(0.37, 0.05, 0, 0.75, 0, 'second'), cyl(0.3, 0.02, 0, 1, 0, 'second'),
    ],
  },
  crate: { main: '#a07840', second: WOOD, parts: [box(1, 1, 1, 0, 0, 0, 'main', { texture: 'crate', tile: 0 })] },
  sandbags: { main: '#b8a878', second: '#a49668', parts: [...[-0.9, -0.3, 0.3, 0.9].map(x => box(0.58, 0.3, 0.4, x, 0, 0, 'main')), ...[-0.6, 0, 0.6].map(x => box(0.58, 0.3, 0.4, x, 0.3, 0, 'second'))] },
  lamp: { main: '#ffe08a', second: DARK, parts: [cyl(0.08, 3, 0, 0, 0, 'second'), ball(0.5, 0.5, 0.5, 0, 2.9, 0, 'main', { glow: true })] },
  flag: { main: '#c8302a', second: '#c0c0c0', parts: [cyl(0.05, 4, 0, 0, 0, 'second'), box(1.2, 0.8, 0.03, 0.62, 3.1, 0, 'main')] },
  car: {
    main: '#c8302a', second: GLASS, parts: [
      box(1.8, 0.6, 4, 0, 0.3, 0, 'main'), box(1.6, 0.55, 2, 0, 0.9, -0.2, 'second'),
      rodX(0.35, 0.25, -0.95, 0.35, 1.3, DARK), rodX(0.35, 0.25, 0.95, 0.35, 1.3, DARK), rodX(0.35, 0.25, -0.95, 0.35, -1.3, DARK), rodX(0.35, 0.25, 0.95, 0.35, -1.3, DARK),
    ],
  },
  truck: {
    main: '#5b6b3a', second: '#4a5530', parts: [
      box(2, 1.2, 1.6, 0, 0.4, 1.7, 'main'), box(1.8, 0.5, 0.1, 0, 1.0, 2.52, GLASS), box(2.1, 1.4, 3, 0, 0.5, -0.8, 'second'),
      rodX(0.4, 0.3, -1.05, 0.4, 1.7, DARK), rodX(0.4, 0.3, 1.05, 0.4, 1.7, DARK), rodX(0.4, 0.3, -1.05, 0.4, -1.4, DARK), rodX(0.4, 0.3, 1.05, 0.4, -1.4, DARK),
    ],
  },
  tank: {
    main: '#5b6b3a', second: '#3a3f2a', parts: [
      box(2.8, 0.9, 4.4, 0, 0.3, 0, 'main'), box(0.7, 0.8, 4.8, -1.55, 0, 0, 'second'), box(0.7, 0.8, 4.8, 1.55, 0, 0, 'second'),
      box(1.8, 0.7, 2, 0, 1.2, -0.2, 'main'), rodZ(0.12, 2.6, 0, 1.55, 2.1, 'second'),
    ],
  },
  plane: {
    main: '#8a9aa8', second: '#5d6b78', parts: [
      rodZ(0.4, 5, 0, 1, 0, 'main'), box(7, 0.12, 1.4, 0, 0.95, 0.4, 'second'), box(2.4, 0.1, 0.8, 0, 1.1, -2.2, 'second'), box(0.1, 1, 0.8, 0, 1.2, -2.2, 'second'),
      cone(0.4, 0.6, 0, 0.7, 2.8, DARK),
    ],
  },
  gun: {
    main: '#3a3a3e', second: WOOD, parts: [
      box(0.1, 0.14, 0.6, 0, 0.1, 0, 'main'), box(0.09, 0.18, 0.32, 0, 0.04, -0.42, 'second'), rodZ(0.025, 0.45, 0, 0.19, 0.5, 'main'),
      box(0.06, 0.2, 0.08, 0, -0.06, 0.08, 'main'),
    ],
  },
  medkit: { main: '#f0f0f0', second: '#d02a2a', parts: [box(0.6, 0.4, 0.4, 0, 0, 0, 'main'), box(0.4, 0.12, 0.02, 0, 0.14, 0.21, 'second'), box(0.12, 0.3, 0.02, 0, 0.05, 0.21, 'second')] },
  ammo: { main: '#4a5530', second: '#c8a040', parts: [box(0.6, 0.35, 0.3, 0, 0, 0, 'main'), box(0.62, 0.06, 0.32, 0, 0.29, 0, 'second')] },
};

export const MODEL_NAMES = Object.keys(MODELS);

/** Whether a look is a model ("model:soldier ..."). */
export const isModelLook = (s: string): boolean => /^\s*(?:model|gen)\s*:/i.test(s);
/** A generated model's look ("gen:tree:kind=pine"). */
export const isGenLook = (s: string): boolean => /^\s*gen\s*:/i.test(s);

/** The most parts a model of a program's own may have. */
export const MAX_MODEL_PARTS = 60;
/** The largest size or distance (world units) of a part of a program's own model. */
const MAX_PART_UNITS = 200;
const PART_SHAPES: Record<string, number> = { box: SHAPE.box, cube: SHAPE.box, sphere: SHAPE.sphere, ball: SHAPE.sphere, cylinder: SHAPE.cylinder, cyl: SHAPE.cylinder,
  cone: SHAPE.cone, pyramid: SHAPE.pyramid, wedge: SHAPE.wedge, ramp: SHAPE.wedge, dome: SHAPE.dome, capsule: SHAPE.capsule, pill: SHAPE.capsule,
  bevel: SHAPE.bevel };

/** How a part of a program's own model is written, for messages and the AI notes. */
export const MODEL_PART_HELP = 'A part is "shape W H D X Y Z [colour] [yaw=n] [pitch=n] [roll=n] [glow] [texture=name] [tile=n]": shape is box, sphere, cylinder,'
  + ' cone, pyramid, wedge (sloping down to the front), dome (a half sphere), capsule (round ends) or bevel (a box with cut edges); W x H x D its size; X, Z where its centre is and Y where its bottom is (0: on the ground); the colour main (the default), second,'
  + ' a name or #rrggbb. "main=red" and "second=#555" set the model\'s two colours.';

/** A model name a program may define: a letter, then letters, digits and _. */
export const isModelName = (name: string): boolean => /^[A-Za-z][A-Za-z0-9_]*$/.test(name);

/**
 * A model of a program's own from its parts (Game3DView.DefineModel): each text holds one part or more, separated by ";" or line
 * breaks. A message saying what is wrong instead, naming the part.
 */
export function parseModelParts(texts: readonly string[]): Def | string {
  const def: Def = { main: '#a0a0a0', second: '#606060', parts: [] };
  const items = texts.flatMap(t => t.split(/[;\r\n]+/)).map(t => t.trim()).filter(Boolean);
  let n = 0;
  for (const item of items) {
    const words = item.split(/\s+/);
    const head = /^(main|second|colou?r2?)\s*=\s*(.+)$/i.exec(item);
    if (head && words.length <= 3) {
      const value = head[2].trim();
      if (!parseColor(value)) return `"${value}" is not a colour (in "${item}").`;
      if (/^(main|colou?r)$/i.test(head[1])) def.main = value; else def.second = value;
      continue;
    }
    n++;
    const where = `part ${n} ("${item}")`;
    const kind = Object.hasOwn(PART_SHAPES, words[0].toLowerCase()) ? PART_SHAPES[words[0].toLowerCase()] : undefined;
    if (kind === undefined) return `${where} does not start with a shape. ${MODEL_PART_HELP}`;
    const nums = words.slice(1, 7).map(Number);
    if (nums.length < 6 || nums.some(v => !Number.isFinite(v))) return `${where} needs six numbers after the shape: W H D X Y Z. ${MODEL_PART_HELP}`;
    const [w, h, d, x, y, z] = nums;
    if (w <= 0 || h <= 0 || d <= 0) return `${where}: W, H and D must be above 0.`;
    if (nums.some(v => Math.abs(v) > MAX_PART_UNITS)) return `${where}: sizes and places are world units (think metres), at most ${MAX_PART_UNITS}.`;
    const part: ModelPart = { kind, w, h, d, x, y: y + h / 2, z, yaw: 0, pitch: 0, roll: 0, color: 'main' };
    for (const word of words.slice(7)) {
      const eq = word.indexOf('=');
      const key = eq < 0 ? word.toLowerCase() : word.slice(0, eq).toLowerCase(), value = eq < 0 ? '' : word.slice(eq + 1);
      if (eq < 0 && key === 'glow') part.glow = true;
      else if (eq < 0 && (key === 'main' || key === 'second')) part.color = key;
      else if (eq < 0) { if (!parseColor(word)) return `${where}: "${word}" is not a colour or a setting. ${MODEL_PART_HELP}`; part.color = word; }
      else if (key === 'yaw' || key === 'pitch' || key === 'roll') { const v = Number(value); if (!Number.isFinite(v)) return `${where}: ${key}= needs a number of degrees.`; part[key] = v; }
      else if (key === 'texture') { if (!isTextureName(value)) return `${where}: "${value}" is not a texture.`; part.texture = value; }
      else if (key === 'tile') { const v = Number(value); if (!(v >= 0)) return `${where}: tile= needs a number of 0 or more.`; part.tile = v; }
      else if (key === 'color' || key === 'colour') { if (!parseColor(value)) return `${where}: "${value}" is not a colour.`; part.color = value; }
      else return `${where}: ${key}= is not a setting of a part. ${MODEL_PART_HELP}`;
    }
    def.parts.push(part);
  }
  if (!def.parts.length) return `A model needs at least one part. ${MODEL_PART_HELP}`;
  if (def.parts.length > MAX_MODEL_PARTS) return `A model has at most ${MAX_MODEL_PARTS} parts (this one has ${def.parts.length}).`;
  return def;
}

/** The size of the box around a part as it is turned (yaw, pitch, roll). */
function turnedSize(p: ModelPart): [number, number, number] {
  if (!p.yaw && !p.pitch && !p.roll) return [p.w, p.h, p.d];
  const m = rotation(p.yaw, p.pitch, p.roll);
  const out: [number, number, number] = [0, 0, 0];
  for (let r = 0; r < 3; r++) out[r] = Math.abs(m[r * 3]) * p.w + Math.abs(m[r * 3 + 1]) * p.h + Math.abs(m[r * 3 + 2]) * p.d;
  return out;
}

/** A colour (#rrggbb) a little brighter or darker (`light`: a factor) and turned `hue` degrees around the colour wheel. */
function shade(color: string, light: number, hue: number): string {
  const c = parseColor(color);
  if (!c) return color;
  // a turn around the grey axis (a hue shift without a round trip through HSL)
  const a = hue * Math.PI / 180, cos = Math.cos(a), sin = Math.sin(a), k = 1 / 3, sq = Math.sqrt(k);
  const m = [cos + (1 - cos) * k, k * (1 - cos) - sq * sin, k * (1 - cos) + sq * sin,
    k * (1 - cos) + sq * sin, cos + k * (1 - cos), k * (1 - cos) - sq * sin,
    k * (1 - cos) - sq * sin, k * (1 - cos) + sq * sin, cos + k * (1 - cos)];
  const v = [0, 1, 2].map(i => Math.round(Math.min(255, Math.max(0, (m[i * 3] * c[0] + m[i * 3 + 1] * c[1] + m[i * 3 + 2] * c[2]) * light))));
  return `#${v.map(x => x.toString(16).padStart(2, '0')).join('')}`;
}

/** `def` varied by up to `vary` (0 to 1): the whole scaled, its height stretched, its colours a little lighter or darker and turned. */
function varied(def: Def, scale: number, main: string, second: string, vary: number, r: () => number): { def: Def; scale: number; main: string; second: string } {
  const pm = () => r() * 2 - 1;
  const k = 1 + pm() * vary, tall = 1 + pm() * vary / 2, light = 1 + pm() * vary / 2, hue = pm() * vary * 25;
  const parts = def.parts.map(p => ({ ...p, h: p.h * tall, y: p.y * tall,
    color: p.color === 'main' || p.color === 'second' ? p.color : shade(p.color, light, hue) }));
  return { def: { ...def, parts }, scale: scale * k, main: shade(main, light, hue), second: shade(second, light, hue) };
}

/** A program's own models, by name in lower case (Game3DView.DefineModel). */
export type CustomModels = ReadonlyMap<string, Def>;

/** How much a generated model varies when its look says nothing (vary=). */
export const GEN_VARY = 0.15;

/**
 * The model a look names, or a message saying what is wrong with it. `custom`: the program's own models, which come first.
 * "model:name" and "gen:kind" take color=, color2=, size=, seed= and vary= (and a generator its own settings); without seed= a
 * generator, and vary=, draw a seed from `random`, so each object comes out different.
 */
export function parseModel(spec: string, custom?: CustomModels, random: () => number = Math.random): Model | string {
  const parts = spec.trim().split(':').map(s => s.trim());
  const gen = isGenLook(spec);
  const name = (parts[1] ?? '').toLowerCase();
  let main = '', second = '', scale = 1, seed: number | null = null, vary = gen ? GEN_VARY : 0;
  const own: Record<string, string> = {};
  // settings are split by commas; a colon between them ("gen:tree:kind=palm:vary=0.3", a common slip) works too
  for (const item of parts.slice(2).join(',').split(',').map(s => s.trim()).filter(Boolean)) {
    const eq = item.indexOf('=');
    const key = eq < 0 ? 'color' : item.slice(0, eq).trim().toLowerCase(), value = eq < 0 ? item : item.slice(eq + 1).trim();
    if (key === 'color' || key === 'colour') { if (!parseColor(value)) return `"${value}" is not a colour (in "${spec.trim()}").`; main = value; }
    else if (key === 'color2' || key === 'colour2') { if (!parseColor(value)) return `"${value}" is not a colour (in "${spec.trim()}").`; second = value; }
    else if (key === 'size' || key === 'scale') { const n = Number(value); if (!(n > 0)) return `size= needs a number above 0 (in "${spec.trim()}").`; scale = n; }
    else if (key === 'seed') { const n = Number(value); if (!Number.isFinite(n)) return `seed= needs a number (in "${spec.trim()}").`; seed = Math.abs(Math.round(n)); }
    else if (key === 'vary') { const n = Number(value); if (!(n >= 0 && n <= 1)) return `vary= needs a number from 0 to 1 (in "${spec.trim()}").`; vary = n; }
    else if (gen) own[key] = value;
    else return `A model takes color=, color2=, size=, seed= and vary= (in "${spec.trim()}"), not ${key}=.`;
  }
  const s0 = seed ?? Math.floor(random() * 2147483647);
  let def: Def;
  // own keys only: "model:constructor" is not a model (an inherited Object member would be taken for one)
  const lib = Object.hasOwn(LIBRARY, name) ? LIBRARY[name] : undefined;
  if (gen && lib && !Object.hasOwn(GEN_KINDS, name)) {
    if (Object.keys(own).length) return `"gen:${name}" takes seed=, vary=, color=, color2= and size=, not ${Object.keys(own)[0]}=.`;
    def = lib.build(rng(s0));
  } else if (gen) {
    const made = generate(name, own, s0);
    if (typeof made === 'string') return made;
    def = made;
  } else {
    // a library model without seed= is always the same one (seed 1), as a ready-made model is
    const found = custom?.get(name) ?? (Object.hasOwn(MODELS, name) ? MODELS[name] : undefined) ?? lib?.build(rng(seed ?? 1));
    if (!found) {
      const mine = custom?.size ? ` The program's own models are ${[...custom.keys()].map(n => `"model:${n}"`).join(', ')}.` : '';
      return `"${spec.trim()}" is not a model.${mine} The ready-made models are ${MODEL_NAMES.map(n => `"model:${n}"`).join(', ')}; generated ones are ${GEN_NAMES.map(n => `"gen:${n}"`).join(', ')}; library ones are ${LIBRARY_NAMES.join(', ')}; Game3DView.DefineModel makes others.`;
    }
    def = found;
  }
  main ||= def.main; second ||= def.second;
  if (vary > 0) ({ def, scale, main, second } = varied(def, scale, main, second, vary, rng(s0 ^ 0x5bd1e995)));
  const rgb = (t: string): number => { const c = parseColor(t)!; return (c[0] << 16) | (c[1] << 8) | c[2]; };
  // the box around the parts, turned as they are
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const p of def.parts) {
    const [w, h, d] = turnedSize(p);
    x0 = Math.min(x0, p.x - w / 2); x1 = Math.max(x1, p.x + w / 2);
    y0 = Math.min(y0, p.y - h / 2); y1 = Math.max(y1, p.y + h / 2);
    z0 = Math.min(z0, p.z - d / 2); z1 = Math.max(z1, p.z + d / 2);
  }
  y0 = Math.min(y0, 0);
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2;
  return {
    w: x1 - x0, h: y1 - y0, d: z1 - z0, main: rgb(main), second: rgb(second), scale,
    parts: def.parts.map(p => ({
      ...p, x: p.x - cx, y: p.y - cy, z: p.z - cz,
      role: p.color === 'main' ? 'main' as const : p.color === 'second' ? 'second' as const : 'fixed' as const,
      color: p.color === 'main' ? rgb(main) : p.color === 'second' ? rgb(second) : rgb(p.color),
    })),
  };
}
