// Terrain for Game3DView (kind=flat is taken as the flattest hills): a heightmap ground in PlayStation-1 style, from a look such as
//   "terrain:100x100:kind=hills,height=12,seed=4,water=2"
// W x D in world units; height is the highest point above the terrain's Y (its lowest level, unlike other shapes whose Y is the
// centre); water= puts a water surface at that height. Kinds: hills, mountains, island (water around unless water= says otherwise),
// valley (a river along it unless water= says otherwise), dunes, canyon.
//
// The run session (run/objects/game3dControl.ts) and the window's renderer (controls/raster3d.ts) both build the heightmap from the
// same few numbers (the "key": kind, seed, water and grid size), so a frame carries only that key, never the heights. The run
// session uses the heights for GroundAt and to keep objects on the ground; the renderer draws them as a grid of flat-shaded,
// height-coloured triangles (sand, grass, rock, snow) with the coarse look of the period.

import { rng } from './generate3d';

export const TERRAIN_KINDS = ['hills', 'mountains', 'island', 'valley', 'dunes', 'canyon'] as const;
export type TerrainKind = typeof TERRAIN_KINDS[number];
const SETTINGS = ['kind', 'height', 'seed', 'water'];
export const TERRAIN_FORM = '"terrain:100x100:kind=hills,height=12" (W x D; kind = ' + TERRAIN_KINDS.join(', ')
  + '; height = the highest point; seed= for the same one; water= a water level)';

/** A parsed terrain look. `key` is what both sides regenerate it from. */
export interface TerrainSpec {
  kind: TerrainKind; w: number; d: number; height: number; seed: number;
  /** The water level as a fraction of the height (0: none). */
  water: number;
  /** Grid cells along each side. */
  cells: number;
  key: string;
}

export const isTerrainLook = (spec: string): boolean => /^\s*terrain\s*(:|$)/i.test(spec);

const num = (s: string): number | null => (/^-?(\d+(\.\d+)?|\.\d+)$/.test(s.trim()) ? Number(s) : null);

/** Parses a terrain look; a string says what is wrong. Without seed=, `random` draws one. */
export function parseTerrain(spec: string, random: () => number = Math.random): TerrainSpec | string {
  const parts = spec.trim().split(':').slice(1).map(s => s.trim());
  let w = 100, d = 100;
  const sz = parts[0] !== undefined && !parts[0].includes('=') ? parts.shift()! : '';
  if (sz !== '') {
    const m = /^(\d+(?:\.\d+)?)(?:\s*x\s*(\d+(?:\.\d+)?))?$/i.exec(sz);
    if (!m) return `"${spec.trim()}": the size is W x D in numbers, such as ${TERRAIN_FORM}.`;
    w = Number(m[1]); d = m[2] !== undefined ? Number(m[2]) : w;
  }
  w = Math.max(4, Math.min(2000, w)); d = Math.max(4, Math.min(2000, d));
  const set: Record<string, string> = {};
  for (const item of parts.join(',').split(',').map(s => s.trim()).filter(Boolean)) {
    const [k, v = ''] = item.split('=').map(s => s.trim());
    const key = k.toLowerCase();
    if (!SETTINGS.includes(key)) return `"${spec.trim()}": terrain has no setting "${k}"; it has ${SETTINGS.join(', ')}. Use ${TERRAIN_FORM}.`;
    set[key] = v;
  }
  // "flat" (live 2026-12-07, a city on "kind=flat"): the flattest hills, unless a height is given
  const asked = (set.kind ?? 'hills').toLowerCase();
  const flat = /^(?:flat|plain|plains|flatland|level|ground)$/.test(asked);
  const kind = (flat ? 'hills' : asked) as TerrainKind;
  if (flat && set.height === undefined) set.height = '0.5';
  if (!TERRAIN_KINDS.includes(kind)) return `"${spec.trim()}": there is no terrain kind "${set.kind}"; use ${TERRAIN_KINDS.join(', ')}.`;
  const n = (k: string, def: number): number | string => {
    if (set[k] === undefined) return def;
    const v = num(set[k]);
    return v === null ? `"${spec.trim()}": ${k}= takes a number.` : v;
  };
  const height = n('height', kind === 'mountains' ? 25 : kind === 'dunes' ? 6 : 10);
  const seed = n('seed', Math.floor(random() * 1e6));
  const water = n('water', kind === 'island' || kind === 'valley' ? -1 : 0);
  for (const v of [height, seed, water]) if (typeof v === 'string') return v;
  const h = Math.max(0.5, Math.min(500, height as number));
  const wf = (water as number) < 0 ? (kind === 'island' ? 0.22 : 0.08) : Math.max(0, Math.min(1, (water as number) / h));
  const cells = Math.max(16, Math.min(48, Math.round(Math.max(w, d) / 3)));
  const s = Math.floor(Math.abs(seed as number)) % 2147483647;
  return { kind, w, d, height: h, seed: s, water: Math.round(wf * 1000) / 1000, cells, key: `${kind},${s},${Math.round(wf * 1000) / 1000},${cells}` };
}

// --- heights --------------------------------------------------------------------------------------------------------------------

/** Value noise on a lattice, seeded; smooth between lattice points. */
function noise(seed: number): (x: number, z: number) => number {
  const hash = (ix: number, iz: number): number => {
    let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263) ^ Math.imul(seed, 2246822519);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const s = (t: number): number => t * t * (3 - 2 * t);
  return (x, z) => {
    const ix = Math.floor(x), iz = Math.floor(z), fx = s(x - ix), fz = s(z - iz);
    const a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
    return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
  };
}

function fbm(n: (x: number, z: number) => number, x: number, z: number, octaves: number, ridged = false): number {
  let sum = 0, amp = 1, tot = 0, f = 1;
  for (let o = 0; o < octaves; o++) {
    let v = n(x * f + o * 17.3, z * f - o * 9.1);
    if (ridged) v = 1 - Math.abs(2 * v - 1);
    sum += v * amp; tot += amp; amp *= 0.5; f *= 2;
  }
  return sum / tot;
}

/** A heightmap: (cells + 1)^2 heights from 0 (lowest) to 1 (highest), row by row along Z. */
export interface Heightmap { cells: number; h: Float32Array }

const cache = new Map<string, Heightmap>();

/** The heightmap of a terrain key (kept for the few terrains a game uses). */
export function heightmap(key: string): Heightmap {
  let m = cache.get(key);
  if (!m) {
    m = makeHeights(key);
    if (cache.size > 16) cache.delete(cache.keys().next().value!);
    cache.set(key, m);
  }
  return m;
}

function makeHeights(key: string): Heightmap {
  const [kind, seedText, , cellsText] = key.split(',');
  const seed = Number(seedText) | 0, cells = Math.max(2, Number(cellsText) | 0);
  const n = noise(seed), r = rng(seed + 1);
  const angle = r() * Math.PI, ca = Math.cos(angle), sa = Math.sin(angle);
  const h = new Float32Array((cells + 1) * (cells + 1));
  // a winding line through the middle (valleys, canyons), its phase from the seed
  const ph = r() * 10;
  const wind = (t: number): number => 0.5 + 0.18 * Math.sin(t * 5.5 + ph) + 0.08 * Math.sin(t * 13 + ph * 2);
  for (let j = 0; j <= cells; j++) {
    for (let i = 0; i <= cells; i++) {
      const u = i / cells, v = j / cells;
      let y: number;
      switch (kind) {
        case 'mountains': {
          const ridge = fbm(n, u * 3, v * 3, 5, true);
          y = Math.pow(ridge, 2.2) * 0.85 + fbm(n, u * 2 + 40, v * 2, 2) * 0.15;
          break;
        }
        case 'island': {
          const dx = (u - 0.5) * 2, dz = (v - 0.5) * 2;
          const edge = Math.min(1, Math.hypot(dx, dz) * (0.85 + 0.3 * fbm(n, u * 3 + 7, v * 3, 2)));
          const land = fbm(n, u * 3.5, v * 3.5, 4);
          y = Math.max(0, 1 - edge * edge) * (0.45 + land * 0.75) - edge * 0.15;
          break;
        }
        case 'valley': {
          const dist = Math.abs(u - wind(v)) * 2;   // 0 at the river, about 1 at the sides
          const sides = Math.pow(Math.min(1, dist * 1.4), 1.6);
          y = sides * 0.8 + fbm(n, u * 4, v * 4, 4) * 0.25;
          break;
        }
        case 'dunes': {
          const along = (u * ca + v * sa) * 9 + fbm(n, u * 2, v * 2, 2) * 4;
          const crest = Math.pow(0.5 + 0.5 * Math.sin(along * Math.PI), 1.5);
          y = crest * 0.65 + fbm(n, u * 3, v * 3, 3) * 0.35;
          break;
        }
        case 'canyon': {
          const dist = Math.abs(u - wind(v)) * 2;
          const mesa = 0.75 + fbm(n, u * 5, v * 5, 3) * 0.25;
          const cut = Math.min(1, Math.max(0, (dist - 0.08) / 0.22));
          const raw = 0.08 + (mesa - 0.08) * cut + fbm(n, u * 8 + 3, v * 8, 2) * 0.05;
          y = Math.round(raw * 5) / 5 * 0.7 + raw * 0.3;   // terraces: steps in the cliffs
          break;
        }
        default: y = fbm(n, u * 3, v * 3, 4);   // hills
      }
      h[j * (cells + 1) + i] = y;
    }
  }
  let lo = Infinity, hi = -Infinity;
  for (const y of h) { if (y < lo) lo = y; if (y > hi) hi = y; }
  const span = hi - lo || 1;
  for (let k = 0; k < h.length; k++) h[k] = (h[k] - lo) / span;
  return { cells, h };
}

/** The height (0-1) at a point of the terrain, u and v from 0 to 1 along X and Z: on the same two triangles of a cell the
 *  renderer draws, so an object stands exactly on what is shown. */
export function heightAt(m: Heightmap, u: number, v: number): number {
  const c = m.cells, row = c + 1;
  const x = Math.max(0, Math.min(c, u * c)), z = Math.max(0, Math.min(c, v * c));
  const i = Math.min(c - 1, Math.floor(x)), j = Math.min(c - 1, Math.floor(z));
  const fx = x - i, fz = z - j;
  const a = m.h[j * row + i], b = m.h[j * row + i + 1], cc = m.h[(j + 1) * row + i], d = m.h[(j + 1) * row + i + 1];
  // cells split from (i, j) to (i + 1, j + 1)
  return fx >= fz ? a + (b - a) * fx + (d - b) * fz : a + (d - cc) * fx + (cc - a) * fz;
}

// --- colours --------------------------------------------------------------------------------------------------------------------

type RGB = [number, number, number];
const hex = (c: number): RGB => [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255];
const SAND = hex(0xc8b27a), GRASS = hex(0x4f8a3a), DARK = hex(0x356b2c), DIRT = hex(0x7a6545), ROCK = hex(0x7d7a74),
  SNOW = hex(0xf0f2f5), DUNE = hex(0xd9b46a), DUNE2 = hex(0xb98f4c), RED = hex(0xa8553a), RED2 = hex(0xc9824f), WATER = hex(0x2f6aa8);
export const WATER_RGB = WATER;
const mix = (a: RGB, b: RGB, k: number): RGB => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const band = (y: number, lo: number, hi: number): number => Math.max(0, Math.min(1, (y - lo) / (hi - lo)));

/** The colour of the ground at height y (0-1) with steepness s (0 flat, 1 a cliff), for a terrain kind. */
export function groundColor(kind: string, y: number, s: number, water: number, jitter: number): RGB {
  let c: RGB;
  switch (kind) {
    case 'dunes': c = mix(DUNE2, DUNE, band(y, 0.1, 0.8)); break;
    case 'canyon': c = s > 0.45 ? mix(RED, RED2, (Math.round(y * 10) % 2) * 0.6) : mix(SAND, RED2, band(y, 0.1, 0.6)); break;
    default: {
      const shore = water > 0 ? water + 0.04 : 0.06;
      c = y < shore ? SAND : mix(GRASS, DARK, band(y, shore, 0.6));
      if (water > 0 && y < water - 0.03) c = mix(SAND, WATER, 0.55);   // the sea floor
      if (kind === 'mountains' || kind === 'valley') c = mix(c, ROCK, band(y, 0.45, 0.7));
      if (s > 0.5) c = mix(c, kind === 'hills' ? DIRT : ROCK, band(s, 0.5, 0.8));
      if (kind === 'mountains' && y > 0.78 && s < 0.75) c = mix(c, SNOW, band(y, 0.78, 0.86));
    }
  }
  const k = 1 + jitter * 0.08;
  return [c[0] * k, c[1] * k, c[2] * k];
}
