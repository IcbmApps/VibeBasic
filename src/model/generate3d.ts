// Generated models for Game3DView: "gen:tree", "gen:house:floors=2,roof=gable", "gen:creature:legs=6,wings=on". A small local AI
// model writes one short look and gets a varied low-poly model, instead of working out a dozen part positions by hand: a loop of
// AddObject "gen:tree" makes a forest where no two trees are the same. Each generator builds the same Def that DefineModel makes
// (models3d.ts), from a seed (the look's seed=, else a new one each time), so the run session adds it like any other model.
//
// The look stays PlayStation 1: the parts are boxes, spheres, cylinders, cones, pyramids and the low-poly wedge, dome, capsule and
// bevel; a model has 8 to 40 of them. Models stand on Y = 0 and face +Z, as the ready-made ones do.

import { SHAPE } from './game3d';
import type { Def, ModelPart } from './models3d';

/** A seeded random number generator (mulberry32): numbers in [0, 1). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The generators, their kinds and their own settings (for messages, the AI notes and the checks). */
export const GEN_KINDS: Readonly<Record<string, { kinds?: readonly string[]; settings: readonly string[] }>> = {
  tree: { kinds: ['pine', 'oak', 'palm', 'dead', 'birch'], settings: ['kind', 'height'] },
  rock: { kinds: ['boulder', 'flat', 'pile', 'crystal'], settings: ['kind'] },
  plant: { kinds: ['bush', 'grass', 'flower', 'mushroom', 'cactus'], settings: ['kind'] },
  house: { settings: ['floors', 'width', 'depth', 'roof', 'chimney', 'porch', 'windows'] },
  creature: { settings: ['legs', 'neck', 'tail', 'wings', 'horns', 'eyes'] },
  vehicle: { kinds: ['car', 'truck', 'cart', 'buggy', 'hover'], settings: ['kind', 'wheels'] },
};
export const GEN_NAMES = Object.keys(GEN_KINDS);
const ROOFS = ['gable', 'flat', 'hip', 'dome'];

type Color = 'main' | 'second' | string;
export type Extra = Partial<Pick<ModelPart, 'yaw' | 'pitch' | 'roll' | 'glow' | 'texture' | 'tile'>>;
const DEG = Math.PI / 180;

/** A part with its centre at (x, y, z). */
export const at = (kind: number, w: number, h: number, d: number, x: number, y: number, z: number, color: Color, more: Extra = {}): ModelPart =>
  ({ kind, w, h, d, x, y, z, yaw: 0, pitch: 0, roll: 0, color, ...more });
/** A part standing on `bottom`. */
export const on = (kind: number, w: number, h: number, d: number, x: number, bottom: number, z: number, color: Color, more: Extra = {}): ModelPart =>
  at(kind, w, h, d, x, bottom + h / 2, z, color, more);
/** A long part (capsule, cylinder, cone ...) of radius r and length len from a base point, leaning `tilt` degrees from straight up
 *  toward the direction `toward` (degrees, 0: +Z, 90: +X). */
export function limb(kind: number, r: number, len: number, x: number, y: number, z: number, toward: number, tilt: number, color: Color, more: Extra = {}): ModelPart {
  const dx = Math.sin(tilt * DEG) * Math.sin(toward * DEG), dy = Math.cos(tilt * DEG), dz = Math.sin(tilt * DEG) * Math.cos(toward * DEG);
  return at(kind, r * 2, len, r * 2, x + dx * len / 2, y + dy * len / 2, z + dz * len / 2, color, { yaw: toward, pitch: -tilt, ...more });
}
/** A flat piece (leaf, wing, fin) of w x thickness x len reaching out from a point toward `toward`, `pitch` degrees up (down: below 0). */
export function blade(w: number, t: number, len: number, x: number, y: number, z: number, toward: number, pitch: number, color: Color, more: Extra = {}): ModelPart {
  const dx = Math.sin(toward * DEG) * Math.cos(pitch * DEG), dy = Math.sin(pitch * DEG), dz = Math.cos(toward * DEG) * Math.cos(pitch * DEG);
  return at(SHAPE.box, w, t, len, x + dx * len / 2, y + dy * len / 2, z + dz * len / 2, color, { yaw: toward, pitch, ...more });
}
/** A wheel: a cylinder lying along X, centred at (x, y, z). */
export const wheel = (r: number, width: number, x: number, y: number, z: number, color: Color): ModelPart =>
  at(SHAPE.cylinder, r * 2, width, r * 2, x, y, z, color, { roll: 90 });

/** The settings a generator reads, with the checks and the random draws. */
class Settings {
  constructor(private readonly s: Readonly<Record<string, string>>, readonly r: () => number) {}
  /** A number from `lo` to `hi` (the setting clamped into it, else a random one between `dlo` and `dhi`). */
  num(key: string, lo: number, hi: number, dlo: number, dhi: number): number {
    const v = this.s[key];
    if (v !== undefined && v !== '') { const n = Number(v); if (Number.isFinite(n)) return Math.min(hi, Math.max(lo, n)); }
    return dlo + this.r() * (dhi - dlo);
  }
  /** A yes / no setting (on, off, yes, no, true, false, 1, 0), else random with chance `p`. */
  flag(key: string, p: number): boolean {
    const v = (this.s[key] ?? '').toLowerCase();
    if (/^(on|yes|true|1)$/.test(v)) return true;
    if (/^(off|no|false|0|none)$/.test(v)) return false;
    return this.r() < p;
  }
  /** One of `list` (the setting, else a random one). */
  pick(key: string, list: readonly string[]): string { return (this.s[key] ?? '').toLowerCase() || list[Math.floor(this.r() * list.length)]; }
  /** A random number between a and b. */
  between(a: number, b: number): number { return a + this.r() * (b - a); }
}

/**
 * The model generator `kind` builds from `settings` (its own, as GEN_KINDS lists them) and `seed`: a Def, or a message saying what is
 * wrong (an unknown kind or setting value). The same seed gives the same model.
 */
export function generate(kind: string, settings: Readonly<Record<string, string>>, seed: number): Def | string {
  const g = Object.hasOwn(GEN_KINDS, kind.toLowerCase()) ? GEN_KINDS[kind.toLowerCase()] : undefined;
  if (!g) return `"gen:${kind}" is not a generator. The generators are ${GEN_NAMES.map(n => `"gen:${n}"`).join(', ')}.`;
  for (const key of Object.keys(settings)) {
    if (!g.settings.includes(key)) return `"gen:${kind}" takes ${g.settings.map(x => `${x}=`).join(', ')} (and seed=, vary=, color=, color2=, size=), not ${key}=.`;
  }
  const s = new Settings(settings, rng(seed));
  if (g.kinds) {
    const k = (settings.kind ?? '').toLowerCase();
    if (k && !g.kinds.includes(k)) return `"${k}" is not a kind of gen:${kind}: use kind=${g.kinds.join(', kind=')}.`;
  }
  if (kind === 'house' && settings.roof && !ROOFS.includes(settings.roof.toLowerCase())) return `"${settings.roof}" is not a roof: use roof=${ROOFS.join(', roof=')}.`;
  if (kind === 'creature' && settings.neck && !/^(short|long|none)$/i.test(settings.neck)) return 'neck= is short, long or none.';
  switch (kind.toLowerCase()) {
    case 'tree': return tree(s);
    case 'rock': return rock(s);
    case 'plant': return plant(s);
    case 'house': return house(s);
    case 'creature': return creature(s);
    default: return vehicle(s);
  }
}

// --- the generators ---------------------------------------------------------------------------------------------------------

const BARK = '#6b4a2b', LEAF = '#3f8f3a';

function tree(s: Settings): Def {
  const kind = s.pick('kind', GEN_KINDS.tree.kinds!);
  const parts: ModelPart[] = [];
  switch (kind) {
    case 'pine': {
      const H = s.num('height', 1, 30, 3.5, 7);
      const trunk = H * 0.2, layers = 3 + Math.floor(s.r() * 3);
      parts.push(on(SHAPE.cylinder, H * 0.06, trunk + H * 0.1, H * 0.06, 0, 0, 0, 'second'));
      for (let i = 0; i < layers; i++) {
        const f = i / layers, r = H * (0.32 - f * 0.22) * s.between(0.9, 1.1), h = H * 0.8 / layers * 1.6;
        parts.push(on(SHAPE.cone, r * 2, h, r * 2, s.between(-0.05, 0.05) * H, trunk + f * (H - trunk - h * 0.6), s.between(-0.05, 0.05) * H, 'main', { yaw: s.between(0, 360) }));
      }
      return { main: '#2f6b3a', second: BARK, parts };
    }
    case 'palm': {
      const H = s.num('height', 1, 30, 4, 7);
      const segs = 5, lean = s.between(8, 22), toward = s.between(0, 360);
      let x = 0, y = 0, z = 0;
      for (let i = 0; i < segs; i++) {
        const len = H / segs, tilt = lean * (i + 1) / segs;
        parts.push(limb(SHAPE.cylinder, H * 0.045 * (1 - i * 0.08), len * 1.05, x, y, z, toward, tilt, 'second'));
        x += Math.sin(tilt * DEG) * Math.sin(toward * DEG) * len; y += Math.cos(tilt * DEG) * len; z += Math.sin(tilt * DEG) * Math.cos(toward * DEG) * len;
      }
      const fronds = 6 + Math.floor(s.r() * 3);
      for (let i = 0; i < fronds; i++) parts.push(blade(H * 0.12, 0.04, H * s.between(0.32, 0.42), x, y, z, i * 360 / fronds + s.between(-10, 10), s.between(-35, -10), 'main'));
      parts.push(at(SHAPE.sphere, H * 0.09, H * 0.09, H * 0.09, x, y - H * 0.04, z, '#5a3a20'));
      return { main: '#4f9a3a', second: '#8a6a44', parts };
    }
    case 'dead': {
      const H = s.num('height', 1, 30, 3, 6);
      parts.push(on(SHAPE.cylinder, H * 0.08, H * 0.7, H * 0.08, 0, 0, 0, 'main'));
      const branches = 3 + Math.floor(s.r() * 4);
      for (let i = 0; i < branches; i++) {
        const y = H * s.between(0.35, 0.7), toward = s.between(0, 360), len = H * s.between(0.25, 0.45);
        const b = limb(SHAPE.capsule, H * 0.025, len, 0, y, 0, toward, s.between(30, 65), 'main');
        parts.push(b);
        if (s.r() < 0.6) {   // a twig off the end
          const tip = [b.x + Math.sin(toward * DEG) * len * 0.3, b.y + len * 0.35, b.z + Math.cos(toward * DEG) * len * 0.3];
          parts.push(limb(SHAPE.capsule, H * 0.015, len * 0.5, tip[0], tip[1], tip[2], toward + s.between(-50, 50), s.between(10, 40), 'main'));
        }
      }
      return { main: '#5d5348', second: '#4a4038', parts };
    }
    case 'birch': {
      const H = s.num('height', 1, 30, 4, 7);
      parts.push(on(SHAPE.cylinder, H * 0.05, H * 0.75, H * 0.05, 0, 0, 0, 'second'));
      for (let i = 0; i < 3; i++) parts.push(on(SHAPE.cylinder, H * 0.052, H * 0.02, H * 0.052, 0, H * s.between(0.1, 0.6), 0, '#2a2a2a'));
      const blobs = 2 + Math.floor(s.r() * 3);
      for (let i = 0; i < blobs; i++) {
        const r = H * s.between(0.13, 0.2);
        parts.push(at(SHAPE.sphere, r * 2, r * 2.3, r * 2, s.between(-0.12, 0.12) * H, H * s.between(0.68, 0.88), s.between(-0.12, 0.12) * H, 'main'));
      }
      return { main: '#7fb04a', second: '#e8e4d8', parts };
    }
    default: {   // oak: a short thick trunk, a couple of branches and a wide crown of a few blobs
      const H = s.num('height', 1, 30, 3.5, 6);
      parts.push(on(SHAPE.cylinder, H * 0.11, H * 0.5, H * 0.11, 0, 0, 0, 'second'));
      for (let i = 0; i < 2; i++) parts.push(limb(SHAPE.capsule, H * 0.04, H * 0.3, 0, H * 0.4, 0, s.between(0, 360), s.between(35, 55), 'second'));
      const blobs = 3 + Math.floor(s.r() * 3);
      for (let i = 0; i < blobs; i++) {
        const a = i / blobs * 360 + s.between(0, 40), d = i ? H * s.between(0.15, 0.28) : 0, r = H * (i ? s.between(0.2, 0.28) : 0.32);
        parts.push(at(SHAPE.sphere, r * 2, r * 1.7, r * 2, Math.sin(a * DEG) * d, H * (i ? s.between(0.62, 0.8) : 0.75), Math.cos(a * DEG) * d, 'main'));
      }
      return { main: LEAF, second: BARK, parts };
    }
  }
}

function rock(s: Settings): Def {
  const kind = s.pick('kind', GEN_KINDS.rock.kinds!);
  const parts: ModelPart[] = [];
  const turn = (): Extra => ({ yaw: s.between(0, 360), pitch: s.between(-12, 12), roll: s.between(-12, 12) });
  switch (kind) {
    case 'flat': {
      parts.push(on(SHAPE.bevel, s.between(1.6, 2.4), s.between(0.3, 0.5), s.between(1.3, 2), 0, 0, 0, 'main', { yaw: s.between(0, 360) }));
      if (s.r() < 0.7) parts.push(on(SHAPE.bevel, s.between(0.6, 0.9), s.between(0.2, 0.35), s.between(0.5, 0.8), s.between(-0.5, 0.5), 0.3, s.between(-0.4, 0.4), 'second', turn()));
      return { main: '#8a867c', second: '#76726a', parts };
    }
    case 'pile': {
      const n = 4 + Math.floor(s.r() * 4);
      for (let i = 0; i < n; i++) {
        const sz = s.between(0.3, 0.6), a = s.between(0, 360), d = s.between(0, 0.7);
        parts.push(on(i % 3 === 2 ? SHAPE.sphere : SHAPE.bevel, sz, sz * s.between(0.6, 0.9), sz, Math.sin(a * DEG) * d, i > n / 2 ? sz * 0.4 : 0, Math.cos(a * DEG) * d, i % 2 ? 'second' : 'main', turn()));
      }
      return { main: '#7d7a72', second: '#68655e', parts };
    }
    case 'crystal': {
      parts.push(on(SHAPE.bevel, 1.1, 0.35, 1, 0, 0, 0, 'second', { yaw: s.between(0, 360) }));
      const n = 3 + Math.floor(s.r() * 4);
      for (let i = 0; i < n; i++) {
        const w = s.between(0.18, 0.32), h = s.between(0.7, 1.6) * (i ? 0.8 : 1.2), a = s.between(0, 360), d = i ? s.between(0.15, 0.4) : 0;
        parts.push(limb(SHAPE.pyramid, w, h, Math.sin(a * DEG) * d, 0.2, Math.cos(a * DEG) * d, a, i ? s.between(10, 35) : s.between(0, 8), 'main', { glow: true }));
      }
      return { main: '#7fd8f0', second: '#5a5660', parts };
    }
    default: {   // boulder: one big cut stone, leaning, with one or two smaller ones
      const w = s.between(1.1, 1.8);
      parts.push(on(SHAPE.bevel, w, w * s.between(0.6, 0.9), w * s.between(0.8, 1.1), 0, 0, 0, 'main', turn()));
      const more = 1 + Math.floor(s.r() * 2);
      for (let i = 0; i < more; i++) {
        const sz = w * s.between(0.35, 0.55), a = s.between(0, 360);
        parts.push(on(SHAPE.bevel, sz, sz * 0.8, sz, Math.sin(a * DEG) * w * 0.6, 0, Math.cos(a * DEG) * w * 0.6, 'second', turn()));
      }
      return { main: '#86827a', second: '#6e6a62', parts };
    }
  }
}

function plant(s: Settings): Def {
  const kind = s.pick('kind', GEN_KINDS.plant.kinds!);
  const parts: ModelPart[] = [];
  switch (kind) {
    case 'grass': {
      const n = 6 + Math.floor(s.r() * 5);
      for (let i = 0; i < n; i++) {
        const a = s.between(0, 360), d = s.between(0, 0.25);
        parts.push(limb(SHAPE.cone, s.between(0.03, 0.05), s.between(0.35, 0.7), Math.sin(a * DEG) * d, 0, Math.cos(a * DEG) * d, a, s.between(5, 30), i % 3 ? 'main' : 'second'));
      }
      return { main: '#5aa03a', second: '#8ab040', parts };
    }
    case 'flower': {
      const n = 1 + Math.floor(s.r() * 3);
      for (let f = 0; f < n; f++) {
        const a = s.between(0, 360), d = f ? s.between(0.15, 0.3) : 0, x = Math.sin(a * DEG) * d, z = Math.cos(a * DEG) * d, h = s.between(0.35, 0.6);
        parts.push(on(SHAPE.cylinder, 0.03, h, 0.03, x, 0, z, '#3f8f3a'));
        parts.push(blade(0.1, 0.02, 0.16, x, h * 0.4, z, s.between(0, 360), 20, '#4f9a3a'));
        const petals = 5;
        for (let i = 0; i < petals; i++) { const pa = i * 360 / petals; parts.push(at(SHAPE.sphere, 0.1, 0.04, 0.1, x + Math.sin(pa * DEG) * 0.07, h, z + Math.cos(pa * DEG) * 0.07, 'main')); }
        parts.push(at(SHAPE.sphere, 0.07, 0.06, 0.07, x, h + 0.01, z, 'second'));
      }
      return { main: ['#e04060', '#f0d040', '#9060e0', '#f08030', '#ffffff'][Math.floor(s.r() * 5)], second: '#f0c020', parts };
    }
    case 'mushroom': {
      const n = 1 + Math.floor(s.r() * 3);
      for (let m = 0; m < n; m++) {
        const k = m ? s.between(0.4, 0.7) : 1, a = s.between(0, 360), d = m ? s.between(0.25, 0.45) : 0, x = Math.sin(a * DEG) * d, z = Math.cos(a * DEG) * d;
        parts.push(on(SHAPE.cylinder, 0.18 * k, 0.45 * k, 0.18 * k, x, 0, z, 'second'));
        parts.push(on(SHAPE.dome, 0.6 * k, 0.3 * k, 0.6 * k, x, 0.42 * k, z, 'main'));
        if (!m) for (let i = 0; i < 3; i++) { const da = s.between(0, 360); parts.push(at(SHAPE.sphere, 0.07, 0.05, 0.07, x + Math.sin(da * DEG) * 0.16, 0.66, z + Math.cos(da * DEG) * 0.16, '#ffffff')); }
      }
      return { main: '#c8302a', second: '#efe6d0', parts };
    }
    case 'cactus': {
      const H = s.between(1.2, 2.2);
      parts.push(on(SHAPE.capsule, 0.36, H, 0.36, 0, 0, 0, 'main'));
      const arms = 1 + Math.floor(s.r() * 2);
      for (let i = 0; i < arms; i++) {
        const side = i ? -1 : (s.r() < 0.5 ? 1 : -1), y = H * s.between(0.35, 0.55), up = H * s.between(0.25, 0.4);
        parts.push(at(SHAPE.capsule, 0.22, 0.5, 0.22, side * 0.3, y, 0, 'main', { roll: 90 }));
        parts.push(on(SHAPE.capsule, 0.22, up, 0.22, side * 0.52, y - 0.1, 0, 'main'));
      }
      if (s.r() < 0.5) parts.push(at(SHAPE.sphere, 0.12, 0.1, 0.12, 0, H, 0, 'second'));
      return { main: '#4f8a3a', second: '#e05080', parts };
    }
    default: {   // bush
      const n = 3 + Math.floor(s.r() * 3);
      for (let i = 0; i < n; i++) {
        const a = i / n * 360 + s.between(0, 50), d = i ? s.between(0.25, 0.45) : 0, r = s.between(0.35, 0.55) * (i ? 0.85 : 1);
        parts.push(on(SHAPE.dome, r * 2, r * 1.4, r * 2, Math.sin(a * DEG) * d, i ? 0 : 0.05, Math.cos(a * DEG) * d, i % 2 ? 'second' : 'main'));
      }
      return { main: '#4a8f3a', second: '#3a7a30', parts };
    }
  }
}

const GLASS = '#9ec7e0', DARK = '#26262a', DOOR = '#5a3a20';

function house(s: Settings): Def {
  const floors = Math.round(s.num('floors', 1, 5, 1, 2.6));
  const W = s.num('width', 2.5, 20, 3.5, 6), D = s.num('depth', 2.5, 20, 3.5, 5.5);
  const roof = s.pick('roof', s.r() < 0.6 ? ['gable'] : ROOFS);
  const fh = 2.5, H = floors * fh, rh = Math.min(W, D) * s.between(0.3, 0.45);
  const parts: ModelPart[] = [on(SHAPE.box, W, H, D, 0, 0, 0, 'main')];
  // the roof
  if (roof === 'gable') {
    parts.push(on(SHAPE.wedge, W + 0.4, rh, D / 2 + 0.2, 0, H, D / 4 + 0.1, 'second'));
    parts.push(on(SHAPE.wedge, W + 0.4, rh, D / 2 + 0.2, 0, H, -D / 4 - 0.1, 'second', { yaw: 180 }));
  } else if (roof === 'hip') parts.push(on(SHAPE.pyramid, W + 0.4, rh, D + 0.4, 0, H, 0, 'second'));
  else if (roof === 'dome') parts.push(on(SHAPE.dome, Math.min(W, D), rh * 1.2, Math.min(W, D), 0, H, 0, 'second'));
  else {
    parts.push(on(SHAPE.box, W + 0.2, 0.2, D + 0.2, 0, H, 0, 'second'));
    parts.push(on(SHAPE.box, W + 0.2, 0.35, 0.15, 0, H + 0.2, D / 2 + 0.03, 'second'), on(SHAPE.box, W + 0.2, 0.35, 0.15, 0, H + 0.2, -D / 2 - 0.03, 'second'));
  }
  if (s.flag('chimney', 0.5) && roof !== 'dome') parts.push(on(SHAPE.box, 0.5, rh + 0.6, 0.5, W * s.between(-0.3, 0.3), H, -D * 0.15, '#8a4a3a'));
  // the door, and windows on each floor in front and on the sides
  const doorX = W * s.between(-0.2, 0.2);
  parts.push(on(SHAPE.box, 0.9, 1.9, 0.1, doorX, 0, D / 2 + 0.02, DOOR));
  if (s.flag('windows', 1)) {
    const across = W > 5 ? 3 : 2;
    for (let f = 0; f < floors; f++) {
      for (let i = 0; i < across; i++) {
        const x = -W / 2 + W * (i + 0.5) / across;
        if (f === 0 && Math.abs(x - doorX) < 0.9) continue;
        parts.push(on(SHAPE.box, 0.75, 0.75, 0.08, x, f * fh + 1.05, D / 2 + 0.02, GLASS));
      }
      parts.push(on(SHAPE.box, 0.08, 0.75, 0.75, W / 2 + 0.02, f * fh + 1.05, 0, GLASS), on(SHAPE.box, 0.08, 0.75, 0.75, -W / 2 - 0.02, f * fh + 1.05, 0, GLASS));
    }
  }
  if (s.flag('porch', 0.35)) {
    parts.push(on(SHAPE.box, 2, 0.15, 1.2, doorX, 0, D / 2 + 0.6, '#8a6a44'));
    parts.push(on(SHAPE.box, 0.12, 2.2, 0.12, doorX - 0.9, 0.15, D / 2 + 1.1, '#8a6a44'), on(SHAPE.box, 0.12, 2.2, 0.12, doorX + 0.9, 0.15, D / 2 + 1.1, '#8a6a44'));
    parts.push(on(SHAPE.wedge, 2.2, 0.35, 1.3, doorX, 2.35, D / 2 + 0.65, 'second'));
  }
  const walls = ['#c8b48c', '#d8d0c0', '#b06a4a', '#e0d8a8', '#9aa0a8', '#c89878'], roofs = ['#8b3a2a', '#4a4a50', '#6b4a2b', '#3a5a7a'];
  return { main: walls[Math.floor(s.r() * walls.length)], second: roofs[Math.floor(s.r() * roofs.length)], parts };
}

function creature(s: Settings): Def {
  const legsText = s.pick('legs', ['4', '4', '2', '6', '0']);
  const legs = [0, 2, 4, 6].includes(Number(legsText)) ? Number(legsText) : 4;
  const parts: ModelPart[] = [];
  const eyes = Math.round(s.num('eyes', 0, 4, 1.5, 2.5));
  const neckKind = s.pick('neck', ['short', 'short', 'long']);
  const eye = (x: number, y: number, z: number, r: number) => parts.push(at(SHAPE.sphere, r, r, r, x, y, z, '#f0f040', { glow: true }));
  const eyesOn = (hx: number, hy: number, hz: number, hr: number) => {
    for (let i = 0; i < eyes; i++) { const x = eyes === 1 ? 0 : (i / (eyes - 1) - 0.5) * hr * 1.1; eye(hx + x, hy + hr * 0.2, hz + hr * 0.45, hr * 0.28); }
  };
  const horns = (hx: number, hy: number, hz: number, hr: number) => {
    if (!s.flag('horns', 0.35)) return;
    parts.push(limb(SHAPE.cone, hr * 0.15, hr * 0.9, hx - hr * 0.3, hy + hr * 0.3, hz, -90, 25, '#e8e0c8'));
    parts.push(limb(SHAPE.cone, hr * 0.15, hr * 0.9, hx + hr * 0.3, hy + hr * 0.3, hz, 90, 25, '#e8e0c8'));
  };
  const wings = (y: number, z: number, span: number) => {
    if (!s.flag('wings', 0.25)) return;
    parts.push(blade(span * 0.45, 0.05, span, -0.15, y, z, -90, 25, 'second'), blade(span * 0.45, 0.05, span, 0.15, y, z, 90, 25, 'second'));
  };
  if (legs === 0) {   // a crawler: a row of segments getting smaller toward the tail, the head in front
    const n = 4 + Math.floor(s.r() * 3), r = s.between(0.35, 0.55);
    for (let i = 0; i < n; i++) { const k = 1 - i / (n + 1); parts.push(at(SHAPE.sphere, r * 2 * k, r * 1.6 * k, r * 2 * k, Math.sin(i * 0.9) * r * 0.3, r * 0.8 * k, -i * r * 1.3 * k, i % 2 ? 'second' : 'main')); }
    const hr = r * 1.1;
    parts.push(at(SHAPE.bevel, hr * 2, hr * 1.6, hr * 1.8, 0, hr * 0.85, hr * 1.1, 'main'));
    eyesOn(0, hr * 0.85, hr * 1.5, hr); horns(0, hr * 0.85, hr * 1.1, hr);
    return { main: '#7a9a3a', second: '#5a7a2a', parts };
  }
  if (legs === 2) {   // a biped: legs, an upright body, arms, a head
    const H = s.between(1.4, 2.4), bw = H * s.between(0.25, 0.4);
    const legLen = H * 0.42, hip = legLen;
    parts.push(on(SHAPE.capsule, bw * 0.35, legLen, bw * 0.35, -bw * 0.28, 0, 0, 'second'), on(SHAPE.capsule, bw * 0.35, legLen, bw * 0.35, bw * 0.28, 0, 0, 'second'));
    parts.push(on(SHAPE.capsule, bw, H * 0.38, bw * 0.8, 0, hip - 0.05, 0, 'main', { pitch: s.between(-12, 0) }));
    const shoulder = hip + H * 0.3;
    for (const side of [-1, 1]) parts.push(limb(SHAPE.capsule, bw * 0.15, H * 0.32, side * bw * 0.55, shoulder, 0, side * 90, 160, 'main'));
    const hr = H * 0.13;
    parts.push(at(neckKind === 'long' ? SHAPE.sphere : SHAPE.bevel, hr * 2, hr * 2, hr * 2, 0, shoulder + hr * (neckKind === 'long' ? 2 : 1.1), hr * 0.3, 'main'));
    eyesOn(0, shoulder + hr * 1.1, hr * 0.3, hr); horns(0, shoulder + hr * 1.1, hr * 0.3, hr);
    wings(shoulder - 0.1, -bw * 0.4, H * 0.7);
    if (s.flag('tail', 0.4)) parts.push(limb(SHAPE.capsule, bw * 0.14, H * 0.5, 0, hip, -bw * 0.3, 180, 115, 'second'));
    return { main: ['#7a5a9a', '#9a4a3a', '#4a7a9a', '#6a8a4a'][Math.floor(s.r() * 4)], second: '#4a3a5a', parts };
  }
  // four or six legs: a body lying along Z, legs under it, a neck and a head in front, a tail behind
  const L = s.between(1.2, 2.4), bh = L * s.between(0.35, 0.5), legLen = L * s.between(0.3, 0.55);
  const bodyY = legLen + bh * 0.4;
  parts.push(at(s.r() < 0.5 ? SHAPE.capsule : SHAPE.bevel, bh, L, bh * 1.1, 0, bodyY, 0, 'main', { pitch: 90 }));
  const rows = legs / 2;
  for (let i = 0; i < rows; i++) {
    const z = rows === 1 ? 0 : L * 0.35 - i * L * 0.7 / (rows - 1);
    for (const side of [-1, 1]) parts.push(on(SHAPE.capsule, bh * 0.22, legLen + bh * 0.2, bh * 0.22, side * bh * 0.38, 0, z, 'second'));
  }
  const hr = bh * s.between(0.4, 0.55);
  let hx = 0, hy = bodyY + bh * 0.2, hz = L * 0.5;
  if (neckKind !== 'none') {
    const len = neckKind === 'long' ? L * 0.6 : L * 0.2, tilt = neckKind === 'long' ? 35 : 55;
    parts.push(limb(SHAPE.capsule, bh * 0.18, len, 0, hy, hz - 0.1, 0, tilt, 'main'));
    hy += Math.cos(tilt * DEG) * len; hz += Math.sin(tilt * DEG) * len;
  }
  parts.push(at(SHAPE.bevel, hr * 1.7, hr * 1.5, hr * 2, hx, hy, hz, 'main'));
  if (s.r() < 0.5) parts.push(at(SHAPE.wedge, hr * 1.2, hr * 0.7, hr * 1.1, hx, hy - hr * 0.3, hz + hr * 1.2, 'second'));   // a snout
  eyesOn(hx, hy, hz + hr * 0.3, hr); horns(hx, hy, hz, hr);
  if (s.flag('tail', 0.7)) parts.push(limb(SHAPE.capsule, bh * 0.12, L * s.between(0.4, 0.8), 0, bodyY, -L * 0.45, 180, s.between(100, 130), 'second'));
  wings(bodyY + bh * 0.4, 0, L * 0.9);
  hx = 0;
  return { main: ['#8a6a4a', '#6a7a5a', '#9a8a6a', '#5a5a6a', '#a05a3a'][Math.floor(s.r() * 5)], second: '#4a3a2a', parts };
}

function vehicle(s: Settings): Def {
  const kind = s.pick('kind', GEN_KINDS.vehicle.kinds!);
  const parts: ModelPart[] = [];
  const wheelsAt = (n: number, r: number, halfW: number, front: number, back: number) => {
    const per = Math.max(1, Math.round(n / 2));
    for (let i = 0; i < per; i++) {
      const z = per === 1 ? (front + back) / 2 : front - i * (front - back) / (per - 1);
      parts.push(wheel(r, r * 0.7, -halfW, r, z, DARK), wheel(r, r * 0.7, halfW, r, z, DARK));
    }
  };
  const lights = (y: number, z: number, x: number) => parts.push(on(SHAPE.box, 0.25, 0.15, 0.06, -x, y, z, '#fff0b0', { glow: true }), on(SHAPE.box, 0.25, 0.15, 0.06, x, y, z, '#fff0b0', { glow: true }));
  switch (kind) {
    case 'truck': {
      const L = s.between(5, 7), W = 2.2;
      parts.push(on(SHAPE.bevel, W, 1.6, 1.8, 0, 0.6, L / 2 - 0.9, 'main'), on(SHAPE.box, W * 0.9, 0.6, 0.08, 0, 1.4, L / 2 + 0.01, GLASS));
      parts.push(on(SHAPE.box, W + 0.1, s.between(1.4, 2), L - 2, 0, 0.7, -0.9, 'second'));
      wheelsAt(Math.round(s.num('wheels', 4, 10, 6, 6)), 0.45, W / 2, L / 2 - 1, -L / 2 + 0.7);
      lights(0.9, L / 2, W * 0.35);
      return { main: '#c8a030', second: '#7a7a80', parts };
    }
    case 'cart': {
      parts.push(on(SHAPE.box, 1.6, 0.6, 2, 0, 0.6, 0, 'main'), on(SHAPE.box, 1.7, 0.1, 2.1, 0, 0.55, 0, 'second'));
      const n = Math.round(s.num('wheels', 2, 4, 2, 2));
      if (n >= 4) wheelsAt(4, 0.45, 0.9, 0.7, -0.7);
      else parts.push(wheel(0.55, 0.15, -0.9, 0.55, 0, 'second'), wheel(0.55, 0.15, 0.9, 0.55, 0, 'second'));
      parts.push(blade(0.08, 0.08, 1.6, -0.5, 0.75, 1, 0, -12, 'second'), blade(0.08, 0.08, 1.6, 0.5, 0.75, 1, 0, -12, 'second'));
      return { main: '#8a6a44', second: '#5a4028', parts };
    }
    case 'buggy': {
      parts.push(on(SHAPE.wedge, 1.6, 0.5, 2.8, 0, 0.5, 0, 'main', { yaw: 180 }));
      parts.push(on(SHAPE.box, 0.6, 0.5, 0.6, 0, 0.9, -0.3, DARK));
      for (const x of [-0.7, 0.7]) for (const z of [-0.8, 0.5]) parts.push(on(SHAPE.box, 0.08, 1.1, 0.08, x, 0.9, z, 'second'));
      parts.push(on(SHAPE.box, 1.5, 0.08, 1.4, 0, 2, -0.15, 'second'));
      wheelsAt(Math.round(s.num('wheels', 4, 6, 4, 4)), 0.55, 1, 1, -1);
      return { main: '#e07a20', second: '#3a3a3e', parts };
    }
    case 'hover': {
      parts.push(on(SHAPE.wedge, 2, 0.7, 2, 0, 0.5, 1.2, 'main'), on(SHAPE.bevel, 2, 0.7, 2.4, 0, 0.5, -1, 'main'));
      parts.push(on(SHAPE.dome, 1.2, 0.6, 1.4, 0, 1.2, -0.5, GLASS));
      for (const x of [-0.7, 0.7]) for (const z of [-1.4, 0.8]) parts.push(on(SHAPE.cylinder, 0.6, 0.15, 0.6, x, 0.3, z, '#60e0ff', { glow: true }));
      parts.push(on(SHAPE.wedge, 0.1, 0.8, 0.9, 0, 1.2, -1.8, 'second', { yaw: 180 }));
      return { main: '#c0c8d0', second: '#3a5a8a', parts };
    }
    default: {   // car
      const L = s.between(3.6, 4.6), W = 1.8, r = 0.36;
      parts.push(on(SHAPE.bevel, W, 0.65, L, 0, r * 0.7, 0, 'main'));
      parts.push(on(SHAPE.bevel, W * 0.85, 0.55, L * s.between(0.4, 0.55), 0, r * 0.7 + 0.6, -L * 0.08, 'second'));
      wheelsAt(Math.round(s.num('wheels', 3, 8, 4, 4)), r, W / 2 + 0.02, L * 0.32, -L * 0.32);
      lights(r * 0.7 + 0.3, L / 2, W * 0.32);
      const paints = ['#c8302a', '#2a5ac8', '#e0c020', '#30a050', '#e0e0e0', '#202024'];
      return { main: paints[Math.floor(s.r() * paints.length)], second: GLASS, parts };
    }
  }
}
