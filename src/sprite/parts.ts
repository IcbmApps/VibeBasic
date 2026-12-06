// Sprites built from parts: the `animal` and `person` presets take words for their parts ("sprite:animal:ears=pointy,snout=yes,
// tail=curly,color=pink" is a pig; "sprite:person:hat=pointy,robe=yes,beard=yes,item=staff" a wizard) and draw the pixels from them.
// A small model describes a figure well but cannot draw a grid: here it only names the parts.
//
// Each builder gives template rows in the preset language (presets.ts): # body (color), a accent (color2), and the fixed
// materials (e eye white, o pupil, k near black, w white, y gold, s skin, h brown, g steel).

import type { FrameDef } from './presets';

/** The parts of a preset and the words each takes, the default first. */
export type PartDefs = Readonly<Record<string, readonly string[]>>;

/** The parts of a preset as the AI is told them: "body (round|long|small|tall), head (...)". */
export const partsText = (defs: PartDefs): string => Object.entries(defs).map(([k, w]) => `${k} (${w.join('|')})`).join(', ');

export type Rand = (x: number, y: number, salt: number) => number;

export interface Built { template: string[]; frames: FrameDef[]; extra?: [number, number, string][]; mirror?: 'x' | 'none' }

// ---------------------------------------------------------------------------------------------------------------
// A canvas to draw a figure on, cropped to what was drawn.

const SIZE = 48;

class Canvas {
  readonly cells: string[][] = Array.from({ length: SIZE }, () => Array<string>(SIZE).fill('.'));
  set(x: number, y: number, ch: string): void {
    const X = Math.round(x), Y = Math.round(y);
    if (X >= 0 && Y >= 0 && X < SIZE && Y < SIZE) this.cells[Y][X] = ch;
  }
  get(x: number, y: number): string { return this.cells[Math.round(y)]?.[Math.round(x)] ?? '.'; }
  /** The pixels whose centres are inside the ellipse. */
  ellipse(cx: number, cy: number, rx: number, ry: number, ch: string): void {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      if (((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1) this.set(x, y, ch);
    }
  }
  rect(x0: number, y0: number, w: number, h: number, ch: string): void {
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) this.set(x, y, ch);
  }
  /** The first drawn row of a column (SIZE when none). */
  top(x: number): number { for (let y = 0; y < SIZE; y++) if (this.get(x, y) !== '.') return y; return SIZE; }
  bottom(x: number): number { for (let y = SIZE - 1; y >= 0; y--) if (this.get(x, y) !== '.') return y; return -1; }
}

/** The canvases cropped to the box around everything drawn on any of them, as rows. */
function crop(canvases: Canvas[]): string[][] {
  let x0 = SIZE, y0 = SIZE, x1 = -1, y1 = -1;
  for (const c of canvases) c.cells.forEach((row, y) => row.forEach((ch, x) => {
    if (ch === '.') return;
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
  }));
  if (x1 < 0) return canvases.map(() => ['.']);
  return canvases.map(c => c.cells.slice(y0, y1 + 1).map(row => row.slice(x0, x1 + 1).join('')));
}

// ---------------------------------------------------------------------------------------------------------------
// animal: a four-legged (or two-legged) animal seen from the side, facing right.

export const ANIMAL_PARTS: PartDefs = {
  body: ['round', 'long', 'small', 'tall'],
  head: ['round', 'big', 'long'],
  ears: ['pointy', 'round', 'long', 'floppy', 'none'],
  tail: ['short', 'long', 'curly', 'fluffy', 'none'],
  legs: ['4', '2', '0'],
  wings: ['no', 'yes'],
  horns: ['no', 'yes'],
  spikes: ['no', 'yes'],
  snout: ['no', 'yes'],
  markings: ['belly', 'spots', 'stripes', 'none'],
};

const BODIES: Record<string, { rx: number; ry: number; leg: number }> = {
  round: { rx: 6, ry: 3.5, leg: 2 }, long: { rx: 7, ry: 2.6, leg: 3 }, small: { rx: 4.2, ry: 2.6, leg: 2 }, tall: { rx: 5.5, ry: 3, leg: 5 },
};

interface AnimalPose { step: -1 | 0 | 1; nod: boolean; wingUp: boolean }

function drawAnimal(p: Record<string, string>, rand: Rand, detail: number, pose: AnimalPose): Canvas {
  const c = new Canvas();
  const B = BODIES[p.body] ?? BODIES.round;
  const ground = 36, leg = p.legs === '0' ? 0 : B.leg;
  const cx = 20, cy = ground - leg - B.ry;
  const left = Math.round(cx - B.rx), right = Math.round(cx + B.rx) - 1;

  // tail, behind the body
  const ty = Math.round(cy - B.ry * 0.45);
  const tail: [number, number][] = {
    short: [[left - 1, ty], [left - 2, ty - 1]],
    long: [[left - 1, ty], [left - 1, ty + 1], [left - 2, ty + 1], [left - 3, ty + 1], [left - 3, ty + 2], [left - 4, ty + 2], [left - 5, ty + 2], [left - 6, ty + 1], [left - 7, ty]],
    curly: [[left - 1, ty], [left - 2, ty], [left - 3, ty - 1], [left - 2, ty - 2], [left - 1, ty - 2]],
    fluffy: [],
    none: [],
  }[p.tail] as [number, number][] ?? [];
  for (const [x, y] of tail) c.set(x, y, '#');
  if (p.tail === 'fluffy') { c.ellipse(left - 1.5, ty - 1.5, 2.2, 2.8, '#'); c.set(left - 3, ty - 3, 'a'); c.set(left - 2, ty - 4, 'a'); }

  // legs, then the body over their tops
  const legTop = Math.round(cy + B.ry) - 1;
  if (p.legs === '4') {
    const back = Math.round(cx - B.rx * 0.6), front = Math.round(cx + B.rx * 0.4);
    for (const [x, dir] of [[back, -1], [front, 1]] as const) {
      for (let y = legTop; y < ground; y++) {
        const shift = y === ground - 1 ? pose.step * dir : 0;
        c.set(x + shift, y, '#'); c.set(x + 1 + shift, y, '#');
      }
    }
  } else if (p.legs === '2') {
    for (const [x, lift] of [[Math.round(cx - 1.5), pose.step === 1], [Math.round(cx + 0.5), pose.step === -1]] as const) {
      for (let y = legTop; y < ground - (lift ? 1 : 0); y++) c.set(x, y, '#');
      c.set(x + 1, ground - 1 - (lift ? 1 : 0), '#');
    }
  }
  c.ellipse(cx, cy, B.rx, B.ry, '#');

  // markings on the body
  const bodyCells: [number, number][] = [];
  for (let y = 0; y < SIZE; y++) for (let x = left; x <= right; x++) if (c.get(x, y) === '#' && ((x + 0.5 - cx) / B.rx) ** 2 + ((y + 0.5 - cy) / B.ry) ** 2 <= 1) bodyCells.push([x, y]);
  for (const [x, y] of bodyCells) {
    const mark = p.markings === 'belly' ? y + 0.5 > cy + B.ry * 0.25
      : p.markings === 'spots' ? rand(x >> 1, y >> 1, 7) < 0.15 + detail * 0.35
        : p.markings === 'stripes' ? (x - left) % 3 === 1 && y + 0.5 < cy + B.ry * 0.4
          : false;
    if (mark) c.set(x, y, 'a');
  }

  // spikes along the back
  if (p.spikes === 'yes') for (let x = left + 1; x <= right - 1; x += 2) c.set(x, c.top(x) - 1, 'a');

  // wings on the back
  if (p.wings === 'yes') {
    const wx = Math.round(cx - 2), top = c.top(Math.round(cx));
    const rows = pose.wingUp ? ['.....a', '....aa', '...aaa', '..aaaa', '.aaaa.', 'aaaa..'] : ['aaaaa', '.aaaa', '..aaa', '...aa'];
    const y0 = pose.wingUp ? top - rows.length + 1 : top;
    rows.forEach((r, dy) => [...r].forEach((ch, dx) => { if (ch !== '.') c.set(wx + dx, y0 + dy, ch); }));
  }

  // the head, at the top front of the body
  const big = p.head === 'big', long = p.head === 'long';
  const hrx = big ? 3.6 : long ? 3.6 : 2.7, hry = big ? 3.6 : long ? 2.5 : 2.7;
  const hx = cx + B.rx - (long ? 0.2 : 0.8), hy = cy - B.ry * 0.55 - (big ? 1.2 : 0.6) + (pose.nod ? 1 : 0);
  c.ellipse(hx, hy, hrx, hry, '#');
  const front = Math.round(hx + hrx) - 1, eyeY = Math.round(hy - hry * 0.3);
  const eyeX = Math.round(hx + hrx * 0.25);
  if (big) { c.set(eyeX - 1, eyeY, 'e'); c.set(eyeX, eyeY, 'o'); c.set(eyeX - 1, eyeY - 1, 'e'); c.set(eyeX, eyeY - 1, 'e'); }
  else c.set(eyeX, eyeY, 'o');
  if (p.snout === 'yes') {
    const sy = Math.round(hy);
    c.set(front, sy, 'a'); c.set(front + 1, sy, 'a'); c.set(front, sy + 1, 'a'); c.set(front + 1, sy + 1, 'a'); c.set(front + 1, sy, 'k');
  } else {
    c.set(front, Math.round(hy + (long ? 0 : 0.4)), 'k');
  }

  // ears and horns on the head
  const ear = (x: number) => {
    const t = c.top(x);
    if (p.ears === 'pointy') { c.set(x, t - 1, '#'); c.set(x + 1, t - 1, '#'); c.set(x, t - 2, '#'); }
    else if (p.ears === 'round') { c.set(x, t - 1, '#'); c.set(x + 1, t - 1, '#'); c.set(x, t - 2, '#'); c.set(x + 1, t - 2, '#'); }
    else if (p.ears === 'long') { for (let k = 1; k <= 4; k++) { c.set(x, t - k, '#'); c.set(x + 1, t - k, k > 1 && k < 4 ? 'a' : '#'); } }
  };
  const earX = Math.round(hx - hrx * 0.55);
  if (p.ears === 'floppy') {
    const t = c.top(earX) + 1;
    for (let k = 0; k < 3; k++) { c.set(earX, t + k, 'a'); c.set(earX - 1, t + k, 'a'); }
  } else if (p.ears === 'pointy' || p.ears === 'long') { ear(earX - 1); ear(earX + 2); }
  else ear(earX);
  if (p.horns === 'yes') {
    const x = Math.round(hx + 0.3), t = c.top(x);
    c.set(x, t - 1, 'g'); c.set(x + 1, t - 2, 'g'); c.set(x + 1, t - 1, 'g');
  }
  return c;
}

export function buildAnimal(p: Record<string, string>, rand: Rand, detail: number): Built {
  const poses: AnimalPose[] = [
    { step: 0, nod: false, wingUp: true },
    { step: 0, nod: true, wingUp: true },
    { step: 1, nod: false, wingUp: false },
    { step: -1, nod: false, wingUp: true },
  ];
  const [base, ...rest] = crop(poses.map(pose => drawAnimal(p, rand, detail, pose)));
  return { template: base, frames: rest.map(template => ({ template })), mirror: 'none' };
}

// ---------------------------------------------------------------------------------------------------------------
// person: a person seen from the front. Half rows, mirrored like the character presets, then the held item on one side.

export const PERSON_PARTS: PartDefs = {
  hat: ['none', 'pointy', 'crown', 'cap', 'helmet', 'hood', 'tophat'],
  hair: ['short', 'long', 'none'],
  beard: ['no', 'yes'],
  clothes: ['tunic', 'robe', 'dress', 'armor'],
  item: ['none', 'staff', 'wand', 'sword', 'shield'],
};

const HEADS: Record<string, string[]> = {
  short: ['...Hhh', '..hhhh', '..hsss', '..ssos', '...sss'],
  long: ['...Hhh', '..hhhh', '..hsss', '..hsos', '..hsss'],
  none: ['......', '...sss', '..ssss', '..ssos', '...sss'],
};

/** The rows a hat adds on top, and the head rows it replaces (by number). */
const HATS: Record<string, { add: string[]; head?: Record<number, string> }> = {
  none: { add: [] },
  pointy: { add: ['.....a', '....aa', '....aa', '...aaa', '...aaa'], head: { 0: '.aaaaa' } },
  crown: { add: ['..y.y.'], head: { 0: '..yyyy' } },
  cap: { add: ['...aaa'], head: { 0: '..aaaa' } },
  helmet: { add: ['...ggg'], head: { 0: '..gggg', 1: '.ggggg', 2: '.ggsss' } },
  hood: { add: ['...aaa'], head: { 0: '..aaaa', 1: '.aaaaa', 2: '.aasss', 3: '.aasos', 4: '.aasss' } },
  tophat: { add: ['...kkk', '...kkk', '...kak'], head: { 0: '.kkkkk' } },
};

/** The rows below the head, and how many of them are legs (they step when walking). */
const CLOTHES: Record<string, { rows: string[]; legs: number }> = {
  tunic: { rows: ['..####', '.#####', '.s####', '...aaa', '...##.', '...##.', '...kk.'], legs: 3 },
  robe: { rows: ['..####', '.#####', '.s####', '..####', '..####', '.#####', '.#####', '.aaaaa'], legs: 2 },
  dress: { rows: ['..####', '.#####', '.s####', '..aaaa', '..####', '.#####', '######', '...ss.'], legs: 1 },
  armor: { rows: ['..gggg', '.g####', '.s####', '..gggg', '...gg.', '...gg.', '...kk.'], legs: 3 },
};

export function buildPerson(p: Record<string, string>): Built {
  const head = [...(HEADS[p.hair] ?? HEADS.short)];
  const hat = HATS[p.hat] ?? HATS.none;
  for (const [i, r] of Object.entries(hat.head ?? {})) head[Number(i)] = r;
  const clothes = CLOTHES[p.clothes] ?? CLOTHES.tunic;
  const body = [...clothes.rows];
  if (p.hair === 'long' && !['helmet', 'hood'].includes(p.hat)) { body[0] = '..h' + body[0].slice(3); body[1] = '.h' + body[1].slice(2); }
  if (p.beard === 'yes') { head[4] = '..swww'; body[0] = body[0].slice(0, 3) + 'www'; body[1] = body[1].slice(0, 4) + 'ww'; }
  const template = [...hat.add, ...head, ...body];
  // the item, beside the hand on the right (the template is mirrored to 12 columns; the hand is at x = 10)
  const hand = hat.add.length + head.length + 2;
  const extra: [number, number, string][] = [];
  const W = 12;
  if (p.item === 'staff') {
    for (let y = hat.add.length + 1; y < template.length; y++) extra.push([W - 1, y, 'h']);
    extra.push([W - 1, hat.add.length, 'a'], [W - 1, hat.add.length - 1, 'a']);
  } else if (p.item === 'wand') {
    for (let k = 1; k <= 3; k++) extra.push([W - 1, hand - k, 'h']);
    extra.push([W - 1, hand - 4, 'y']);
  } else if (p.item === 'sword') {
    extra.push([W - 1, hand - 1, 'y'], [W - 2, hand - 1, 'y']);
    for (let k = 2; k <= 6; k++) extra.push([W - 1, hand - k, 'w']);
  } else if (p.item === 'shield') {
    for (let y = hand - 1; y <= hand + 2; y++) { extra.push([0, y, 'a'], [1, y, 'a']); }
    extra.push([0, hand, 'y'], [1, hand + 1, 'y']);
  }
  const n = clothes.legs;
  const frames: FrameDef[] = [{ ops: [{ sink: n }] }, { ops: [{ lift: 'l', n }] }, { ops: [{ lift: 'r', n }] }];
  return { template, frames, extra, mirror: 'x' };
}
