// Textures for Game3DView objects that need no picture file: small (32 x 32) pixel textures made from a word, in the spirit of
// 1990s console games. "checker", "checker:red:white", "bricks", "bricks:#a04030", "grass", "stone", "wood", "water", "sand",
// "dirt", "metal", "tiles", "lava", "crate", "asphalt", "concrete". The colour after the name tints it (checker: two colours).
// The run session turns them into PNG data URLs (GameImages), as it does sprites.

import { parseColor, type Rgb } from '../sprite/colors';

export const TEXTURE_NAMES = ['checker', 'bricks', 'grass', 'stone', 'wood', 'water', 'sand', 'dirt', 'metal', 'tiles', 'lava', 'crate', 'asphalt', 'concrete'] as const;
type TextureName = typeof TEXTURE_NAMES[number];

const SIZE = 32;

const BASE: Record<TextureName, Rgb> = {
  checker: [220, 220, 220], bricks: [168, 72, 48], grass: [70, 150, 60], stone: [130, 130, 135], wood: [150, 100, 55],
  water: [40, 100, 190], sand: [215, 190, 130], dirt: [120, 85, 55], metal: [150, 160, 170], tiles: [200, 200, 190],
  lava: [230, 80, 20], crate: [170, 120, 60], asphalt: [62, 62, 66], concrete: [175, 172, 165],
};

/** Common words for the textures, as the AI writes them ("road" for asphalt, "brick" for bricks): taken as the texture. */
export const TEXTURE_ALIASES: Readonly<Record<string, TextureName>> = {
  road: 'asphalt', tarmac: 'asphalt', street: 'asphalt', pavement: 'concrete', sidewalk: 'concrete', cement: 'concrete',
  brick: 'bricks', brickwall: 'bricks', rock: 'stone', rocks: 'stone', cobble: 'stone', cobblestone: 'stone', cobblestones: 'stone',
  gravel: 'dirt', mud: 'dirt', earth: 'dirt', soil: 'dirt', plank: 'wood', planks: 'wood', wooden: 'wood', timber: 'wood',
  steel: 'metal', iron: 'metal', tile: 'tiles', lawn: 'grass', turf: 'grass', beach: 'sand', sea: 'water', ocean: 'water',
  lake: 'water', magma: 'lava', box: 'crate', checkerboard: 'checker', checkered: 'checker', chess: 'checker',
};
/** The texture a word names, aliases included; null when it is none. */
function textureOf(word: string): TextureName | null {
  const w = word.trim().toLowerCase();
  return (TEXTURE_NAMES as readonly string[]).includes(w) ? w as TextureName : TEXTURE_ALIASES[w] ?? null;
}

/** Is this a texture word ("grass", "checker:red:white", or an alias such as "road")? */
export function isTextureName(spec: string): boolean {
  return textureOf(spec.split(':')[0]) !== null;
}

/** A small, repeatable noise: the same texture for the same word every time. */
function noise(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 1000) / 1000; };
}

const clamp = (n: number): number => Math.max(0, Math.min(255, Math.round(n)));
const shade = (c: Rgb, k: number): Rgb => [clamp(c[0] * k), clamp(c[1] * k), clamp(c[2] * k)];

/** The texture of a word as RGBA (32 x 32); null when the word is not a texture. */
export function makeTexture(spec: string): { rgba: Uint8Array; w: number; h: number } | null {
  const parts = spec.split(':').map(p => p.trim());
  const name = textureOf(parts[0]);
  if (!name) return null;
  const tint = parts[1] ? parseColor(parts[1]) : null;
  const base = tint ?? BASE[name];
  const second = parts[2] ? parseColor(parts[2]) : null;
  const rnd = noise(name.length * 7919 + (base[0] << 16 | base[1] << 8 | base[2]));
  const rgba = new Uint8Array(SIZE * SIZE * 4);
  const put = (x: number, y: number, c: Rgb): void => {
    const i = (y * SIZE + x) * 4;
    rgba[i] = c[0]; rgba[i + 1] = c[1]; rgba[i + 2] = c[2]; rgba[i + 3] = 255;
  };
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const n = rnd();
    let c: Rgb;
    switch (name) {
      case 'checker': {
        const on = ((x >> 4) + (y >> 4)) % 2 === 0;
        c = on ? (tint ? base : [230, 230, 230]) : (second ?? (tint ? shade(base, 0.45) : [60, 60, 70]));
        break;
      }
      case 'bricks': {
        const row = y >> 3, off = row % 2 ? 8 : 0;
        const mortar = y % 8 === 7 || (x + off) % 16 === 15;
        c = mortar ? [190, 185, 175] : shade(base, 0.85 + n * 0.3);
        break;
      }
      case 'tiles': {
        const grout = x % 16 === 15 || y % 16 === 15;
        c = grout ? shade(base, 0.6) : shade(base, 0.95 + n * 0.08);
        break;
      }
      case 'wood': {
        const ring = Math.sin((x + Math.sin(y / 5) * 3) * 0.9) * 0.5 + 0.5;
        c = shade(base, 0.75 + ring * 0.3 + n * 0.08);
        break;
      }
      case 'crate': {
        const edge = x < 3 || y < 3 || x > SIZE - 4 || y > SIZE - 4 || Math.abs(x - y) < 2;
        c = edge ? shade(base, 0.65 + n * 0.1) : shade(base, 0.9 + Math.sin(y * 1.3) * 0.06 + n * 0.1);
        break;
      }
      case 'water': {
        const wave = Math.sin((x + y * 0.5) * 0.4) * Math.sin(y * 0.3 - x * 0.1);
        c = shade(base, 0.85 + wave * 0.2 + n * 0.05);
        break;
      }
      case 'lava': {
        const hot = Math.sin(x * 0.35 + Math.sin(y * 0.4) * 2) * Math.cos(y * 0.3) > 0.3;
        c = hot ? [255, clamp(200 + n * 55), 60] : shade(base, 0.6 + n * 0.4);
        break;
      }
      case 'metal': {
        const rivet = (x % 16 === 3 || x % 16 === 12) && (y % 16 === 3 || y % 16 === 12);
        c = rivet ? shade(base, 1.3) : shade(base, 0.9 + (y % 4 === 0 ? 0.08 : 0) + n * 0.06);
        break;
      }
      case 'asphalt': c = n > 0.93 ? shade(base, 1.6) : shade(base, 0.8 + n * 0.3); break;   // dark with light grit
      case 'concrete': {
        // slabs with seams, lightly speckled
        const seam = x % 32 === 31 || y % 16 === 15;
        c = seam ? shade(base, 0.7) : shade(base, 0.92 + n * 0.14);
        break;
      }
      case 'grass': c = shade(base, 0.7 + n * 0.5); break;
      case 'stone': c = shade(base, 0.75 + n * 0.4 + (((x * 7 + y * 3) % 11) === 0 ? -0.25 : 0)); break;
      default: c = shade(base, 0.8 + n * 0.35); break;   // sand, dirt
    }
    put(x, y, c);
  }
  return { rgba, w: SIZE, h: SIZE };
}
