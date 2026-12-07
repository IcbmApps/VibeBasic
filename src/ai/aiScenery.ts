// What stands around the robot in the AI waiting animation (aiAnimation.ts): its chair and desk with the things on it, its
// arms, the desktop icons and the tray, the Win98 file types that fly to the monitor, and the visitors (a bird, and a sheep
// that drops in now and then, walks the edges, grazes, naps and leaves). Pixel art as SVG markup; the scene decides when.

import type { AiWork } from './aiAnimation';

export const W = 325;
export type Mood = 'waiting' | 'thinking' | 'writing' | 'stalled' | 'hurry';
/** Where things stand: the taskbar's top, the robot's head, the monitor, the thought cloud and the desk top. */
export interface Geo { h: number; ground: number; hx: number; hy: number; mx: number; my: number; cloudX: number; cloudY: number; deskY: number }

export const rect = (x: number, y: number, w: number, hh: number, fill: string, extra = '') =>
  `<rect x="${x}" y="${y}" width="${w}" height="${hh}" fill="${fill}" ${extra}/>`;
/** A filled box with a black outline. */
export const box = (x: number, y: number, w: number, hh: number, fill: string) => rect(x, y, w, hh, '#000') + rect(x + 1, y + 1, w - 2, hh - 2, fill);
const FONT = `font-family="Tahoma,'MS Sans Serif',Arial,sans-serif"`;
const KEYS_X = 66;                              // the keyboard's left edge

/** Pixel art from rows of ink letters ('.' leaves a pixel open), one rect per run of a colour. */
function pix(rows: string[], ink: Record<string, string>, x: number, y: number): string {
  let out = '';
  rows.forEach((row, r) => {
    for (let c = 0; c < row.length;) {
      let end = c + 1;
      while (end < row.length && row[end] === row[c]) end++;
      if (row[c] !== '.') out += rect(x + c, y + r, end - c, 1, ink[row[c]]);
      c = end;
    }
  });
  return out;
}

// ---- The files that fly: Win98 file types, 16 x 15 at most ----

/** A sheet with a folded corner. */
const page = (c = '#fff') => rect(0, 0, 9, 15, '#000') + rect(9, 3, 3, 12, '#000') + rect(1, 1, 8, 13, c) + rect(9, 4, 2, 10, c)
  + rect(9, 1, 1, 1, '#000') + rect(10, 2, 1, 1, '#000') + rect(9, 2, 1, 1, '#c0c0c0');
const lines = (c = '#000') => [8, 8, 6, 8, 4].map((w, i) => rect(2, 4 + i * 2, w, 1, c)).join('');
const FILE_ART: Record<string, () => string> = {
  txt: () => page() + lines() + rect(2, 0, 1, 2, '#808080') + rect(4, 0, 1, 2, '#808080') + rect(6, 0, 1, 2, '#808080'),
  doc: () => page() + rect(6, 4, 4, 1, '#000') + rect(6, 6, 4, 1, '#000') + rect(2, 11, 8, 1, '#000') + rect(1, 3, 5, 7, '#000080')
    + rect(2, 4, 1, 4, '#fff') + rect(3, 7, 1, 2, '#fff') + rect(4, 4, 1, 4, '#fff'),
  xls: () => page() + rect(2, 3, 8, 10, '#008000') + rect(2, 6, 8, 1, '#fff') + rect(2, 9, 8, 1, '#fff') + rect(5, 3, 1, 10, '#fff') + rect(8, 3, 1, 10, '#fff'),
  bmp: () => page() + rect(2, 4, 8, 5, '#00ffff') + rect(7, 5, 2, 2, '#ffff00') + rect(2, 8, 8, 2, '#008000') + rect(3, 7, 3, 1, '#008000')
    + rect(2, 11, 2, 2, '#ff0000') + rect(5, 11, 2, 2, '#0000ff') + rect(8, 11, 2, 2, '#ffff00'),
  wav: () => page() + rect(2, 7, 2, 3, '#808080') + rect(4, 6, 1, 5, '#808080') + rect(5, 5, 1, 7, '#808080') + rect(7, 7, 1, 3, '#000080') + rect(9, 5, 1, 7, '#000080'),
  mid: () => page() + rect(4, 4, 5, 1, '#000') + rect(4, 4, 1, 7, '#000') + rect(8, 4, 1, 6, '#000') + rect(2, 10, 3, 2, '#000') + rect(6, 9, 3, 2, '#000'),
  htm: () => page() + rect(3, 5, 6, 6, '#0000ff') + rect(4, 4, 4, 8, '#0000ff') + rect(4, 5, 2, 2, '#00ff00') + rect(6, 8, 2, 2, '#00ff00') + rect(2, 13, 6, 1, '#000080'),
  hlp: () => box(0, 1, 12, 13, '#800080') + rect(1, 2, 2, 11, '#400040') + rect(5, 4, 4, 1, '#ffff00') + rect(8, 5, 1, 2, '#ffff00')
    + rect(6, 7, 2, 1, '#ffff00') + rect(6, 8, 1, 2, '#ffff00') + rect(6, 11, 1, 1, '#ffff00'),
  ini: () => page() + lines('#c0c0c0') + rect(4, 6, 5, 5, '#808080') + rect(6, 5, 1, 7, '#808080') + rect(3, 8, 7, 1, '#808080') + rect(6, 8, 1, 1, '#fff'),
  bat: () => box(0, 1, 13, 12, '#000') + rect(1, 2, 11, 2, '#c0c0c0') + rect(2, 6, 1, 1, '#fff') + rect(3, 7, 1, 1, '#fff') + rect(2, 8, 1, 1, '#fff')
    + rect(5, 8, 3, 1, '#fff') + rect(2, 10, 6, 1, '#c0c0c0'),
  exe: () => box(0, 1, 13, 12, '#fff') + rect(1, 2, 11, 3, '#000080') + rect(9, 3, 2, 1, '#c0c0c0') + rect(2, 7, 9, 1, '#c0c0c0') + rect(2, 9, 6, 1, '#c0c0c0'),
  zip: () => page('#ffff00') + [0, 1, 2, 3, 4, 5].map(i => rect(4 + (i % 2), 2 + i * 2, 2, 1, '#000')).join('') + box(3, 11, 5, 3, '#c0c0c0'),
  dll: () => page() + rect(2, 4, 5, 5, '#808080') + rect(4, 3, 1, 7, '#808080') + rect(1, 6, 7, 1, '#808080') + rect(4, 6, 1, 1, '#fff')
    + rect(6, 9, 4, 4, '#000080') + rect(7, 8, 2, 6, '#000080') + rect(5, 10, 6, 2, '#000080') + rect(7, 10, 2, 2, '#fff'),
  ttf: () => page() + rect(2, 4, 5, 2, '#000080') + rect(4, 4, 1, 7, '#000080') + rect(5, 7, 5, 2, '#808080') + rect(7, 7, 1, 6, '#808080'),
  avi: () => box(0, 1, 13, 13, '#000') + rect(3, 2, 7, 11, '#fff') + rect(3, 5, 7, 1, '#000') + rect(3, 9, 7, 1, '#000')
    + [2, 5, 8, 11].map(y => rect(1, y, 1, 2, '#fff') + rect(11, y, 1, 2, '#fff')).join('') + rect(5, 6, 3, 3, '#ff0000'),
  frm: () => box(0, 1, 16, 13, '#c0c0c0') + rect(1, 2, 14, 3, '#000080') + rect(12, 3, 2, 1, '#c0c0c0') + rect(3, 7, 7, 2, '#fff') + rect(9, 10, 5, 2, '#808080'),
  bas: () => page() + rect(2, 4, 6, 1, '#000080') + rect(4, 6, 5, 1, '#000') + rect(4, 8, 6, 1, '#008000') + rect(4, 10, 3, 1, '#000') + rect(2, 12, 5, 1, '#000080'),
  vbp: () => box(2, 0, 11, 8, '#c0c0c0') + rect(3, 1, 9, 2, '#800000') + box(0, 5, 11, 9, '#c0c0c0') + rect(1, 6, 9, 2, '#000080')
    + rect(2, 9, 3, 3, '#ff0000') + rect(6, 9, 3, 3, '#ffff00'),
  folder: () => rect(0, 2, 6, 2, '#000') + rect(1, 3, 4, 1, '#ffff00') + box(0, 4, 14, 10, '#ffff00') + rect(1, 5, 12, 1, '#fff') + rect(1, 12, 12, 1, '#808000'),
  floppy: () => box(0, 1, 13, 13, '#000080') + rect(3, 2, 6, 4, '#c0c0c0') + rect(6, 3, 2, 2, '#000080') + rect(2, 8, 9, 5, '#fff') + rect(3, 10, 6, 1, '#808080'),
  plane: () => '<polygon points="0,6 16,0 10,12 7,8" fill="#fff" stroke="#000"/><polyline points="16,0 7,8" stroke="#000" fill="none"/>',
};
/** The file types that belong to each kind of work, and the ones that turn up in between whatever is being made. */
const FILES_FOR: Record<AiWork, string[]> = {
  form: ['frm', 'vbp', 'exe', 'frm'],
  code: ['bas', 'txt', 'bat', 'bas', 'ini', 'dll'],
  plan: ['doc', 'xls', 'hlp', 'folder'],
  text: ['txt', 'doc', 'htm'],
  image: ['bmp', 'bmp', 'avi'],
  sound: ['wav', 'mid'],
};
const SPICE = ['zip', 'floppy', 'ttf', 'plane'];

/** The file type of the `n`th file launched while `kind` is being made: every sixth is one of the others. */
export function fileFor(kind: AiWork, n: number): string {
  const extra = Math.floor(n / 6);
  if (n % 6 === 5) return SPICE[extra % SPICE.length];
  const list = FILES_FOR[kind];
  return list[(n - extra) % list.length];
}
export const fileArt = (file: string): string => (FILE_ART[file] ?? FILE_ART.txt)();

// ---- The desktop: icons, and the tray beside the clock ----

/** My Computer, Recycle Bin and the project, down the left edge. */
export function iconsMarkup(): string {
  const label = (y: number, t: string) => `<text x="24" y="${y}" ${FONT} font-size="7" fill="#fff" text-anchor="middle">${t}</text>`;
  const at = (y: number, art: string) => `<g transform="translate(17 ${y})">${art}</g>`;
  return at(6, box(0, 0, 14, 10, '#c0c0c0') + rect(2, 2, 10, 6, '#008080') + rect(4, 10, 6, 2, '#808080') + box(1, 12, 12, 3, '#c0c0c0')) + label(29, 'My Computer')
    + at(36, box(2, 2, 10, 12, '#c0c0c0') + rect(1, 1, 12, 2, '#000') + rect(5, 5, 1, 7, '#808080') + rect(8, 5, 1, 7, '#808080')) + label(58, 'Recycle Bin')
    + at(65, box(0, 0, 14, 12, '#c0c0c0') + rect(1, 1, 12, 3, '#000080') + rect(3, 6, 3, 3, '#ff0000') + rect(8, 6, 3, 3, '#0000ff')) + label(86, 'Project1');
}

/** Behind the robot: a bird that crosses the sky, and paper sticking out of the Recycle Bin once something was thrown. */
export function backArt(tick: number, binned: boolean): string {
  let out = binned ? `<g transform="translate(17 36)">${box(4, -2, 5, 5, '#fff')}${rect(2, 2, 10, 2, '#000')}</g>` : '';
  const x = Math.floor((tick * 1.5) % (W + 420)) - 20;
  if (x < W + 10) {
    const y = 18 + Math.abs(Math.floor(tick / 3) % 12 - 6), flap = tick % 6 < 3 ? 0 : 2;
    out += rect(x, y + flap, 3, 1, '#000') + rect(x + 3, y + 1, 2, 1, '#000') + rect(x + 5, y + flap, 3, 1, '#000');
  }
  return out;
}

/** The tray, drawn from its left edge on the taskbar: a speaker that sounds while tokens flow, and the modem's two lights. */
export function trayArt(tick: number, m: Mood, flowing: boolean): string {
  return rect(0, 7, 2, 3, '#000') + rect(2, 6, 1, 5, '#000') + rect(3, 5, 1, 7, '#000') + (flowing && tick % 4 < 2 ? rect(5, 6, 1, 5, '#000') : '')
    + box(9, 5, 9, 7, '#404040') + rect(11, 7, 2, 2, m !== 'stalled' && tick % 2 ? '#00ff00' : '#004000') + rect(14, 7, 2, 2, flowing && tick % 3 === 0 ? '#ff0000' : '#400000');
}

// ---- The robot's place: chair, desk, and what stands on and under it ----

/** The office chair the robot sits on, behind it. */
export function chairMarkup(g: Geo): string {
  const { hx, hy, ground } = g;
  return box(hx - 9, hy + 30, 5, 28, '#000080') + box(hx - 8, hy + 56, 54, 5, '#000080')
    + rect(hx + 18, hy + 61, 4, ground - 3 - hy - 61, '#404040') + box(hx + 4, ground - 4, 32, 4, '#404040');
}

/** The desk and the things that stand still: drawers, the PC under it, the bin, keyboard, mouse, mug, out tray, floppies,
 *  lamp and cactus. */
export function deskMarkup(g: Geo): string {
  const d = g.deskY, f = g.ground;
  let keys = box(KEYS_X, d - 4, 34, 5, '#c0c0c0');
  for (let i = 0; i < 8; i++) keys += rect(KEYS_X + 2 + i * 4, d - 3, 2, 1, '#808080') + rect(KEYS_X + 3 + i * 4, d - 1, 2, 1, '#808080');
  return box(60, d, W - 63, 5, '#a0622d') + rect(61, d + 1, W - 65, 1, '#c88a4a') + box(64, d + 5, 5, 21, '#804a1a') + box(W - 12, d + 5, 5, 21, '#804a1a')
    + box(140, d + 5, 44, 16, '#a0622d') + rect(158, d + 11, 8, 2, '#000')
    + box(268, f - 20, 20, 20, '#c0c0c0') + rect(271, f - 17, 14, 3, '#808080') + rect(271, f - 12, 14, 1, '#808080') + rect(276, f - 6, 2, 2, '#00ff00')
    + box(204, f - 14, 16, 14, '#808080') + rect(208, f - 12, 1, 10, '#404040') + rect(212, f - 12, 1, 10, '#404040') + rect(216, f - 12, 1, 10, '#404040')
    + keys + rect(100, d - 2, 4, 1, '#000') + box(104, d - 4, 7, 4, '#c0c0c0')
    + box(118, d - 9, 8, 9, '#fff') + rect(126, d - 7, 2, 1, '#000') + rect(127, d - 7, 1, 4, '#000') + rect(126, d - 4, 2, 1, '#000') + rect(120, d - 7, 4, 1, '#804000')
    + box(134, d - 3, 22, 3, '#808080')
    + box(160, d - 3, 12, 3, '#000080') + box(161, d - 5, 12, 3, '#800000') + box(159, d - 7, 12, 3, '#008000')
    + box(190, d - 3, 12, 3, '#404040') + rect(195, d - 24, 2, 21, '#404040') + rect(195, d - 25, 12, 2, '#404040') + box(204, d - 26, 14, 8, '#008000')
    + rect(231, d - 15, 3, 9, '#008000') + rect(228, d - 12, 3, 2, '#008000') + rect(228, d - 14, 1, 2, '#008000') + rect(234, d - 10, 3, 2, '#008000')
    + rect(236, d - 12, 1, 2, '#008000') + box(227, d - 6, 10, 6, '#a04020');
}

/** A yellow note on the monitor's bezel, drawn from the monitor's corner. */
export const postIt = (): string => box(63, 4, 10, 10, '#ffff00') + rect(65, 7, 5, 1, '#000') + rect(65, 10, 4, 1, '#000');

/** What moves on the desk: steam from the mug, the out tray that fills with the answer (`step`), the lamp's light, the
 *  disk light, and the paper balls in the bin. */
export function propsArt(g: Geo, s: { tick: number; step: number; binFill: number; mood: Mood; flowing: boolean }): string {
  const d = g.deskY, f = g.ground, t = s.tick;
  let out = rect(120 + (Math.floor(t / 3) % 2), d - 12 - (Math.floor(t / 2) % 4), 1, 2, '#fff') + rect(123 - (Math.floor(t / 3) % 2), d - 13 - (Math.floor(t / 2 + 2) % 4), 1, 2, '#fff');
  const stack = Math.min(10, Math.floor(s.step / 30));
  for (let i = 0; i < stack; i++) out += rect(136, d - 4 - i, 18, 1, i % 2 ? '#c0c0c0' : '#fff');
  const lamp = s.mood !== 'stalled' && !(s.mood === 'hurry' && t % 5 === 0);
  if (lamp) out += `<polygon points="206,${d - 18} 216,${d - 18} 228,${d} 196,${d}" fill="#ffff00" opacity=".22"/>`;
  out += rect(207, d - 18, 8, 1, lamp ? '#ffff00' : '#808000') + rect(272, f - 6, 2, 2, s.flowing && t % 2 ? '#ff0000' : '#800000');
  for (let i = 0; i < s.binFill; i++) out += box(205 + (i * 4) % 11, f - 18 - (i > 2 ? 3 : 0), 5, 5, '#fff');
  return out;
}

/** Where a paper ball thrown at the bin is, `t` of the way (0 to 1). */
export function ballArt(g: Geo, t: number): string {
  const x0 = g.hx + 48, y0 = g.hy + 20;
  return box(Math.round(x0 + t * (209 - x0)), Math.round(y0 + t * (g.ground - 16 - y0) - 120 * t * (1 - t)), 5, 5, '#fff');
}

/** The robot's arms. The right one types; the left one waves while the server is reached, scratches the head while thinking
 *  and points up at an idea, props the head when nothing comes in, lifts when a file is thrown, and types too in a hurry. */
export function armsArt(g: Geo, m: Mood, tick: number, idea: boolean, flowing: boolean, threw: boolean): string {
  const { hx, hy } = g, ky = g.deskY - 7;
  const arm = (sx: number, sy: number, ex: number, ey: number, ox: number): string => {
    const p = `${sx},${sy} ${Math.round((sx + ex) / 2) + ox},${Math.round((sy + ey) / 2) + 4} ${ex},${ey}`;
    return `<polyline points="${p}" fill="none" stroke="#000" stroke-width="5"/><polyline points="${p}" fill="none" stroke="#c0c0c0" stroke-width="3"/>` + box(ex - 3, ey - 3, 7, 7, '#808080');
  };
  let right = [KEYS_X + 8, ky], left = [hx - 8, hy + 58];
  if (m === 'writing') {
    if (flowing) right = [KEYS_X + 6 + [0, 8, 16, 4, 20, 12][tick % 6], ky - (tick % 2)];
    if (threw) left = [hx - 10, hy + 12];
  } else if (m === 'hurry') {
    right = [KEYS_X + 14 + [0, 8, 16, 4][tick % 4], ky - (tick % 2)];
    left = [KEYS_X + 3 + [6, 0, 10, 4][tick % 4], ky - ((tick + 1) % 2)];
  } else if (m === 'thinking') left = idea ? [hx - 10, hy - 12] : [hx - 8, hy + 4 + [0, 1, 2, 1][Math.floor(tick / 2) % 4]];
  else if (m === 'waiting') left = [hx - 10 + [0, 2, 4, 2][Math.floor(tick / 3) % 4], hy + 8];
  else { right = [KEYS_X + 8, ky - (tick % 8 < 2 ? 2 : 0)]; left = [hx - 6, hy + 30]; }
  return arm(hx - 2, hy + 45, left[0], left[1], m === 'hurry' ? 0 : -4) + arm(hx + 42, hy + 45, right[0], right[1], 0);
}

// ---- The sheep ----

const SHEEP_INK: Record<string, string> = {
  k: '#000', Y: '#fffbd0', y: '#fdf3a0', o: '#cfc878', O: '#a8a25c', p: '#b030b8', P: '#5c1070', f: '#f8b890', F: '#e09468', w: '#fff', r: '#f07838',
};
const SHEEP_W = 22, SHEEP_H = 19;
/** The sheep, looking right: pale wool, a curled purple horn, a peach face. */
const SHEEP = [
  '......kkkkkkk.........', '....kkYYYYYYYkk.......', '...kYYYYYYYYYYYk......', '..kYYYYYkkkkkYYYk.....', '.kYYYYYkpppppkYYkk....',
  '.kyyyykpPpPppPkfwwk...', 'kyyyyykpPkkkppkfwkkk..', 'kyyyyykppkffkkffwkwk..', 'kyyyyykpPpkfffffkkkfk.', 'kyyyyyykpppkfffffffffk',
  'kyyyyyyykkkyykffffffFk', 'kyyyyyyyyyyyykfffffFFk', 'kooyyyyyyyyyyykfffFFk.', '.koooyoyoyyyyyykkkkk..', '.kooooooooooyook......',
  '..kOoooooooooOk.......', '...kkOOOOOOOkk........',
];
const SHUT_EYE: Record<number, string> = { 5: '.kyyyykpPpPppPkfffk...', 6: 'kyyyyykpPkkkppkfkkkk..', 7: 'kyyyyykppkffkkfffffk..' };
const SHEEP_ASLEEP = SHEEP.map((row, i) => SHUT_EYE[i] ?? row);
const SHEEP_LEGS = [['.....rr.....rr........', '....rrrr...rrrr.......'], ['......rr...rr.........', '.....rrrr.rrrr........']];

type SheepAct = 'walk' | 'run' | 'fall' | 'graze' | 'sit' | 'yawn' | 'sleep';
/** A visiting sheep: its top left corner, the way it looks, and what it still has to do (walk or run to an x, fall to a y,
 *  or do something for a number of ticks). */
export interface Sheep { x: number; y: number; dir: number; vy: number; todo: [SheepAct, number][] }

/** The top edge of something the sheep can stand on: a game's window. */
export interface Perch { x: number; y: number; w: number }

/** A sheep on its way in, on the `n`th of its routes; `r` (0 to 1) varies where it stops. With a `perch` it drops onto that,
 *  walks its top edge from end to end, naps there, and steps off the edge to the floor. */
export function newSheep(g: Geo, n: number, r: number, perch?: Perch | null): Sheep {
  const floor = g.ground - SHEEP_H, desk = g.deskY - SHEEP_H, top = g.my - SHEEP_H, stop = Math.round(r * 50);
  if (perch) {
    const on = perch.y - SHEEP_H, end = perch.x + perch.w - SHEEP_W - 2;
    return { x: Math.min(end, perch.x + 30), y: -SHEEP_H - 2, dir: -1, vy: 0, todo: [
      ['fall', on], ['walk', perch.x + 2], ['sit', 20], ['walk', end], ['graze', 25], ['yawn', 12], ['sleep', 45], ['walk', perch.x - SHEEP_W - 1],
      ['fall', floor], ['walk', -SHEEP_W - 4],
    ] };
  }
  const route = n % 3;
  if (route === 0) {
    // from the sky onto the monitor, off its edge onto the desk, off the desk onto the floor, and out
    return { x: g.mx + 25, y: -SHEEP_H - 2, dir: -1, vy: 0, todo: [
      ['fall', top], ['walk', g.mx + 2], ['graze', 25], ['walk', g.mx + 48], ['sit', 20], ['yawn', 12], ['sleep', 45], ['walk', g.mx - SHEEP_W - 1],
      ['fall', desk], ['walk', 120 + stop], ['graze', 25], ['run', 60 - SHEEP_W], ['fall', floor], ['walk', -SHEEP_W - 4],
    ] };
  }
  if (route === 1) return { x: W + 4, y: floor, dir: -1, vy: 0, todo: [['walk', 170 + stop], ['graze', 28], ['walk', 110], ['yawn', 12], ['sleep', 45], ['run', -SHEEP_W - 4]] };
  return { x: -SHEEP_W - 4, y: floor, dir: 1, vy: 0, todo: [['walk', 80 + stop], ['sit', 25], ['walk', 190], ['graze', 25], ['run', W + 6]] };
}

/** What the sheep stood on is gone or has moved: it falls to the floor and runs off. */
export function dropSheep(s: Sheep, g: Geo): void {
  if (s.y < g.ground - SHEEP_H) s.todo = [['fall', g.ground - SHEEP_H], ['run', -SHEEP_W - 4]];
}

/** One tick of the sheep; false once it has left. */
export function stepSheep(s: Sheep): boolean {
  const act = s.todo[0];
  if (!act) return false;
  if (act[0] === 'walk' || act[0] === 'run') {
    const speed = act[0] === 'run' ? 5 : 2;
    s.dir = act[1] < s.x ? -1 : 1;
    if (Math.abs(act[1] - s.x) <= speed) { s.x = act[1]; s.todo.shift(); } else s.x += s.dir * speed;
  } else if (act[0] === 'fall') {
    s.vy = Math.min(8, s.vy + 1);
    s.y += s.vy;
    if (s.y >= act[1]) { s.y = act[1]; s.vy = 0; s.todo.shift(); }
  } else if (--act[1] <= 0) s.todo.shift();
  return s.todo.length > 0;
}

export function sheepArt(s: Sheep, tick: number): string {
  const act: SheepAct = s.todo[0]?.[0] ?? 'walk';
  const down = act === 'sleep' || act === 'sit';
  let out = pix(act === 'sleep' ? SHEEP_ASLEEP : SHEEP, SHEEP_INK, 0, down ? 2 : act === 'graze' ? Math.floor(tick / 3) % 2 : 0);
  if (!down) out += pix(SHEEP_LEGS[act === 'run' ? tick % 2 : act === 'walk' ? Math.floor(tick / 2) % 2 : 0], SHEEP_INK, 0, 17);
  if (act === 'yawn') out += rect(17, 11, 3, 2, '#800000');
  if (act === 'graze') out += rect(22, 17, 1, 2, '#00ff00') + rect(24, 16, 1, 3, '#00ff00') + rect(26, 17, 1, 2, '#00ff00');
  if (act === 'run') out += rect(-6, 6, 4, 1, '#fff') + rect(-5, 11, 3, 1, '#fff');
  if (act === 'sleep') { const y = -Math.floor(tick / 3) % 5; out += rect(22, y, 3, 1, '#fff') + rect(23, y + 1, 1, 1, '#fff') + rect(22, y + 2, 3, 1, '#fff'); }
  const x = Math.round(s.x), y = Math.round(s.y);
  return s.dir > 0 ? `<g transform="translate(${x} ${y})">${out}</g>` : `<g transform="translate(${x + SHEEP_W} ${y}) scale(-1 1)">${out}</g>`;
}
