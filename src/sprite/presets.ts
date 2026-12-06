// The sprite presets: ORIGINAL small pixel figures made for VibeBasic, generic shapes (a ship, a slime, a knight), not copies of
// characters from any existing game. Each is a template that generate.ts fills, mirrors, outlines and colours.
//
// Template cells:
//   .            empty
//   #            body (the recipe's color, shaded)            a   accent (color2, shaded)
//   ?  +  -      maybe body: chance `detail`, (1 + detail) / 2, detail / 2, picked by the seed
//   x            accent or body (accent with chance `detail`)
//   e o k w      eye white, pupil, near black, white highlight (not shaded)
//   y s h g r f c   gold, skin, brown, steel, red, flame, glass
//   A H G K ...  an upper-case material letter: that material with chance `detail`
// A mirrored template (the default) gives the left half of each row; `odd` means its last column is the middle one.

import { ANIMAL_PARTS, buildAnimal, buildPerson, PERSON_PARTS, type Built, type PartDefs, type Rand } from './parts';

export type Group = 'character' | 'vehicle' | 'item' | 'scenery' | 'effect';

/** A change from the base frame, applied in order on the full (mirrored, padded) grid. Rows count in template rows. */
export type FrameOp =
  | { sink: number }                    // everything above the bottom n rows moves down one pixel (a breath, a crouch)
  | { lift: 'l' | 'r'; n: number }      // the bottom n rows of the left or right half move up one pixel (a step)
  | { dy: number }                      // everything moves up (-) or down (+)
  | { scaleX: number }                  // squeezed or stretched around the middle (a coin spinning)
  | { recolor: [string, string] }       // one material becomes another (lights blinking)
  | { cells: [number, number, string][] };   // single cells set, in template coordinates (a sparkle)

export interface FrameDef {
  /** Template rows replaced in this frame (half rows when mirrored), by row number. */
  rows?: Record<number, string>;
  /** A whole template of its own (same size as the base). */
  template?: string[];
  ops?: FrameOp[];
}

export interface SpriteAnim { frames: number[]; fps: number; loop: boolean }

export interface SpritePreset {
  about: string;
  group: Group;
  template: string[];
  mirror?: 'x' | 'none';
  odd?: boolean;
  /** Cells set in every frame after mirroring (an off-centre highlight), in template coordinates [x, y, material]. */
  extra?: [number, number, string][];
  /** The frames after the base frame (frame 0). */
  frames?: FrameDef[];
  anims: Record<string, SpriteAnim>;
  /** The animation that runs by itself. */
  idle?: string;
  color: string;
  color2: string;
  /** How big each pixel is drawn. */
  size: number;
  detail?: number;
  /** False: no outline by default (tiles, effects). */
  outline?: boolean;
  shade?: number;
  /** Brightness noise of body and accent pixels (a texture), 0 to 0.3. */
  noise?: number;
  /** Tiles seamlessly: shading wraps around the edges. */
  tile?: boolean;
  /** Extra empty pixels around the figure [x, y], room for frames that move or stretch it. */
  pad?: [number, number];
  /** Frames drawn by code (an explosion): full rows of fixed materials for each frame. */
  make?: (rand: (x: number, y: number, salt: number) => number, detail: number) => string[][];
  /** The parts the recipe names (parts.ts), each with its words, the default first. */
  parts?: PartDefs;
  /** The template and frames built from the parts. */
  build?: (parts: Record<string, string>, rand: Rand, detail: number) => Built;
}

const anim = (frames: number[], fps: number, loop = true): SpriteAnim => ({ frames, fps, loop });

/** Frames of a standing character: breathing, then a step with each leg (legs = how many rows they are). */
const walker = (legs: number): FrameDef[] => [
  { ops: [{ sink: legs }] },
  { ops: [{ lift: 'l', n: legs }] },
  { ops: [{ lift: 'r', n: legs }] },
];
const walkerAnims = (): Record<string, SpriteAnim> => ({ idle: anim([0, 1], 2), walk: anim([2, 0, 3, 0], 8) });

/** The shine of an item: a white pixel at each of `spots` in turn, after a pause on the plain frame. */
const shine = (spots: [number, number][]): FrameDef[] => spots.map(([x, y]) => ({ ops: [{ cells: [[x, y, 'w']] }] }));

function explosion(rand: (x: number, y: number, salt: number) => number): string[][] {
  const N = 16, c = (N - 1) / 2;
  const radius = [3, 5, 6.5, 7.5, 7.5, 7];
  return radius.map((R, f) => {
    const rows: string[] = [];
    for (let y = 0; y < N; y++) {
      let row = '';
      for (let x = 0; x < N; x++) {
        const r = Math.hypot(x - c, y - c) + (rand(x, y, f) - 0.5) * 2.4;
        let m = '.';
        if (r < R) {
          const t = r / R;
          if (f <= 2) m = t < 0.35 ? 'w' : t < 0.65 ? 'y' : t < 0.88 ? '#' : 'a';
          else if (f === 3) m = t < 0.3 ? 'y' : t < 0.6 ? '#' : t < 0.82 ? 'a' : 'g';
          else m = rand(x, y, f + 10) < (f === 4 ? 0.3 : 0.62) || t > (f === 4 ? 1 : 0.85) ? '.' : t < 0.3 && f === 4 ? 'a' : 'g';
        }
        row += m;
      }
      rows.push(row);
    }
    return rows;
  });
}

export const PRESETS: Readonly<Record<string, SpritePreset>> = {
  // ---- characters (front view, standing; walk lifts one leg at a time)
  hero: {
    about: 'a young adventurer in a tunic (the player)', group: 'character', color: '#3b78d8', color2: '#8a5a2b', size: 3,
    template: ['...HH', '..hhh', '.Hhss', '.Hsos', '...ss', '.A###', 's####', '..aaa', '.?###', '..##.', '..##.', '..kk.'],
    frames: walker(3), anims: walkerAnims(), idle: 'idle',
  },
  knight: {
    about: 'a knight in steel armour with a coloured tabard', group: 'character', color: '#c0392b', color2: '#f1c40f', size: 3,
    template: ['...?+', '..ggg', '.gggg', '.ggkk', '.Gggg', 'gg###', 'g?###', '..##a', '..###', '..gg.', '..gg.', '..kk.'],
    frames: walker(3), anims: walkerAnims(), idle: 'idle',
  },
  robot: {
    about: 'a boxy robot with a screen face', group: 'character', color: '#8e9aaf', color2: '#2ee6a8', size: 3,
    template: ['...A.', '...k.', '.+###', '.#kkk', '.#kak', '.#kkk', '.####', 'gg###', 'g.#xx', '.?###', '..gg.', '.kkk.'],
    frames: [{ ops: [{ recolor: ['a', 'k'] }] }, { ops: [{ lift: 'l', n: 2 }] }, { ops: [{ lift: 'r', n: 2 }] }],
    anims: { idle: anim([0, 0, 0, 1], 3), walk: anim([2, 0, 3, 0], 6) }, idle: 'idle',
  },
  ghost: {
    about: 'a friendly floating ghost', group: 'character', color: '#eef1f8', color2: '#ff9eb5', size: 3, pad: [0, 1],
    template: ['...##', '..###', '.####', '.#ee#', '.#eo#', '#a###', '#####', '#####', '?#?##'],
    frames: [{ rows: { 8: '#?#?#' }, ops: [{ dy: -1 }] }],
    anims: { idle: anim([0, 1], 2), walk: anim([0, 1], 4), fly: anim([0, 1], 4) }, idle: 'idle',
  },
  slime: {
    about: 'a bouncy blob of slime', group: 'character', color: '#4cc94c', color2: '#1f5f2a', size: 3, pad: [1, 2],
    template: ['....?', '..+##', '.####', '.#eo#', '+####', '####a', '?####'],
    extra: [[2, 2, 'w']],
    frames: [{ ops: [{ sink: 1 }, { scaleX: 1.2 }] }, { ops: [{ dy: -2 }] }],
    anims: { idle: anim([0, 1], 3), walk: anim([1, 0, 2, 0], 8) }, idle: 'idle',
  },
  alien: {
    about: 'a little alien creature, a different one for every seed (enemies)', group: 'character', color: '#6bd65a', color2: '#c2185b',
    size: 3, detail: 0.55,
    template: ['...-?+', '..-?##', '.-?###', '.?#eo#', '-+####', '?+##AA', '-?####', '.?#.#.', '.#..+.'],
    frames: [{ rows: { 8: '..#.#.' } }],
    anims: { idle: anim([0, 1], 2), walk: anim([0, 1], 5) }, idle: 'idle',
  },
  bat: {
    about: 'a bat flapping its wings', group: 'character', color: '#6a5a8c', color2: '#ff5577', size: 3,
    template: ['.....#.', '.....##', '#...#eo', '##.####', '#######', '.+?####', '..?..#.'],
    frames: [{ rows: { 2: '....#eo', 3: '...####', 4: '.######', 5: '#+?####', 6: '#.?..#.' } }],
    anims: { idle: anim([0, 1], 6), fly: anim([0, 1], 8), walk: anim([0, 1], 8) }, idle: 'idle',
  },
  fish: {
    about: 'a fish swimming to the right', group: 'character', color: '#ff8c42', color2: '#ffffff', size: 3, mirror: 'none',
    template: ['......#.....', '.....##+....', '#..##x####..', '##.##x###eo.', '#####x######', '##.##x#####.', '#..+#x###...', '....+#......'],
    frames: [{ rows: { 2: '...##x####..', 3: '.#.##x###eo.', 5: '.#.##x#####.', 6: '...+#x###...' } }],
    anims: { idle: anim([0, 1], 3), swim: anim([0, 1], 6), walk: anim([0, 1], 6) }, idle: 'idle',
  },

  // ---- built from parts (parts.ts)
  animal: {
    about: 'any animal, built from parts', group: 'character',
    color: '#c68642', color2: '#f3dcb0', size: 3, template: [], parts: ANIMAL_PARTS, build: buildAnimal, detail: 0.4,
    anims: { idle: anim([0, 1], 2), walk: anim([2, 0, 3, 0], 8), fly: anim([0, 2], 6) }, idle: 'idle',
  },
  person: {
    about: 'any person, built from parts', group: 'character',
    color: '#3b78d8', color2: '#e8c547', size: 3, template: [], parts: PERSON_PARTS, build: (parts) => buildPerson(parts),
    anims: walkerAnims(), idle: 'idle',
  },

  // ---- vehicles
  ship: {
    about: 'a spaceship seen from above, pointing up', group: 'vehicle', color: '#d0d6e0', color2: '#3fa7ff', size: 3,
    template: ['.....+', '.....#', '....?#', '....#a', '...?#a', '...+##', '..?###', '.?+##x', '?+###x', '?#####', '..?##.', '...f..'],
    frames: [{ rows: { 11: '...ff.' } }],
    anims: { idle: anim([0, 1], 10) }, idle: 'idle',
  },
  ufo: {
    about: 'a flying saucer with blinking lights', group: 'vehicle', color: '#9aa3b5', color2: '#7fe0ff', size: 3,
    template: ['.....aa', '....aaa', '..#####', '#######', '.y#y#y#', '..?####', '...?..?'],
    extra: [[5, 1, 'w']],
    frames: [{ ops: [{ recolor: ['y', 'r'] }] }],
    anims: { idle: anim([0, 1], 4) }, idle: 'idle',
  },
  car: {
    about: 'a car seen from the side, driving to the right', group: 'vehicle', color: '#e53935', color2: '#a9d8ff', size: 3,
    mirror: 'none',
    template: ['....+######+....', '....#aa#aaa#....', '...#aaa#aaaa#...', '?##############.', 'r####xxxxxx####y', '##kkk######kkk##', '.#kgk######kgk#.', '..kkk......kkk..'],
    frames: [{ rows: { 6: '.#gkg######gkg#.' } }],
    anims: { drive: anim([0, 1], 10), walk: anim([0, 1], 10) },
  },
  rocket: {
    about: 'a rocket pointing up, with a flame', group: 'vehicle', color: '#eceff4', color2: '#e53935', size: 3, odd: true,
    template: ['...#', '..##', '..##', '..#c', '..##', '..##', '.A##', 'AA##', 'A.kk', '...f'],
    frames: [{ rows: { 9: '..ff' } }],
    anims: { idle: anim([0, 1], 10) }, idle: 'idle',
  },

  // ---- items
  coin: {
    about: 'a spinning gold coin', group: 'item', color: '#f7c325', color2: '#c98a0b', size: 3,
    template: ['..##', '.#aa', '#a##', '#a##', '#a##', '#a##', '.#aa', '..##'],
    extra: [[3, 3, 'w']],
    frames: [{ ops: [{ scaleX: 0.6 }] }, { ops: [{ scaleX: 0.25 }] }, { ops: [{ scaleX: 0.6 }] }],
    anims: { spin: anim([0, 1, 2, 3], 8) }, idle: 'spin',
  },
  gem: {
    about: 'a shining gem', group: 'item', color: '#36c5f0', color2: '#b8f0ff', size: 3,
    template: ['.###', '#a##', '####', '.###', '..##', '...#'],
    extra: [[2, 1, 'w']],
    frames: shine([[4, 2], [5, 3]]),
    anims: { shine: anim([0, 0, 0, 1, 2], 6) }, idle: 'shine',
  },
  heart: {
    about: 'a heart (a life or health)', group: 'item', color: '#e8384f', color2: '#9e1b32', size: 3,
    template: ['.##.', '####', '####', '####', '.###', '..##', '...#'],
    extra: [[1, 1, 'w']],
    frames: shine([[2, 2]]),
    anims: { shine: anim([0, 0, 0, 1], 4) }, idle: 'shine',
  },
  key: {
    about: 'a gold key', group: 'item', color: '#f2c230', color2: '#b8860b', size: 3, mirror: 'none',
    template: ['.##.......', '#..#######', '#..#...#.#', '.##.......'],
    frames: shine([[5, 1]]),
    anims: { shine: anim([0, 0, 0, 1], 4) }, idle: 'shine',
  },
  star: {
    about: 'a star (a bonus)', group: 'item', color: '#ffd23f', color2: '#ff9f1c', size: 3, odd: true,
    template: ['....#', '....#', '...##', '#####', '.####', '..###', '..###', '.##..', '.#...'],
    frames: shine([[4, 3], [3, 5]]),
    anims: { shine: anim([0, 0, 0, 1, 2], 6) }, idle: 'shine',
  },
  potion: {
    about: 'a potion bottle', group: 'item', color: '#d03fd8', color2: '#8e2496', size: 3,
    template: ['...h', '...c', '...c', '..cc', '.c##', 'c###', 'c###', 'c###', '.ccc'],
    extra: [[2, 5, 'w']],
    frames: shine([[3, 6], [4, 5]]),
    anims: { bubble: anim([0, 1, 2], 3) }, idle: 'bubble',
  },

  // ---- scenery
  tree: {
    about: 'a leafy tree, a different shape for every seed', group: 'scenery', color: '#3e9b3e', color2: '#e53935', size: 3, noise: 0.08,
    template: ['....?+', '..?+##', '.?####', '?+##A#', '+#####', '?+#A##', '.?+###', '...?+#', '.....h', '.....h', '.....h', '....hh'],
    anims: {},
  },
  rock: {
    about: 'a rock or boulder', group: 'scenery', color: '#8a8f99', color2: '#5d626b', size: 3, mirror: 'none', noise: 0.1,
    template: ['..?+++?-..', '.-+#####?.', '?+#######?', '+######a#+', '##a#######', '##########'],
    anims: {},
  },
  cloud: {
    about: 'a white cloud', group: 'scenery', color: '#ffffff', color2: '#dfe6f0', size: 3, shade: 0.4,
    template: ['....?+#', '..?+###', '.?#####', '+######', '#######', '-######'],
    anims: {},
  },
  brick: {
    about: 'a brick wall tile (tiles seamlessly)', group: 'scenery', color: '#b5503c', color2: '#d8cbb8', size: 2, mirror: 'none',
    outline: false, tile: true, noise: 0.12,
    template: ['#######a########', '#######a########', '#######a########', 'aaaaaaaaaaaaaaaa', '###a#######a####', '###a#######a####', '###a#######a####', 'aaaaaaaaaaaaaaaa'],
    anims: {},
  },
  grass: {
    about: 'a ground tile: grass on dirt (tiles side by side)', group: 'scenery', color: '#5cb85c', color2: '#8b5a2b', size: 2,
    mirror: 'none', outline: false, tile: true, noise: 0.12,
    template: ['?.?-?.+.?-?.?.+?', '+?+?#+#?+#?+#+?#', '################', '################', '#a##a###a##a#a##', 'aa#aaa#aaaa#aaa#',
      'aaaaaaaaaaaaaaaa', 'aaaaaaaaaaaaaaaa', 'aaaaaaaaaaaaaaaa', 'aaaaaaaaaaaaaaaa', 'aaaaaaaaaaaaaaaa', 'aaaaaaaaaaaaaaaa'],
    anims: {},
  },
  crate: {
    about: 'a wooden crate', group: 'scenery', color: '#c58b4a', color2: '#8a5a2c', size: 3, mirror: 'none', noise: 0.1,
    template: ['aaaaaaaaaaaa', 'aa########aa', 'a#a######a#a', 'a##a####a##a', 'a###a##a###a', 'a####aa####a',
      'a####aa####a', 'a###a##a###a', 'a##a####a##a', 'a#a######a#a', 'aa########aa', 'aaaaaaaaaaaa'],
    anims: {},
  },

  // ---- effects
  bullet: {
    about: 'a bullet or shot, pointing up', group: 'effect', color: '#ffe14d', color2: '#ff7b1c', size: 3, odd: true,
    template: ['.#', '##', '##', '.a'],
    anims: {},
  },
  spark: {
    about: 'a spark or twinkle that plays once', group: 'effect', color: '#ffe66d', color2: '#ff8c1a', size: 3, odd: true, outline: false,
    template: ['....', '....', '....', '...w', '....', '....', '....'],
    frames: [
      { template: ['....', '....', '...#', '..#w', '...#', '....', '....'] },
      { template: ['...#', '.#..', '...#', '#.#w', '...#', '.#..', '...#'] },
      { template: ['a..a', '....', '....', 'a...', '....', '....', 'a..a'] },
    ],
    anims: { play: anim([0, 1, 2, 3], 12, false) }, idle: 'play',
  },
  explosion: {
    about: 'an explosion that plays once', group: 'effect', color: '#ff8c1a', color2: '#d62828', size: 3, mirror: 'none', outline: false,
    template: [], make: explosion,
    anims: { play: anim([0, 1, 2, 3, 4, 5], 14, false) }, idle: 'play',
  },
};

export const PRESET_NAMES: readonly string[] = Object.keys(PRESETS);

/** Words a small model writes for a preset without reading the list, each to its preset. */
export const PRESET_ALIASES: Readonly<Record<string, string>> = Object.fromEntries(Object.entries({
  hero: 'player man boy girl adventurer human guy character',
  knight: 'soldier warrior paladin guard armor armour',
  robot: 'droid android bot mech cyborg',
  ghost: 'spirit spook phantom',
  slime: 'blob monster jelly goo',
  alien: 'enemy invader creature critter bug martian',
  bat: 'vampire',
  fish: 'shark',
  ship: 'spaceship spacecraft starship fighter jet plane',
  ufo: 'saucer flyingsaucer mothership',
  car: 'truck racecar vehicle auto',
  rocket: 'missile',
  coin: 'money gold cash token',
  gem: 'diamond jewel crystal ruby emerald',
  heart: 'life health love',
  key: '',
  star: 'bonus',
  potion: 'bottle flask elixir',
  tree: 'bush plant',
  rock: 'stone boulder asteroid meteor',
  cloud: '',
  brick: 'wall bricks',
  grass: 'ground floor dirt platform',
  crate: 'box chest barrel',
  bullet: 'shot laser projectile',
  spark: 'sparkle twinkle',
  explosion: 'explode boom blast',
}).flatMap(([preset, words]) => words.split(' ').filter(Boolean).map(w => [w, preset])));

/** The preset a word names, itself or by an alias ("Player" is hero, "coins" is coin); '' when it names none. */
export function presetOf(word: string): string {
  const w = String(word ?? '').trim().toLowerCase().replace(/[\s_-]+/g, '');
  for (const c of w.endsWith('s') && w.length > 3 ? [w, w.slice(0, -1)] : [w]) {
    if (PRESETS[c]) return c;
    if (PRESET_ALIASES[c]) return PRESET_ALIASES[c];
  }
  return '';
}
