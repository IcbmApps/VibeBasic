// The part makers the model library (library3d.ts and its companions) builds with: sizes are the whole size, `b` is where a
// part's bottom is, and the front of a model faces +Z.

import { SHAPE } from './game3d';
import { at, on, limb, blade, wheel, type Extra } from './generate3d';
import type { Def, ModelPart } from './models3d';

export { at, on, limb, blade, wheel, SHAPE };
export type { Extra, Def, ModelPart };

/** The groups the library is shown in. */
export type LibCategory = 'FPS' | 'RTS' | 'RPG' | 'Sci-fi' | 'City' | 'Racing' | 'Horror' | 'World' | 'Animals' | 'Interior' | 'Arcade'
  | 'Western' | 'Military' | 'Nature';
/** A library model: its group, its name for people and its builder (a seeded random number source in, a Def out). */
export interface LibEntry { category: LibCategory; label: string; build: (r: () => number) => Def }
export type Color = 'main' | 'second' | string;
export type R = () => number;


export const DARK = '#26262a', STEEL = '#6a6e75', WOOD = '#6b4a2b', LWOOD = '#a07848', STONE = '#8a877e', GLASS = '#9ec7e0',
  SKIN = '#d9a77e', BOOT = '#2a2018', GOLD = '#d8b040', RED = '#d02a2a', GLOWG = '#50ff90', GLOWO = '#ff9a30', GLOWB = '#60c8ff';

// --- small part makers: sizes are the whole size, `b` is where the bottom is ------------------------------------------------
export const box = (w: number, h: number, d: number, x: number, b: number, z: number, c: Color, m: Extra = {}) => on(SHAPE.box, w, h, d, x, b, z, c, m);
export const bev = (w: number, h: number, d: number, x: number, b: number, z: number, c: Color, m: Extra = {}) => on(SHAPE.bevel, w, h, d, x, b, z, c, m);
export const cyl = (r: number, h: number, x: number, b: number, z: number, c: Color, m: Extra = {}) => on(SHAPE.cylinder, r * 2, h, r * 2, x, b, z, c, m);
export const cone = (r: number, h: number, x: number, b: number, z: number, c: Color, m: Extra = {}) => on(SHAPE.cone, r * 2, h, r * 2, x, b, z, c, m);
export const pyr = (w: number, h: number, d: number, x: number, b: number, z: number, c: Color, m: Extra = {}) => on(SHAPE.pyramid, w, h, d, x, b, z, c, m);
export const wedge = (w: number, h: number, d: number, x: number, b: number, z: number, c: Color, m: Extra = {}) => on(SHAPE.wedge, w, h, d, x, b, z, c, m);
export const dome = (r: number, h: number, x: number, b: number, z: number, c: Color, m: Extra = {}) => on(SHAPE.dome, r * 2, h, r * 2, x, b, z, c, m);
/** A sphere (or squashed one) centred at (x, y, z). */
export const sph = (w: number, h: number, d: number, x: number, y: number, z: number, c: Color, m: Extra = {}) => at(SHAPE.sphere, w, h, d, x, y, z, c, m);
/** Cylinders lying along Z (barrels) and along X (axles, logs), centred at (x, y, z). */
export const zrod = (r: number, len: number, x: number, y: number, z: number, c: Color, m: Extra = {}) => at(SHAPE.cylinder, r * 2, len, r * 2, x, y, z, c, { pitch: 90, ...m });
export const xrod = (r: number, len: number, x: number, y: number, z: number, c: Color, m: Extra = {}) => at(SHAPE.cylinder, r * 2, len, r * 2, x, y, z, c, { roll: 90, ...m });
/** A capsule lying along Z. */
export const zcap = (r: number, len: number, x: number, y: number, z: number, c: Color, m: Extra = {}) => at(SHAPE.capsule, r * 2, len, r * 2, x, y, z, c, { pitch: 90, ...m });

export const u = (r: R, a: number, b: number): number => a + r() * (b - a);
export const int = (r: R, a: number, b: number): number => a + Math.floor(r() * (b - a + 1));
export const pick = <T>(r: R, list: readonly T[]): T => list[Math.floor(r() * list.length)];
export const def = (main: string, second: string, parts: ModelPart[]): Def => ({ main, second, parts });
/** `n` positions spread evenly over `span`, centred on 0. */
export const spread = (n: number, span: number): number[] => Array.from({ length: n }, (_, i) => (n === 1 ? 0 : -span / 2 + span * i / (n - 1)));

/** A person 1.8 tall facing +Z; the right hand is near (0.33, 0.95, 0.05), or in front at chest height with `reach`. */
export function humanoid(r: R, o: { body: Color; legs: Color; skin?: string; head?: 'helmet' | 'hood' | 'hair' | 'cap' | 'none'; reach?: boolean; bulk?: number }): ModelPart[] {
  const k = o.bulk ?? u(r, 0.95, 1.08), skin = o.skin ?? SKIN;
  const p: ModelPart[] = [
    box(0.2 * k, 0.8, 0.22, -0.12 * k, 0.1, 0, o.legs), box(0.2 * k, 0.8, 0.22, 0.12 * k, 0.1, 0, o.legs),
    box(0.22 * k, 0.12, 0.3, -0.12 * k, 0, 0.04, BOOT), box(0.22 * k, 0.12, 0.3, 0.12 * k, 0, 0.04, BOOT),
    bev(0.5 * k, 0.6, 0.3, 0, 0.88, 0, o.body), box(0.52 * k, 0.08, 0.32, 0, 0.88, 0, DARK),
    box(0.24, 0.26, 0.24, 0, 1.5, 0, skin),
  ];
  if (o.reach) for (const s of [-1, 1]) p.push(limb(SHAPE.box, 0.075, 0.62, 0.33 * k * s, 1.44, 0, 0, u(r, 78, 95), o.body));
  else for (const s of [-1, 1]) p.push(box(0.14, 0.58, 0.16, 0.33 * k * s, 0.9, 0, o.body));
  switch (o.head ?? 'hair') {
    case 'helmet': p.push(sph(0.34, 0.2, 0.36, 0, 1.72, 0, o.body)); break;
    case 'hood': p.push(pyr(0.34, 0.42, 0.34, 0, 1.52, -0.02, o.body)); break;
    case 'cap': p.push(box(0.27, 0.07, 0.27, 0, 1.74, 0, o.legs), box(0.2, 0.03, 0.14, 0, 1.74, 0.18, o.legs)); break;
    case 'hair': p.push(box(0.26, 0.08, 0.26, 0, 1.74, 0, pick(r, ['#2a1a10', '#6a4020', '#c8a060', '#1a1a1a']))); break;
    default: break;
  }
  return p;
}

/** A ring of `n` blocks of w x h x d around (cx, cz) at radius `rad`, starting at height b. */
export const ring = (n: number, rad: number, w: number, h: number, d: number, cx: number, b: number, cz: number, c: Color, m: Extra = {}): ModelPart[] =>
  Array.from({ length: n }, (_, i) => { const a = i * 360 / n; return box(w, h, d, cx + Math.sin(a * Math.PI / 180) * rad, b, cz + Math.cos(a * Math.PI / 180) * rad, c, { yaw: a, ...m }); });


/** Parts scaled by k around the ground point under the origin. */
export const scaled = (ps: ModelPart[], k: number): ModelPart[] => ps.map(q => ({ ...q, w: q.w * k, h: q.h * k, d: q.d * k, x: q.x * k, y: q.y * k, z: q.z * k }));
/** A gable roof over w x d from height b, `rise` high: its two slopes and the ends. */
export function gable(w: number, d: number, b: number, rise: number, c: Color, ends: Color): ModelPart[] {
  const slope = Math.hypot(w / 2, rise), ang = Math.atan2(rise, w / 2) * 180 / Math.PI;
  return [on(SHAPE.pyramid, w, rise, d, 0, b, 0, ends),
    ...[-1, 1].map(s => at(SHAPE.box, slope + 0.2, 0.12, d + 0.3, s * w / 4, b + rise / 2 + 0.06, 0, c, { roll: -s * ang }))];
}
