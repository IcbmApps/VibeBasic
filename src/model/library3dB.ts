// The model library, second part: animals, furniture, arcade pickups, pirate and western pieces, and emergency vehicles. Built and
// shown like those of library3d.ts, which adds them to LIBRARY.

import { SHAPE, at, limb, blade, wheel, box, bev, cyl, cone, pyr, wedge, dome, sph, zrod, xrod, zcap, u, int, pick, def, spread, humanoid,
  DARK, STEEL, WOOD, LWOOD, GLASS, GOLD, RED, GLOWO, GLOWB, type Color, type R, type Def, type ModelPart, type LibEntry } from './libparts3d';

const D2R = Math.PI / 180;
/** A sphere standing on `b`. */
const ball = (w: number, h: number, d: number, x: number, b: number, z: number, c: Color): ModelPart => sph(w, h, d, x, b + h / 2, z, c);

// ================================================================================================================ Animals ====

interface Beast { len: number; tall: number; wide: number; leg: number; legR: number; neck: number; tilt: number; head: [number, number, number]; tail: number; tailTilt: number }
/** A four-legged animal facing +Z: its parts, and the centre of its head. */
function beast(b: Beast, body: Color, legs: Color, head: Color = body): { p: ModelPart[]; hx: number; hy: number; hz: number } {
  const by = b.leg + b.tall / 2, p: ModelPart[] = [];
  p.push(at(SHAPE.capsule, b.wide, b.len, b.tall, 0, by, 0, body, { pitch: 90 }));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.push(box(b.legR * 2, b.leg + b.tall * 0.3, b.legR * 2, sx * b.wide * 0.3, 0, sz * b.len * 0.33, legs));
  const nz = b.len / 2 - b.tall * 0.3, ny = by + b.tall * 0.2;
  if (b.neck > 0) p.push(limb(SHAPE.capsule, b.tall * 0.22, b.neck, 0, ny, nz, 0, b.tilt, body));
  const hx = 0, hy = ny + Math.cos(b.tilt * D2R) * b.neck, hz = nz + Math.sin(b.tilt * D2R) * b.neck + b.head[2] * 0.25;
  p.push(bev(b.head[0], b.head[1], b.head[2], hx, hy - b.head[1] / 2, hz, head));
  if (b.tail > 0) p.push(limb(SHAPE.capsule, Math.max(0.03, b.tall * 0.08), b.tail, 0, by + b.tall * 0.2, -b.len / 2 + 0.05, 180, b.tailTilt, body));
  return { p, hx, hy, hz };
}
const eyes = (x: number, y: number, z: number, gap: number, size: number, c: Color = '#101010'): ModelPart[] => [-1, 1].map(s => box(size, size, 0.02, x + s * gap, y, z, c));

function dog(r: R): Def {
  const k = u(r, 0.8, 1.2), { p, hy, hz } = beast({ len: 0.75 * k, tall: 0.32 * k, wide: 0.3 * k, leg: 0.32 * k, legR: 0.05 * k, neck: 0.25 * k, tilt: 40, head: [0.24 * k, 0.22 * k, 0.26 * k], tail: 0.3 * k, tailTilt: 40 }, 'main', 'main');
  p.push(box(0.12 * k, 0.1 * k, 0.16 * k, 0, hy - 0.11 * k, hz + 0.17 * k, 'main'), box(0.05 * k, 0.04 * k, 0.03 * k, 0, hy - 0.04 * k, hz + 0.25 * k, '#101010'), ...eyes(0, hy + 0.03 * k, hz + 0.135 * k, 0.06 * k, 0.03 * k));
  const floppy = r() < 0.5;
  for (const s of [-1, 1]) p.push(floppy ? box(0.05 * k, 0.14 * k, 0.08 * k, s * 0.13 * k, hy - 0.08 * k, hz - 0.02 * k, 'second') : at(SHAPE.pyramid, 0.08 * k, 0.12 * k, 0.04 * k, s * 0.08 * k, hy + 0.15 * k, hz - 0.03 * k, 'second'));
  if (r() < 0.5) p.push(box(0.2 * k, 0.04 * k, 0.12 * k, 0, hy - 0.2 * k, hz - 0.1 * k, RED));
  return def(pick(r, ['#a07040', '#3a3028', '#e8dcc8', '#c89048']), '#6a4a30', p);
}

function cat(r: R): Def {
  const k = u(r, 0.85, 1.15), { p, hy, hz } = beast({ len: 0.5 * k, tall: 0.2 * k, wide: 0.18 * k, leg: 0.2 * k, legR: 0.03 * k, neck: 0.12 * k, tilt: 30, head: [0.18 * k, 0.16 * k, 0.15 * k], tail: 0, tailTilt: 0 }, 'main', 'main');
  p.push(limb(SHAPE.capsule, 0.025 * k, 0.4 * k, 0, 0.35 * k, -0.24 * k, 180, 35, 'main'));
  for (const s of [-1, 1]) p.push(at(SHAPE.pyramid, 0.07 * k, 0.09 * k, 0.03 * k, s * 0.055 * k, hy + 0.11 * k, hz - 0.02 * k, 'main'));
  p.push(...eyes(0, hy + 0.02 * k, hz + 0.08 * k, 0.04 * k, 0.03 * k, '#a0e040'), box(0.03 * k, 0.02 * k, 0.02 * k, 0, hy - 0.03 * k, hz + 0.08 * k, '#e08080'));
  return def(pick(r, ['#e08a30', '#3a3a3a', '#a0a0a0', '#f0e8e0']), '#f0f0f0', p);
}

function horse(r: R): Def {
  const { p, hy, hz } = beast({ len: 1.6, tall: 0.65, wide: 0.55, leg: 0.95, legR: 0.07, neck: 0.85, tilt: 32, head: [0.28, 0.3, 0.6], tail: 0.7, tailTilt: 150 }, 'main', 'main');
  p[p.length - 2] = { ...p[p.length - 2], pitch: 25 };   // the head hangs a little
  for (let i = 0; i < 5; i++) p.push(box(0.06, 0.2, 0.15, 0, 1.6 + i * 0.13, 0.55 + i * 0.08, 'second'));
  for (const s of [-1, 1]) p.push(at(SHAPE.pyramid, 0.07, 0.14, 0.05, s * 0.09, hy + 0.12, hz - 0.2, 'main'), box(0.05, 0.05, 0.02, s * 0.14, hy - 0.05, hz - 0.05, '#101010'));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.push(box(0.16, 0.1, 0.18, sx * 0.165, 0, sz * 0.53, '#2a2018'));
  if (r() < 0.5) p.push(bev(0.6, 0.12, 0.55, 0, 1.6, 0.1, '#5a3a20'), box(0.04, 0.45, 0.05, -0.3, 1.2, 0.1, DARK));
  return def(pick(r, ['#8a5a30', '#3a2a20', '#e8e0d0', '#a0a0a0']), '#2a2018', p);
}

function cow(r: R): Def {
  const { p, hy, hz } = beast({ len: 1.7, tall: 0.85, wide: 0.75, leg: 0.6, legR: 0.08, neck: 0.25, tilt: 70, head: [0.4, 0.42, 0.5], tail: 0.75, tailTilt: 165 }, 'main', 'main');
  for (let i = 0; i < int(r, 3, 6); i++) { const s = r() < 0.5 ? -1 : 1; p.push(sph(0.08, u(r, 0.3, 0.5), u(r, 0.3, 0.6), s * 0.36, u(r, 0.9, 1.3), u(r, -0.6, 0.6), 'second')); }
  p.push(box(0.36, 0.2, 0.08, 0, hy - 0.42, hz + 0.25, '#e8a0a0'), sph(0.3, 0.18, 0.3, 0, 0.6, -0.3, '#e8a0a0'));
  for (const s of [-1, 1]) p.push(limb(SHAPE.cone, 0.035, 0.2, s * 0.17, hy - 0.02, hz - 0.15, s * 90, 60, '#e8e0c8'), box(0.14, 0.06, 0.06, s * 0.27, hy - 0.12, hz - 0.15, 'main'));
  p.push(...eyes(0, hy - 0.12, hz + 0.25, 0.12, 0.05));
  return def('#f0f0ec', '#202020', p);
}

function pig(r: R): Def {
  const { p, hy, hz } = beast({ len: 0.9, tall: 0.5, wide: 0.5, leg: 0.18, legR: 0.05, neck: 0, tilt: 0, head: [0.36, 0.34, 0.3], tail: 0, tailTilt: 0 }, 'main', 'main');
  p.push(zrod(0.08, 0.08, 0, hy - 0.2, hz + 0.18, 'second'), ...eyes(0, hy - 0.2, hz + 0.225, 0.03, 0.025, '#802040'), ...eyes(0, hy - 0.08, hz + 0.155, 0.09, 0.035));
  for (const s of [-1, 1]) p.push(at(SHAPE.pyramid, 0.1, 0.12, 0.04, s * 0.12, hy + 0.04, hz - 0.05, 'main', { roll: -s * 30 }));
  p.push(at(SHAPE.cylinder, 0.1, 0.02, 0.1, 0, 0.5, -0.47, 'second', { pitch: 70 }));
  if (r() < 0.4) p.push(sph(0.25, 0.04, 0.3, 0.12, 0.5, 0.1, '#5a4028'));
  return def('#f0b0b0', '#e08a90', p);
}

function sheep(r: R): Def {
  const p: ModelPart[] = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.push(box(0.08, 0.5, 0.08, sx * 0.17, 0, sz * 0.28, 'second'));
  for (let i = 0; i < int(r, 6, 9); i++) p.push(sph(u(r, 0.35, 0.5), u(r, 0.35, 0.45), u(r, 0.35, 0.5), u(r, -0.15, 0.15), u(r, 0.6, 0.78), u(r, -0.35, 0.35), 'main'));
  p.push(bev(0.22, 0.25, 0.3, 0, 0.65, 0.5, 'second'), sph(0.3, 0.16, 0.2, 0, 0.92, 0.45, 'main'));
  for (const s of [-1, 1]) p.push(box(0.12, 0.05, 0.06, s * 0.15, 0.82, 0.48, 'second'), box(0.03, 0.03, 0.02, s * 0.06, 0.8, 0.655, '#e0e0a0'));
  return def(pick(r, ['#f0ece0', '#e8e0d0', '#5a5048']), '#2a2420', p);
}

function chicken(r: R): Def {
  const k = u(r, 0.85, 1.15), p: ModelPart[] = [];
  for (const s of [-1, 1]) p.push(box(0.025 * k, 0.18 * k, 0.025 * k, s * 0.06 * k, 0, 0, '#e0a020'), box(0.06 * k, 0.015, 0.09 * k, s * 0.06 * k, 0, 0.03 * k, '#e0a020'));
  p.push(sph(0.3 * k, 0.28 * k, 0.4 * k, 0, 0.3 * k, -0.02 * k, 'main'), sph(0.17 * k, 0.2 * k, 0.17 * k, 0, 0.52 * k, 0.14 * k, 'main'));
  p.push(limb(SHAPE.cone, 0.03 * k, 0.08 * k, 0, 0.51 * k, 0.21 * k, 0, 95, '#f0b020'), box(0.03 * k, 0.08 * k, 0.12 * k, 0, 0.6 * k, 0.12 * k, RED), box(0.025 * k, 0.06 * k, 0.03 * k, 0, 0.43 * k, 0.21 * k, RED));
  p.push(...eyes(0, 0.54 * k, 0.225 * k, 0.05 * k, 0.025 * k), blade(0.18 * k, 0.03, 0.22 * k, 0, 0.36 * k, -0.18 * k, 180, 45, 'second'));
  for (const s of [-1, 1]) p.push(sph(0.05 * k, 0.18 * k, 0.28 * k, s * 0.15 * k, 0.32 * k, -0.04 * k, 'second'));
  return def(pick(r, ['#f0ece0', '#c87a40', '#3a3030']), pick(r, ['#e0d8c8', '#a05a30', '#2a2420']), p);
}

function deer(r: R): Def {
  const { p, hy, hz } = beast({ len: 1.2, tall: 0.5, wide: 0.4, leg: 0.8, legR: 0.045, neck: 0.55, tilt: 25, head: [0.2, 0.22, 0.38], tail: 0.15, tailTilt: 60 }, 'main', 'main');
  p.push(...eyes(0, hy - 0.03, hz - 0.03, 0.11, 0.04), box(0.06, 0.05, 0.03, 0, hy - 0.12, hz + 0.19, '#101010'));
  for (const s of [-1, 1]) p.push(at(SHAPE.pyramid, 0.1, 0.12, 0.03, s * 0.15, hy + 0.06, hz - 0.12, 'main', { roll: -s * 60 }));
  if (r() < 0.65) for (const s of [-1, 1]) {
    p.push(limb(SHAPE.cylinder, 0.02, 0.45, s * 0.06, hy + 0.1, hz - 0.12, s * 30, 25, 'second'));
    for (let i = 1; i <= 3; i++) p.push(limb(SHAPE.cylinder, 0.015, 0.18, s * (0.06 + 0.07 * i * 0.33), hy + 0.1 + i * 0.13, hz - 0.12 + i * 0.03, s * 60 - s * i * 20, 35, 'second'));
  }
  for (let i = 0; i < 4; i++) p.push(sph(0.05, 0.05, 0.05, u(r, -0.15, 0.15), 1.25, u(r, -0.4, 0.3), '#f0e8d8'));
  return def('#a06a3a', '#d8c8a0', p);
}

function wolf(r: R): Def {
  const k = u(r, 0.9, 1.15), { p, hy, hz } = beast({ len: 1 * k, tall: 0.36 * k, wide: 0.32 * k, leg: 0.45 * k, legR: 0.05 * k, neck: 0.25 * k, tilt: 55, head: [0.26 * k, 0.24 * k, 0.28 * k], tail: 0.5 * k, tailTilt: 125 }, 'main', 'main');
  p[p.length - 1] = { ...p[p.length - 1], w: 0.16 * k, d: 0.16 * k };
  p.push(limb(SHAPE.pyramid, 0.07 * k, 0.22 * k, 0, hy - 0.06 * k, hz + 0.1 * k, 0, 95, 'main'), box(0.05 * k, 0.04 * k, 0.03 * k, 0, hy - 0.08 * k, hz + 0.33 * k, '#101010'));
  for (const s of [-1, 1]) p.push(at(SHAPE.pyramid, 0.08 * k, 0.14 * k, 0.04 * k, s * 0.08 * k, hy + 0.17 * k, hz - 0.04 * k, 'main'));
  p.push(...eyes(0, hy + 0.03 * k, hz + 0.145 * k, 0.065 * k, 0.03 * k, '#ffd030'), sph(0.3 * k, 0.3 * k, 0.25 * k, 0, 0.72 * k, 0.3 * k, 'second'));
  return def(pick(r, ['#7a7a80', '#5a5048', '#d8d8d8', '#2a2a2e']), '#b8b8b8', p);
}

function bear(r: R): Def {
  const k = u(r, 0.9, 1.2), { p, hy, hz } = beast({ len: 1.5 * k, tall: 0.8 * k, wide: 0.8 * k, leg: 0.4 * k, legR: 0.13 * k, neck: 0.2 * k, tilt: 70, head: [0.45 * k, 0.42 * k, 0.45 * k], tail: 0, tailTilt: 0 }, 'main', 'main');
  p.push(box(0.2 * k, 0.16 * k, 0.15 * k, 0, hy - 0.4 * k, hz + 0.26 * k, 'second'), box(0.07 * k, 0.05 * k, 0.03 * k, 0, hy - 0.28 * k, hz + 0.34 * k, '#101010'), ...eyes(0, hy - 0.14 * k, hz + 0.23 * k, 0.1 * k, 0.04 * k));
  for (const s of [-1, 1]) p.push(sph(0.12 * k, 0.12 * k, 0.06 * k, s * 0.18 * k, hy + 0.02 * k, hz - 0.05 * k, 'main'));
  return def(pick(r, ['#5a3a20', '#2a2420', '#f0ece0']), '#a07850', p);
}

function fish(r: R): Def {
  const k = u(r, 0.8, 1.3), y = 0.6, color = pick(r, ['#ff8a20', '#4080e0', '#e0c020', '#c0c8d0']), p: ModelPart[] = [];
  p.push(sph(0.22 * k, 0.4 * k, 0.75 * k, 0, y, 0, 'main'), blade(0.02, 0.35 * k, 0.25 * k, 0, y, -0.3 * k, 180, 0, 'second', { roll: 90 }));
  p.push(at(SHAPE.box, 0.02, 0.3 * k, 0.4 * k, 0, y, -0.48 * k, 'second'), at(SHAPE.box, 0.02, 0.15 * k, 0.3 * k, 0, y + 0.22 * k, -0.05 * k, 'second', { pitch: 20 }));
  for (const s of [-1, 1]) p.push(box(0.03, 0.06 * k, 0.06 * k, s * 0.1 * k, y + 0.03 * k, 0.22 * k, '#101010'), blade(0.08 * k, 0.015, 0.14 * k, s * 0.1 * k, y - 0.08 * k, 0.05 * k, s * 140, -20, 'second'));
  if (r() < 0.5) for (let i = 0; i < 3; i++) p.push(box(0.23 * k, 0.4 * k, 0.05 * k, 0, y - 0.2 * k, 0.15 * k - i * 0.15 * k, '#f0f0f0'));
  return def(color, '#e04020', p);
}

function bird(r: R): Def {
  const flying = r() < 0.4, y = flying ? 1.4 : 1.12, k = u(r, 0.8, 1.2), p: ModelPart[] = [];
  if (!flying) p.push(cyl(0.12, 1, 0, 0, -0.02, WOOD), box(0.02, 0.1, 0.02, -0.04, 1, 0, '#e0a020'), box(0.02, 0.1, 0.02, 0.04, 1, 0, '#e0a020'));
  p.push(sph(0.2 * k, 0.22 * k, 0.32 * k, 0, y, 0, 'main'), sph(0.15 * k, 0.15 * k, 0.15 * k, 0, y + 0.13 * k, 0.12 * k, 'main'), limb(SHAPE.cone, 0.03 * k, 0.1 * k, 0, y + 0.12 * k, 0.19 * k, 0, 100, '#f0b020'));
  p.push(...eyes(0, y + 0.15 * k, 0.19 * k, 0.04 * k, 0.025 * k), blade(0.1 * k, 0.02, 0.2 * k, 0, y, -0.14 * k, 180, -20, 'second'), sph(0.12 * k, 0.1 * k, 0.12 * k, 0, y - 0.03 * k, 0.06 * k, 'second'));
  for (const s of [-1, 1]) p.push(flying ? blade(0.25 * k, 0.02, 0.45 * k, s * 0.08 * k, y + 0.03, 0, s * 90, 15, 'second') : sph(0.04, 0.16 * k, 0.26 * k, s * 0.1 * k, y + 0.01, -0.02, 'second'));
  return def(pick(r, ['#d02a2a', '#2a6ad0', '#e0c020', '#303030', '#30a050']), '#5a4a40', p);
}

// =============================================================================================================== Interior ====

function table(r: R): Def {
  const round = r() < 0.4, w = u(r, 1.2, 1.8), d = round ? w : u(r, 0.8, 1), p: ModelPart[] = [];
  if (round) p.push(cyl(w / 2, 0.06, 0, 0.72, 0, 'main'), cyl(0.06, 0.72, 0, 0, 0, 'second'), cyl(0.3, 0.04, 0, 0, 0, 'second'));
  else { p.push(box(w, 0.06, d, 0, 0.72, 0, 'main')); for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.push(box(0.07, 0.72, 0.07, sx * (w / 2 - 0.08), 0, sz * (d / 2 - 0.08), 'second')); }
  for (let i = 0; i < int(r, 0, 3); i++) p.push(pick(r, [cyl(0.05, 0.12, u(r, -0.3, 0.3), 0.78, u(r, -0.2, 0.2), '#f0f0f0'), cyl(0.14, 0.02, u(r, -0.3, 0.3), 0.78, u(r, -0.2, 0.2), '#f0f0f0')]));
  return def(pick(r, ['#8a5a30', '#c09060', '#5a3a20', '#e8e8e8']), '#4a3020', p);
}

function chair(r: R): Def {
  const office = r() < 0.35, p: ModelPart[] = [];
  if (office) {
    for (let i = 0; i < 5; i++) p.push(blade(0.06, 0.04, 0.3, 0, 0.06, 0, i * 72, 0, DARK), wheel(0.04, 0.03, Math.sin(i * 72 * D2R) * 0.3, 0.04, Math.cos(i * 72 * D2R) * 0.3, DARK));
    p.push(cyl(0.03, 0.35, 0, 0.08, 0, STEEL), bev(0.5, 0.1, 0.5, 0, 0.43, 0, 'main'), bev(0.48, 0.6, 0.08, 0, 0.55, -0.24, 'main', { pitch: -8 }));
  } else {
    p.push(box(0.45, 0.05, 0.45, 0, 0.45, 0, 'main'));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.push(box(0.05, sz < 0 ? 0.95 : 0.45, 0.05, sx * 0.19, 0, sz * 0.19, 'second'));
    for (const y of [0.65, 0.8]) p.push(box(0.4, 0.06, 0.03, 0, y, -0.19, 'second'));
  }
  return def(pick(r, ['#8a5a30', '#c09060', '#2a2a2e', '#a83a2a']), '#5a3a20', p);
}

function bed(r: R): Def {
  const w = pick(r, [1, 1.6]), L = 2.1, p: ModelPart[] = [];
  p.push(box(w, 0.3, L, 0, 0.12, 0, 'second'), box(w + 0.08, 0.9, 0.08, 0, 0, -L / 2, 'second'), box(w + 0.08, 0.5, 0.08, 0, 0, L / 2, 'second'));
  p.push(box(w - 0.05, 0.2, L - 0.1, 0, 0.42, 0, '#f0f0f0'), box(w - 0.02, 0.22, L * 0.62, 0, 0.44, L * 0.18, 'main'));
  for (const x of w > 1.2 ? [-0.38, 0.38] : [0]) p.push(bev(0.6, 0.14, 0.35, x, 0.6, -L / 2 + 0.3, '#f0f0f0'));
  return def(pick(r, ['#3a6aa8', '#a83a3a', '#3a8a5a', '#d8c090']), '#6a4a2b', p);
}

function sofa(r: R): Def {
  const seats = int(r, 2, 3), w = seats * 0.7 + 0.4, p: ModelPart[] = [];
  p.push(bev(w, 0.25, 0.9, 0, 0.1, 0, 'main'), bev(w, 0.55, 0.25, 0, 0.35, -0.33, 'main'));
  for (const s of [-1, 1]) p.push(bev(0.22, 0.6, 0.9, s * (w / 2 - 0.11), 0.1, 0, 'main'));
  for (const x of spread(seats, (seats - 1) * 0.7)) p.push(bev(0.68, 0.16, 0.6, x, 0.35, 0.1, 'second'));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.push(box(0.06, 0.1, 0.06, sx * (w / 2 - 0.08), 0, sz * 0.38, DARK));
  if (r() < 0.5) p.push(bev(0.32, 0.32, 0.1, -w / 2 + 0.45, 0.5, -0.15, pick(r, ['#e0c040', '#f0f0f0', RED]), { roll: 12 }));
  return def(pick(r, ['#5a6a8a', '#8a3a2a', '#4a6a4a', '#7a7068']), '#6a7a9a', p);
}

function bookshelf(r: R): Def {
  const shelves = int(r, 3, 5), w = u(r, 1, 1.6), h = shelves * 0.4 + 0.1, p: ModelPart[] = [];
  p.push(box(w, h, 0.05, 0, 0, -0.16, 'main'));
  for (const s of [-1, 1]) p.push(box(0.05, h, 0.35, s * (w / 2 - 0.025), 0, 0, 'main'));
  for (let i = 0; i <= shelves; i++) p.push(box(w, 0.04, 0.35, 0, i * 0.4, 0, 'main'));
  for (let i = 0; i < shelves; i++) {
    let x = -w / 2 + 0.08;
    while (x < w / 2 - 0.15) { const bw = u(r, 0.05, 0.1), bh = u(r, 0.22, 0.33); if (r() < 0.85) p.push(box(bw, bh, 0.24, x + bw / 2, i * 0.4 + 0.04, 0.02, pick(r, ['#a83a2a', '#2a5aa8', '#3a7a3a', '#d8b040', '#5a3a6a', '#e8e0d0']))); x += bw + 0.01; if (p.length > 55) break; }
  }
  return def(pick(r, ['#7a5230', '#a07848', '#4a3020']), '#5a3a20', p.slice(0, 60));
}

function desk(r: R): Def {
  const w = u(r, 1.3, 1.7), p: ModelPart[] = [box(w, 0.05, 0.7, 0, 0.72, 0, 'main'), box(0.45, 0.72, 0.65, w / 2 - 0.25, 0, 0, 'second'), box(0.05, 0.72, 0.65, -w / 2 + 0.03, 0, 0, 'second')];
  for (const y of [0.15, 0.4]) p.push(box(0.1, 0.03, 0.02, w / 2 - 0.25, y + 0.1, 0.33, STEEL));
  p.push(box(0.55, 0.36, 0.04, -0.1, 0.9, -0.15, DARK), box(0.5, 0.3, 0.02, -0.1, 0.93, -0.125, GLOWB, { glow: true }), box(0.08, 0.14, 0.08, -0.1, 0.77, -0.18, DARK), box(0.45, 0.02, 0.15, -0.1, 0.77, 0.15, '#3a3a3e'));
  if (r() < 0.5) p.push(cyl(0.04, 0.1, 0.4, 0.77, 0.15, '#f0f0f0'));
  return def(pick(r, ['#c09060', '#e8e8e8', '#5a3a20']), '#8a8a8e', p);
}

function tv(r: R): Def {
  const w = u(r, 1.1, 1.6), h = w * 0.58, p: ModelPart[] = [];
  p.push(box(w + 0.4, 0.45, 0.45, 0, 0, 0, 'second'), box(w + 0.35, 0.02, 0.02, 0, 0.22, 0.23, DARK));
  p.push(box(0.3, 0.03, 0.2, 0, 0.45, 0, DARK), box(0.06, 0.15, 0.04, 0, 0.48, -0.03, DARK), box(w, h, 0.05, 0, 0.6, 0, DARK), box(w - 0.06, h - 0.06, 0.01, 0, 0.63, 0.03, pick(r, [GLOWB, '#80c0ff', '#a0ffa0']), { glow: true }));
  if (r() < 0.5) for (const s of [-1, 1]) p.push(box(0.15, 0.6, 0.15, s * (w / 2 + 0.4), 0, 0, DARK), at(SHAPE.cylinder, 0.1, 0.02, 0.1, s * (w / 2 + 0.4), 0.45, 0.08, '#4a4a4e', { pitch: 90 }));
  return def('#202024', pick(r, ['#8a5a30', '#e8e8e8', '#3a3a3e']), p);
}

function floorlamp(r: R): Def {
  const h = u(r, 1.4, 1.8), arc = r() < 0.4, p: ModelPart[] = [cyl(0.18, 0.04, 0, 0, 0, 'second')];
  if (arc) { p.push(limb(SHAPE.cylinder, 0.02, h, 0, 0.04, 0, 0, 12, 'second'), limb(SHAPE.cylinder, 0.02, 0.7, 0, h, h * 0.2, 0, 70, 'second'), cone(0.2, 0.2, 0, h - 0.05, h * 0.2 + 0.65, 'main'), cyl(0.12, 0.02, 0, h - 0.06, h * 0.2 + 0.65, '#fff0b0', { glow: true })); }
  else p.push(cyl(0.02, h, 0, 0.04, 0, 'second'), cyl(0.22, 0.35, 0, h - 0.1, 0, 'main'), cyl(0.2, 0.02, 0, h - 0.11, 0, '#fff0b0', { glow: true }));
  return def(pick(r, ['#f0e8c8', '#e0c040', '#c0d0e0']), '#2a2a2e', p);
}

function fridge(r: R): Def {
  const h = u(r, 1.7, 1.95), p: ModelPart[] = [bev(0.75, h, 0.7, 0, 0, 0, 'main'), box(0.74, 0.02, 0.02, 0, h * 0.62, 0.35, '#8a8e92')];
  for (const y of [h * 0.3, h * 0.78]) p.push(box(0.03, 0.3, 0.05, 0.3, y, 0.37, 'second'));
  for (let i = 0; i < int(r, 0, 4); i++) p.push(box(0.08, 0.08, 0.01, u(r, -0.25, 0.15), u(r, 1.1, 1.6), 0.355, pick(r, [RED, '#e0c040', '#3a8ad0', '#40b060'])));
  return def(pick(r, ['#e8e8e8', '#b8bcc0', '#c84a3a']), '#8a8e92', p);
}

function stove(r: R): Def {
  const p: ModelPart[] = [box(0.75, 0.9, 0.65, 0, 0, 0, 'main'), box(0.6, 0.4, 0.02, 0, 0.15, 0.33, '#202020'), box(0.5, 0.03, 0.05, 0, 0.62, 0.35, 'second'), box(0.75, 0.15, 0.05, 0, 0.9, -0.3, 'main')];
  for (const [x, z] of [[-0.18, -0.12], [0.18, -0.12], [-0.18, 0.15], [0.18, 0.15]]) p.push(cyl(0.11, 0.02, x, 0.9, z, '#202020'), cyl(0.07, 0.01, x, 0.92, z, r() < 0.3 ? GLOWO : '#3a3a3a', { glow: true }));
  for (const x of spread(4, 0.5)) p.push(zrod(0.025, 0.04, x, 0.8, 0.34, 'second'));
  if (r() < 0.6) p.push(cyl(0.12, 0.14, -0.18, 0.93, 0.15, STEEL), box(0.03, 0.02, 0.2, -0.18, 1.04, 0.32, DARK));
  return def(pick(r, ['#e8e8e8', '#3a3a3e', '#b8bcc0']), '#8a8e92', p);
}

function toilet(r: R): Def {
  return def('#f0f0f0', '#d8dce0', [
    cyl(0.14, 0.3, 0, 0, 0.05, 'main'), sph(0.42, 0.22, 0.55, 0, 0.38, 0.08, 'main'), cyl(0.18, 0.04, 0, 0.47, 0.12, 'second', { roll: 0 }), box(0.42, 0.42, 0.18, 0, 0.42, -0.25, 'main'),
    box(0.44, 0.05, 0.2, 0, 0.84, -0.25, 'second'), box(0.08, 0.03, 0.03, -0.12, 0.76, -0.15, STEEL), ...(r() < 0.5 ? [at(SHAPE.box, 0.4, 0.04, 0.45, 0, 0.7, -0.12, 'second', { pitch: 75 })] : []),
  ]);
}

function bathtub(r: R): Def {
  const L = u(r, 1.5, 1.8), feet = r() < 0.5, p: ModelPart[] = [];
  const b = feet ? 0.12 : 0;
  p.push(bev(0.8, 0.5, L, 0, b, 0, 'main'), box(0.66, 0.03, L - 0.14, 0, b + 0.45, 0, '#80b8e0'));
  if (feet) for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.push(sph(0.08, 0.14, 0.08, sx * 0.3, 0.07, sz * (L / 2 - 0.15), GOLD));
  p.push(cyl(0.02, 0.25, 0, b + 0.5, -L / 2 + 0.06, STEEL), limb(SHAPE.cylinder, 0.02, 0.15, 0, b + 0.73, -L / 2 + 0.06, 0, 100, STEEL));
  if (r() < 0.5) for (let i = 0; i < 4; i++) p.push(sph(0.15, 0.08, 0.15, u(r, -0.2, 0.2), b + 0.49, u(r, -0.5, 0.5), '#ffffff'));
  return def('#f0f0f0', '#d8dce0', p);
}

function wardrobe(r: R): Def {
  const doors = int(r, 2, 3), w = doors * 0.55, h = u(r, 1.9, 2.2), p: ModelPart[] = [];
  p.push(box(w, h, 0.6, 0, 0.08, 0, 'main'), box(w + 0.08, 0.08, 0.66, 0, h + 0.08, 0, 'main'), box(w, 0.08, 0.58, 0, 0, 0, 'second'));
  spread(doors, w - 0.55).forEach((x, i) => p.push(box(0.53, h - 0.08, 0.02, x, 0.12, 0.305, 'second'), box(0.03, 0.18, 0.03, x + (i % 2 ? -0.2 : 0.2), h * 0.5, 0.33, GOLD)));
  if (r() < 0.5) p.push(box(0.4, 0.3, 0.4, u(r, -0.2, 0.2), h + 0.16, 0, '#c8a070'));
  return def(pick(r, ['#7a5230', '#c09060', '#e8e8e8']), pick(r, ['#8a6238', '#d0a070', '#f0f0f0']), p);
}

function piano(r: R): Def {
  const grand = r() < 0.5, p: ModelPart[] = [];
  if (grand) {
    p.push(bev(1.5, 0.3, 1.8, 0, 0.65, 0, 'main'), at(SHAPE.box, 1.48, 0.03, 1.75, 0.35, 1.25, -0.1, 'main', { roll: -40 }), cyl(0.03, 0.6, 0.35, 0.95, 0, DARK));
    for (const [x, z] of [[-0.6, 0.75], [0.6, 0.75], [0, -0.75]]) p.push(box(0.1, 0.65, 0.1, x, 0, z, 'main'));
    p.push(box(1.3, 0.05, 0.2, 0, 0.83, 0.95, '#f0f0f0'), ...spread(8, 1.2).map(x => box(0.05, 0.03, 0.1, x, 0.88, 0.92, '#101010')), box(0.8, 0.07, 0.3, 0, 0.48, 1.4, 'main'));
  } else {
    p.push(box(1.5, 1.3, 0.55, 0, 0, -0.1, 'main'), box(1.4, 0.05, 0.25, 0, 0.72, 0.28, '#f0f0f0'), ...spread(10, 1.3).map(x => box(0.05, 0.03, 0.12, x, 0.77, 0.24, '#101010')));
    p.push(box(1.5, 0.08, 0.3, 0, 0.68, 0.25, 'main'), box(0.8, 0.06, 0.35, 0, 0.45, 0.75, 'main'), ...[-1, 1].map(s => box(0.06, 0.45, 0.3, s * 0.35, 0, 0.75, 'main')), box(0.3, 0.4, 0.03, 0.3, 1.1, 0.18, '#f0f0e0', { pitch: -10 }));
  }
  return def(pick(r, ['#101012', '#5a3020', '#f0f0f0']), '#d8b040', p);
}

// ================================================================================================================= Arcade ====

/** A pickup's base: a faint glowing ring on the ground, so it reads as something to take. */
const halo = (rad: number, c: Color): ModelPart => cyl(rad, 0.02, 0, 0, 0, c, { glow: true });

function coin(r: R): Def {
  const y = 0.5, rad = u(r, 0.25, 0.35);
  return def(GOLD, '#b89030', [
    at(SHAPE.cylinder, rad * 2, 0.06, rad * 2, 0, y, 0, 'main', { pitch: 90, glow: true }), at(SHAPE.cylinder, rad * 1.5, 0.07, rad * 1.5, 0, y, 0, 'second', { pitch: 90 }),
    box(rad * 0.25, rad, 0.08, 0, y - rad / 2, 0, 'main', { glow: true }), halo(rad * 0.8, '#806020'),
  ]);
}

function star(r: R): Def {
  const y = 0.7, rad = u(r, 0.3, 0.4), c = pick(r, [GOLD, '#ffe060', '#60d0ff']), p: ModelPart[] = [sph(rad * 0.9, rad * 0.9, rad * 0.45, 0, y, 0, 'main', { glow: true })];
  for (let i = 0; i < 5; i++) { const a = i * 72; p.push(at(SHAPE.pyramid, rad * 0.6, rad, rad * 0.35, -Math.sin(a * D2R) * rad * 0.75, y + Math.cos(a * D2R) * rad * 0.75, 0, 'main', { roll: a, glow: true })); }
  p.push(box(0.05, 0.08, 0.02, -0.08, y + 0.03, rad * 0.23, '#202020'), box(0.05, 0.08, 0.02, 0.08, y + 0.03, rad * 0.23, '#202020'), halo(rad * 0.8, '#806020'));
  return def(c, '#806020', p);
}

function gem(r: R): Def {
  const y = 0.6, s = u(r, 0.3, 0.45), c = pick(r, ['#ff3060', '#30c0ff', '#40e080', '#c050ff', '#ffd030']);
  return def(c, '#ffffff', [at(SHAPE.pyramid, s, s * 0.6, s, 0, y + s * 0.3, 0, 'main', { glow: true, yaw: 45 }), at(SHAPE.pyramid, s, s * 1, s, 0, y - s * 0.5, 0, 'main', { roll: 180, yaw: 45 }),
    box(s * 0.15, s * 0.15, 0.02, -s * 0.15, y + s * 0.3, s * 0.3, 'second', { glow: true }), halo(s * 0.6, c)]);
}

function heart(r: R): Def {
  const y = 0.7, s = u(r, 0.35, 0.5), c = pick(r, [RED, '#ff60a0']);
  return def(c, '#ffffff', [sph(s * 0.6, s * 0.6, s * 0.4, -s * 0.22, y + s * 0.12, 0, 'main', { glow: true }), sph(s * 0.6, s * 0.6, s * 0.4, s * 0.22, y + s * 0.12, 0, 'main', { glow: true }),
    at(SHAPE.box, s * 0.6, s * 0.6, s * 0.38, 0, y - s * 0.12, 0, 'main', { roll: 45, glow: true }), box(s * 0.1, s * 0.15, 0.02, -s * 0.25, y + s * 0.2, s * 0.2, 'second', { glow: true }), halo(s * 0.5, c)]);
}

function powerup(r: R): Def {
  const y = 0.8, c = pick(r, [GLOWB, '#ff50a0', '#60ff80', '#ffd040']);
  return def(c, '#d8dce0', [cyl(0.35, 0.2, 0, 0, 0, 'second'), cyl(0.25, 0.08, 0, 0.2, 0, '#4a4e56'), sph(0.35, 0.35, 0.35, 0, y, 0, 'main', { glow: true }),
    at(SHAPE.cylinder, 0.6, 0.03, 0.6, 0, y, 0, 'second', { pitch: 90, yaw: 30 }), at(SHAPE.cylinder, 0.6, 0.03, 0.6, 0, y, 0, 'second', { roll: 90, pitch: 30 }), at(SHAPE.cylinder, 0.6, 0.03, 0.6, 0, y, 0, 'second', { pitch: 20 })]);
}

function spring(r: R): Def {
  const coils = int(r, 4, 6), h = 0.12, p: ModelPart[] = [box(0.8, 0.1, 0.8, 0, 0, 0, 'second')];
  for (let i = 0; i < coils; i++) p.push(cyl(0.25, 0.05, (i % 2 ? 0.03 : -0.03), 0.12 + i * h, 0, STEEL, { roll: i % 2 ? 10 : -10 }));
  p.push(bev(0.7, 0.12, 0.7, 0, 0.14 + coils * h, 0, 'main'), box(0.4, 0.02, 0.4, 0, 0.26 + coils * h, 0, '#ffffff', { glow: true }));
  return def(pick(r, [RED, '#e0c020', '#30a0e0']), '#4a4e56', p);
}

function floatplatform(r: R): Def {
  const w = u(r, 2, 3.5), d = u(r, 1.5, 2.5), y = u(r, 1.5, 2.5), p: ModelPart[] = [];
  p.push(box(w, 0.25, d, 0, y, 0, 'main', { texture: 'grass', tile: 1 }), box(w * 0.92, 0.5, d * 0.92, 0, y - 0.5, 0, 'second', { texture: 'dirt', tile: 1 }));
  for (let i = 0; i < int(r, 2, 4); i++) p.push(cone(u(r, 0.2, 0.45), u(r, 0.5, 1.1), u(r, -w / 3, w / 3), y - 1.4, u(r, -d / 3, d / 3), 'second', { pitch: 180 }));
  if (r() < 0.5) p.push(ball(0.5, 0.4, 0.5, -w / 3, y + 0.25, 0, '#3a8a30'));
  if (r() < 0.5) p.push(cyl(0.04, 0.3, w / 3, y + 0.25, d / 4, '#3a8a30'), sph(0.18, 0.18, 0.18, w / 3, y + 0.62, d / 4, '#ffe040', { glow: true }));
  return def('#4aa040', '#8a5a30', p);
}

function spikes(r: R): Def {
  const nx = int(r, 3, 5), nz = int(r, 2, 3), p: ModelPart[] = [box(nx * 0.4, 0.12, nz * 0.4, 0, 0, 0, 'second')];
  for (const x of spread(nx, (nx - 1) * 0.4)) for (const z of spread(nz, (nz - 1) * 0.4)) p.push(cone(0.15, u(r, 0.45, 0.6), x, 0.12, z, 'main'));
  return def('#b8bcc0', '#4a4a4e', p);
}

function checkpoint(r: R): Def {
  const reached = r() < 0.5, c = reached ? '#40e060' : '#e04040';
  return def(c, '#d8dce0', [cyl(0.6, 0.06, 0, 0, 0, '#4a4e56'), cyl(0.5, 0.02, 0, 0.06, 0, 'main', { glow: true }), cyl(0.05, 2.4, 0, 0.06, 0, 'second'), sph(0.14, 0.14, 0.14, 0, 2.52, 0, GOLD),
    at(SHAPE.box, 0.9, 0.55, 0.03, 0.47, reached ? 2.15 : 0.6, 0, 'main', { yaw: 10 }), box(0.25, 0.25, 0.035, 0.47, (reached ? 2.15 : 0.6) - 0.12, 0, '#ffffff', { yaw: 10 })]);
}

function key(r: R): Def {
  const y = 0.6, s = u(r, 0.8, 1.1), c = pick(r, [GOLD, '#c0c4c8', '#d0603a']), p: ModelPart[] = [];
  for (let i = 0; i < 10; i++) { const a = i * 36; p.push(at(SHAPE.box, 0.06 * s, 0.07 * s, 0.05 * s, -0.28 * s - Math.sin(a * D2R) * 0.14 * s, y + Math.cos(a * D2R) * 0.14 * s, 0, 'main', { roll: a, glow: true })); }
  p.push(xrod(0.03 * s, 0.55 * s, 0.13 * s, y, 0, 'main', { glow: true }), box(0.05 * s, 0.12 * s, 0.05 * s, 0.32 * s, y - 0.08 * s, 0, 'main'), box(0.05 * s, 0.08 * s, 0.05 * s, 0.22 * s, y - 0.06 * s, 0, 'main'), sph(0.08 * s, 0.08 * s, 0.06, -0.28 * s, y, 0, 'second', { glow: true }), halo(0.3 * s, c));
  return def(c, pick(r, ['#ff3050', '#30c0ff', '#40e080']), p);
}

// ======================================================================================================= Pirate, western ====

function galleon(r: R): Def {
  const L = u(r, 8, 11), w = u(r, 2.6, 3.2), masts = int(r, 2, 3), p: ModelPart[] = [];
  p.push(bev(w, 1.6, L, 0, 0, 0, 'main', { texture: 'wood', tile: 2 }), box(w * 0.7071, 1.6, w * 0.7071, 0, 0, L / 2, 'main', { yaw: 45 }), box(w, 1.3, L * 0.22, 0, 1.6, -L * 0.39, 'main', { texture: 'wood', tile: 2 }));
  p.push(box(w + 0.05, 0.12, L, 0, 1.45, 0, 'second'), limb(SHAPE.cylinder, 0.08, 2.4, 0, 1.4, L / 2 + 0.6, 0, 65, WOOD));
  for (const s of [-1, 1]) for (const z of spread(4, L * 0.5)) p.push(box(0.05, 0.25, 0.3, s * (w / 2 + 0.01), 0.9, z, '#101010'));
  spread(masts, L * 0.5).forEach((z, i) => {
    const h = i === Math.floor(masts / 2) ? 7 : 5.5;
    p.push(cyl(0.12, h, 0, 1.6, z, WOOD), sph(w * 1.1, h * 0.36, 0.25, 0, 1.6 + h * 0.4, z + 0.12, '#f0e8d0'), sph(w * 0.8, h * 0.22, 0.2, 0, 1.6 + h * 0.72, z + 0.1, '#f0e8d0'));
    if (i === Math.floor(masts / 2)) p.push(cyl(0.35, 0.3, 0, 1.6 + h * 0.88, z, WOOD));
  });
  p.push(box(0.9, 0.55, 0.03, 0.45, 1.6 + 7.1, spread(masts, L * 0.5)[Math.floor(masts / 2)], pick(r, ['#101010', RED])), box(w, 0.04, 0.4, 0, 2.9, -L / 2 + 0.1, GOLD));
  return def('#6a4428', '#3a2a1a', p);
}

function cannon(r: R): Def {
  const elev = u(r, 5, 25), p: ModelPart[] = [];
  p.push(wedge(0.9, 0.45, 1.2, 0, 0.1, -0.1, 'second', { yaw: 180 }));
  for (const s of [-1, 1]) for (const z of [-0.45, 0.35]) p.push(wheel(0.2, 0.1, s * 0.48, 0.2, z, 'second'));
  p.push(limb(SHAPE.cylinder, 0.17, 1.7, 0, 0.62, -0.6, 0, 90 - elev, 'main'), sph(0.34, 0.34, 0.34, 0, 0.62, -0.68, 'main'), limb(SHAPE.cylinder, 0.2, 0.15, 0, 0.62 + Math.sin(elev * D2R) * 1.55, 0.95, 0, 90 - elev, 'main'));
  for (let i = 0; i < int(r, 0, 6); i++) p.push(sph(0.2, 0.2, 0.2, 0.9 + (i % 3) * 0.2, 0.1 + Math.floor(i / 3) * 0.17, -0.3 + (i % 3 === 1 && i > 2 ? 0.1 : 0), '#202020'));
  return def('#2a2a2e', '#6a4428', p);
}

function anchor(r: R): Def {
  const h = u(r, 1.8, 2.4), p: ModelPart[] = [];
  p.push(box(0.12, h, 0.1, 0, 0.25, 0, 'main'), box(0.8, 0.1, 0.1, 0, h - 0.05, 0, 'main'));
  for (let i = 0; i < 8; i++) { const a = i * 45; p.push(at(SHAPE.box, 0.05, 0.08, 0.06, -Math.sin(a * D2R) * 0.14, h + 0.45 + Math.cos(a * D2R) * 0.14, 0, 'main', { roll: a })); }
  for (const s of [-1, 1]) p.push(limb(SHAPE.box, 0.06, 0.75, s * 0.05, 0.25, 0, s * 90, 60, 'main'), at(SHAPE.pyramid, 0.25, 0.3, 0.08, s * 0.7, 0.7, 0, 'main', { roll: -s * 30 }));
  for (let i = 0; i < 4; i++) p.push(at(SHAPE.capsule, 0.08, 0.2, 0.05, 0.3 + i * 0.16, 0.04, 0.3 + i * 0.05, 'second', { pitch: 90, yaw: 70 + (i % 2) * 20, roll: i % 2 ? 90 : 0 }));
  return def('#3a3a3e', '#5a5a5e', p);
}

function pirate(r: R): Def {
  const p = humanoid(r, { body: pick(r, ['#e8e0d0', '#a83a2a']), legs: 'second', head: 'none' });
  p.push(cyl(0.24, 0.03, 0, 1.75, 0, 'main'), at(SHAPE.pyramid, 0.3, 0.2, 0.26, 0, 1.87, 0, 'main'), box(0.08, 0.06, 0.02, 0, 1.84, 0.14, '#f0f0f0'));
  p.push(box(0.07, 0.07, 0.02, 0.06, 1.63, 0.125, '#101010'), box(0.26, 0.015, 0.02, 0, 1.66, 0.125, '#101010'), box(0.2, 0.1, 0.05, 0, 1.47, 0.12, '#3a2010'));
  p.push(box(0.53, 0.1, 0.33, 0, 1.05, 0, RED), box(0.03, 0.05, 0.6, 0.38, 0.92, 0.3, '#c8ccd0', { pitch: -30 }), box(0.15, 0.03, 0.05, 0.38, 0.92, 0.04, GOLD));
  if (r() < 0.4) p.push(sph(0.15, 0.2, 0.2, -0.3, 1.55, 0, '#30a050'), limb(SHAPE.cone, 0.03, 0.06, -0.3, 1.62, 0.09, 0, 120, '#f0b020'));
  return def('#202020', '#3a3a50', p);
}

function rowboat(r: R): Def {
  const L = u(r, 2.6, 3.4), w = u(r, 1, 1.3), p: ModelPart[] = [];
  p.push(bev(w, 0.45, L * 0.8, 0, 0, -L * 0.05, 'main'), box(w * 0.7071, 0.45, w * 0.7071, 0, 0, L * 0.35, 'main', { yaw: 45 }), box(w * 0.85, 0.05, L * 0.72, 0, 0.36, -L * 0.05, '#4a3020'));
  for (const z of [-L * 0.25, 0.1]) p.push(box(w, 0.05, 0.25, 0, 0.32, z, 'second'));
  for (const s of [-1, 1]) p.push(limb(SHAPE.box, 0.03, 1.1, s * w * 0.45, 0.42, -0.05, s * 100, 105, LWOOD), box(0.15, 0.03, 0.35, s * (w * 0.45 + 1.05), 0.12, -0.25, LWOOD, { yaw: s * 10 }));
  if (r() < 0.5) p.push(cyl(0.18, 0.35, 0, 0.36, -L * 0.33, WOOD), box(0.3, 0.25, 0.3, 0.1, 0.36, L * 0.2, '#c8b080'));
  return def(pick(r, ['#8a5a30', '#3a6aa8', '#e8e0d0', '#a83a2a']), '#c09060', p);
}

function saloon(r: R): Def {
  const w = u(r, 6, 8), d = u(r, 5, 7), h = 3.6, p: ModelPart[] = [];
  p.push(box(w, h, d, 0, 0, 0, 'main', { texture: 'wood', tile: 2 }), box(w, 1.4, 0.2, 0, h, d / 2 - 0.1, 'main'), box(w * 0.6, 0.7, 0.05, 0, h + 0.35, d / 2 + 0.02, '#e8dcb8'));
  for (const x of spread(3, w * 0.4)) p.push(box(w * 0.12, 0.2, 0.03, x, h + 0.6, d / 2 + 0.05, '#3a2010'));
  p.push(box(w + 0.4, 0.12, 1.6, 0, 2.6, d / 2 + 0.8, 'second'), box(w + 0.4, 0.2, 1.6, 0, 0, d / 2 + 0.8, LWOOD));
  for (const x of spread(4, w)) p.push(box(0.15, 2.4, 0.15, x, 0.2, d / 2 + 1.5, 'second'));
  for (const s of [-1, 1]) p.push(box(0.55, 0.9, 0.05, s * 0.3, 0.5, d / 2 + 0.03, LWOOD), box(1, 0.9, 0.05, s * w * 0.32, 1.1, d / 2 + 0.03, '#ffc060', { glow: true }));
  p.push(box(1.2, 2.2, 0.03, 0, 0.2, d / 2 + 0.01, '#1a1008'), box(1.6, 0.8, 0.03, 0, 2.8, d / 2 + 0.02, '#ffc060', { glow: true }));
  p.push(box(3, 0.08, 0.08, w * 0.25, 0.9, d / 2 + 2.3, WOOD), ...[-1, 1].map(s => box(0.1, 0.95, 0.1, w * 0.25 + s * 1.4, 0, d / 2 + 2.3, WOOD)));
  return def('#a07848', '#6b4a2b', p);
}

function wagon(r: R): Def {
  const L = u(r, 3, 3.8), w = 1.4, covered = r() < 0.7, p: ModelPart[] = [];
  p.push(box(w, 0.55, L, 0, 0.6, 0, 'second', { texture: 'wood', tile: 1 }));
  for (const s of [-1, 1]) p.push(wheel(0.6, 0.1, s * (w / 2 + 0.08), 0.6, -L * 0.32, WOOD), wheel(0.45, 0.1, s * (w / 2 + 0.08), 0.45, L * 0.32, WOOD));
  p.push(xrod(0.05, w + 0.2, 0, 0.6, -L * 0.32, DARK), xrod(0.05, w + 0.2, 0, 0.45, L * 0.32, DARK), limb(SHAPE.box, 0.04, 1.6, 0, 0.5, L / 2, 0, 95, WOOD));
  if (covered) { p.push(at(SHAPE.cylinder, w + 0.1, L * 0.9, 1.6, 0, 1.15, 0, 'main', { pitch: 90 })); for (const z of [-L * 0.45, L * 0.45]) p.push(at(SHAPE.cylinder, w + 0.12, 0.05, 1.62, 0, 1.15, z, '#a08050', { pitch: 90 })); }
  else for (let i = 0; i < int(r, 2, 4); i++) p.push(cyl(0.25, 0.6, u(r, -0.35, 0.35), 1.15, u(r, -L * 0.3, L * 0.3), LWOOD));
  p.push(box(w, 0.08, 0.5, 0, 1.2, L / 2 - 0.3, LWOOD));
  return def('#f0e8d0', '#7a5230', p);
}

function cowboy(r: R): Def {
  const p = humanoid(r, { body: pick(r, ['#a83a2a', '#3a6aa8', '#c8b080', '#5a5048']), legs: '#3a4a6a', head: 'none' });
  p.push(cyl(0.3, 0.03, 0, 1.75, 0, 'main'), cyl(0.15, 0.18, 0, 1.75, 0, 'main'), box(0.24, 0.08, 0.04, 0, 1.47, 0.12, pick(r, [RED, '#2a4aa8'])));
  p.push(box(0.53, 0.08, 0.33, 0, 0.92, 0, 'second'), box(0.1, 0.22, 0.12, 0.3, 0.75, 0.04, 'second'), box(0.04, 0.12, 0.04, 0.3, 0.92, 0.04, DARK), box(0.14, 0.14, 0.02, -0.12, 1.25, 0.16, GOLD));
  if (r() < 0.5) p.push(box(0.08, 0.1, 0.3, 0.33, 0.85, 0.15, DARK));
  return def('#8a6038', '#4a3020', p);
}

function watertower(r: R): Def {
  const h = u(r, 4, 5.5), rad = u(r, 1.4, 1.8), p: ModelPart[] = [];
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) p.push(limb(SHAPE.box, 0.1, h + 0.05, x * rad, 0, z * rad, Math.atan2(-x, -z) / D2R, 6, 'second'));
  for (const y of [h * 0.35, h * 0.7]) for (const s of [-1, 1]) p.push(box(rad * 1.9, 0.08, 0.08, 0, y, s * rad * 0.9, 'second'), box(0.08, 0.08, rad * 1.9, s * rad * 0.9, y, 0, 'second'));
  p.push(box(rad * 2.2, 0.15, rad * 2.2, 0, h, 0, 'second'), cyl(rad, 2.2, 0, h + 0.15, 0, 'main', { texture: 'wood', tile: 1.5 }));
  for (const y of [0.5, 1.6]) p.push(cyl(rad + 0.03, 0.08, 0, h + 0.15 + y, 0, DARK));
  p.push(cone(rad + 0.15, 1, 0, h + 2.35, 0, 'second'), limb(SHAPE.cylinder, 0.08, 1.8, rad, h + 0.4, 0, 90, 140, DARK));
  return def('#8a6040', '#5a4030', p);
}

function minecart(r: R): Def {
  const p: ModelPart[] = [];
  for (const s of [-1, 1]) p.push(box(0.08, 0.08, 3, s * 0.5, 0, 0, STEEL));
  for (const z of spread(6, 2.6)) p.push(box(1.4, 0.05, 0.18, 0, 0, z, WOOD));
  p.push(bev(1.1, 0.7, 1.4, 0, 0.28, 0, 'main'), box(1.2, 0.06, 1.5, 0, 0.95, 0, 'second'));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.push(wheel(0.16, 0.06, sx * 0.5, 0.2, sz * 0.45, DARK));
  const ore = pick(r, [GOLD, '#202020', '#a0a8b0', '#40c0e0']);
  for (let i = 0; i < int(r, 3, 7); i++) p.push(sph(0.3, 0.25, 0.3, u(r, -0.35, 0.35), 0.98, u(r, -0.45, 0.45), ore));
  return def('#6a6e75', '#4a3020', p);
}

function totem(r: R): Def {
  const n = int(r, 3, 5), p: ModelPart[] = [];
  for (let i = 0; i < n; i++) {
    const y = i * 0.9, c = pick(r, ['main', 'second', '#3a7a6a', '#c8a030']);
    p.push(cyl(0.38, 0.9, 0, y, 0, c));
    p.push(box(0.14, 0.1, 0.05, -0.13, y + 0.55, 0.36, '#f0f0f0'), box(0.14, 0.1, 0.05, 0.13, y + 0.55, 0.36, '#f0f0f0'), box(0.06, 0.06, 0.06, -0.13, y + 0.57, 0.38, '#101010'), box(0.06, 0.06, 0.06, 0.13, y + 0.57, 0.38, '#101010'));
    if (r() < 0.5) p.push(wedge(0.18, 0.3, 0.35, 0, y + 0.2, 0.45, '#e0c040')); else p.push(box(0.4, 0.08, 0.05, 0, y + 0.22, 0.37, RED));
  }
  for (const s of [-1, 1]) p.push(blade(0.6, 0.08, 0.9, s * 0.35, n * 0.9 - 0.4, 0, s * 90, 25, 'second'));
  p.push(cone(0.3, 0.4, 0, n * 0.9, 0, 'main'));
  return def('#a85a2a', '#2a5a8a', p);
}

function trough(r: R): Def {
  const L = u(r, 1.8, 2.6), p: ModelPart[] = [];
  p.push(box(L, 0.5, 0.7, 0, 0.2, 0, 'main', { texture: 'wood', tile: 1 }), box(L - 0.1, 0.02, 0.58, 0, 0.62, 0, '#4a80b0'));
  for (const s of [-1, 1]) p.push(box(0.1, 0.25, 0.8, s * (L / 2 - 0.2), 0, 0, 'second'));
  if (r() < 0.6) p.push(cyl(0.08, 1.1, L / 2 + 0.2, 0, 0, '#3a5a4a'), limb(SHAPE.cylinder, 0.04, 0.4, L / 2 + 0.2, 0.95, 0, 270, 70, '#3a5a4a'), limb(SHAPE.box, 0.02, 0.5, L / 2 + 0.2, 1.1, 0, 90, 40, DARK));
  return def('#7a5838', '#5a4028', p);
}

// ================================================================================================================== City ====

function sedan(r: R, main: string, extra: (p: ModelPart[]) => void): Def {
  const L = u(r, 4, 4.6), p: ModelPart[] = [];
  p.push(bev(1.8, 0.6, L, 0, 0.3, 0, 'main'), bev(1.6, 0.55, L * 0.48, 0, 0.88, -0.15, 'main'), box(1.62, 0.4, L * 0.44, 0, 0.95, -0.15, GLASS));
  for (const s of [-1, 1]) for (const z of [L * 0.32, -L * 0.32]) p.push(wheel(0.34, 0.25, s * 0.92, 0.34, z, DARK));
  for (const s of [-1, 1]) p.push(box(0.35, 0.12, 0.05, s * 0.6, 0.65, L / 2 + 0.01, '#fff0b0', { glow: true }), box(0.35, 0.12, 0.05, s * 0.6, 0.65, -L / 2 - 0.01, RED));
  extra(p);
  return def(main, '#f0f0f0', p);
}

function policecar(r: R): Def {
  return sedan(r, pick(r, ['#f0f0f0', '#202830', '#2a3a6a']), p => p.push(box(1.82, 0.25, 1.6, 0, 0.55, 0.1, 'second'), box(1.1, 0.12, 0.3, 0, 1.43, -0.15, DARK),
    box(0.45, 0.12, 0.28, -0.3, 1.55, -0.15, '#ff2020', { glow: true }), box(0.45, 0.12, 0.28, 0.3, 1.55, -0.15, '#2060ff', { glow: true }), box(1.8, 0.05, 0.3, 0, 0.3, 2.25, DARK)));
}

function ambulance(r: R): Def {
  const p: ModelPart[] = [];
  p.push(bev(2.1, 2.1, 3.6, 0, 0.45, -0.6, 'main'), bev(2, 1.2, 1.4, 0, 0.45, 1.85, 'main'), box(1.8, 0.55, 0.06, 0, 1.05, 2.56, GLASS), box(2.12, 0.25, 5, 0, 0.9, 0, 'second'));
  for (const s of [-1, 1]) {
    for (const z of [1.7, -1.6]) p.push(wheel(0.42, 0.3, s * 1.0, 0.42, z, DARK));
    p.push(box(0.04, 0.6, 0.2, s * 1.06, 1.5, -0.6, RED), box(0.04, 0.2, 0.6, s * 1.06, 1.7, -0.6, RED));
  }
  p.push(box(0.5, 0.15, 0.3, -0.45, 2.55, 0.9, '#ff2020', { glow: true }), box(0.5, 0.15, 0.3, 0.45, 2.55, 0.9, '#2060ff', { glow: true }), box(1.8, 1.7, 0.04, 0, 0.6, -2.41, '#d8d8d8'), box(0.04, 1.7, 0.05, 0, 0.6, -2.43, DARK));
  if (r() < 0.5) p.push(box(1.2, 0.2, 0.05, 0, 2.2, 1.18, 'second'));
  return def('#f4f4f0', pick(r, [RED, '#e0a020', '#30a050']), p);
}

export const LIBRARY_B: Readonly<Record<string, LibEntry>> = {
  dog: { category: 'Animals', label: 'Dog', build: dog },
  cat: { category: 'Animals', label: 'Cat', build: cat },
  horse: { category: 'Animals', label: 'Horse', build: horse },
  cow: { category: 'Animals', label: 'Cow', build: cow },
  pig: { category: 'Animals', label: 'Pig', build: pig },
  sheep: { category: 'Animals', label: 'Sheep', build: sheep },
  chicken: { category: 'Animals', label: 'Chicken', build: chicken },
  deer: { category: 'Animals', label: 'Deer', build: deer },
  wolf: { category: 'Animals', label: 'Wolf', build: wolf },
  bear: { category: 'Animals', label: 'Bear', build: bear },
  fish: { category: 'Animals', label: 'Fish', build: fish },
  bird: { category: 'Animals', label: 'Bird', build: bird },
  table: { category: 'Interior', label: 'Table', build: table },
  chair: { category: 'Interior', label: 'Chair', build: chair },
  bed: { category: 'Interior', label: 'Bed', build: bed },
  sofa: { category: 'Interior', label: 'Sofa', build: sofa },
  bookshelf: { category: 'Interior', label: 'Bookshelf', build: bookshelf },
  desk: { category: 'Interior', label: 'Computer desk', build: desk },
  tv: { category: 'Interior', label: 'TV', build: tv },
  floorlamp: { category: 'Interior', label: 'Floor lamp', build: floorlamp },
  fridge: { category: 'Interior', label: 'Fridge', build: fridge },
  stove: { category: 'Interior', label: 'Stove', build: stove },
  toilet: { category: 'Interior', label: 'Toilet', build: toilet },
  bathtub: { category: 'Interior', label: 'Bathtub', build: bathtub },
  wardrobe: { category: 'Interior', label: 'Wardrobe', build: wardrobe },
  piano: { category: 'Interior', label: 'Piano', build: piano },
  coin: { category: 'Arcade', label: 'Coin', build: coin },
  star: { category: 'Arcade', label: 'Star', build: star },
  gem: { category: 'Arcade', label: 'Gem', build: gem },
  heart: { category: 'Arcade', label: 'Heart', build: heart },
  powerup: { category: 'Arcade', label: 'Power-up orb', build: powerup },
  spring: { category: 'Arcade', label: 'Jump pad', build: spring },
  floatplatform: { category: 'Arcade', label: 'Floating island', build: floatplatform },
  spikes: { category: 'Arcade', label: 'Spike trap', build: spikes },
  checkpoint: { category: 'Arcade', label: 'Checkpoint', build: checkpoint },
  key: { category: 'Arcade', label: 'Key', build: key },
  galleon: { category: 'Western', label: 'Pirate ship', build: galleon },
  cannon: { category: 'Western', label: 'Cannon', build: cannon },
  anchor: { category: 'Western', label: 'Anchor', build: anchor },
  pirate: { category: 'Western', label: 'Pirate', build: pirate },
  rowboat: { category: 'Western', label: 'Rowboat', build: rowboat },
  saloon: { category: 'Western', label: 'Saloon', build: saloon },
  wagon: { category: 'Western', label: 'Covered wagon', build: wagon },
  cowboy: { category: 'Western', label: 'Cowboy', build: cowboy },
  watertower: { category: 'Western', label: 'Water tower', build: watertower },
  minecart: { category: 'Western', label: 'Mine cart', build: minecart },
  totem: { category: 'Western', label: 'Totem pole', build: totem },
  trough: { category: 'Western', label: 'Water trough', build: trough },
  policecar: { category: 'City', label: 'Police car', build: policecar },
  ambulance: { category: 'City', label: 'Ambulance', build: ambulance },
};
