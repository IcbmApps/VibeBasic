// A library of 200 procedural low-poly models for Game3DView: weapons and props for first-person shooters, buildings and units for
// strategy games, fantasy, sci-fi, city, racing, horror, animals, furniture, arcade, western, military and nature pieces (this file
// and library3dB.ts, library3dC.ts). They are the fallback when a program (or the AI that wrote it) asks for a
// thing without designing it: "model:turret" or "gen:turret" gives a sentry gun, and each seed gives a slightly different one
// (barrel count, sizes, extras), so a base full of them does not look copy-pasted.
//
// Every builder makes the same Def as DefineModel (models3d.ts): parts in a main and a second colour plus fixed ones, standing on
// Y = 0, the front toward +Z. PlayStation 1 look: 6 to 45 parts each.

import { SHAPE, at, on, limb, blade, wheel, box, bev, cyl, cone, pyr, wedge, dome, sph, zrod, xrod, zcap, u, int, pick, def, spread, humanoid, ring, scaled, gable,
  DARK, STEEL, WOOD, LWOOD, STONE, GLASS, SKIN, BOOT, GOLD, RED, GLOWG, GLOWO, GLOWB, type Color, type R, type Def, type ModelPart } from './libparts3d';
import { LIBRARY_B } from './library3dB';
import { LIBRARY_C } from './library3dC';


import type { LibCategory, LibEntry } from './libparts3d';
export type { LibCategory };

// =================================================================================================================== FPS ====

function pistol(r: R): Def {
  const len = u(r, 0.26, 0.36), y = 0.13;
  return def('#3a3a3e', '#2a2a2e', [
    box(0.06, 0.07, len, 0, y + 0.05, 0.02, 'main'), box(0.055, 0.06, len * 0.85, 0, y, 0, 'second'),
    box(0.05, 0.17, 0.08, 0, 0, -len * 0.3, 'second', { pitch: -14 }), box(0.015, 0.05, 0.07, 0, y - 0.05, -len * 0.05, DARK),
    zrod(0.012, 0.03, 0, y + 0.085, len / 2 + 0.03, DARK), box(0.015, 0.02, 0.02, 0, y + 0.12, len / 2 - 0.01, DARK),
    ...(r() < 0.5 ? [zrod(0.022, 0.12, 0, y + 0.085, len / 2 + 0.09, DARK)] : []),   // a silencer
  ]);
}

function rifle(r: R): Def {
  const scope = r() < 0.5;
  return def('#3a3d36', '#5a4a30', [
    box(0.08, 0.12, 0.5, 0, 0.12, 0, 'main'), box(0.07, 0.13, 0.32, 0, 0.09, -0.4, 'second'),
    box(0.075, 0.09, 0.28, 0, 0.13, 0.36, 'second'), zrod(0.018, 0.32, 0, 0.18, 0.62, DARK),
    box(0.05, 0.2, 0.08, 0, -0.04, 0.1, DARK, { pitch: 16 }), box(0.05, 0.13, 0.06, 0, 0.0, -0.15, 'main', { pitch: -12 }),
    box(0.02, 0.06, 0.02, 0, 0.21, 0.46, DARK),
    ...(scope ? [zrod(0.03, 0.2, 0, 0.29, 0, DARK), zrod(0.038, 0.03, 0, 0.29, 0.1, DARK), box(0.02, 0.05, 0.03, 0, 0.24, 0, DARK)]
      : [box(0.03, 0.06, 0.18, 0, 0.24, -0.02, 'main')]),
  ]);
}

function shotgun(r: R): Def {
  const doubleBarrel = r() < 0.4, len = u(r, 0.5, 0.62);
  const barrels = doubleBarrel ? [zrod(0.024, len, -0.025, 0.17, 0.2, DARK), zrod(0.024, len, 0.025, 0.17, 0.2, DARK)]
    : [zrod(0.025, len, 0, 0.18, 0.2, DARK), zrod(0.02, len * 0.8, 0, 0.13, 0.15, DARK), box(0.07, 0.06, 0.18, 0, 0.1, 0.28, 'second')];
  return def('#3a3a3e', '#7a5530', [
    ...barrels, box(0.08, 0.1, 0.24, 0, 0.11, -0.1, 'main'), box(0.07, 0.14, 0.34, 0, 0.04, -0.38, 'second', { pitch: 9 }),
    box(0.015, 0.05, 0.07, 0, 0.07, -0.06, DARK),
  ]);
}

function sniper(r: R): Def {
  const len = u(r, 0.6, 0.8);
  return def('#4a4f3a', '#2e3226', [
    box(0.08, 0.1, 0.5, 0, 0.13, 0, 'main'), box(0.07, 0.14, 0.36, 0, 0.08, -0.42, 'main', { pitch: 6 }),
    box(0.09, 0.05, 0.3, 0, 0.11, -0.42, 'second'), zrod(0.016, len, 0, 0.19, 0.25 + len / 2, DARK),
    box(0.04, 0.04, 0.09, 0, 0.17, 0.25 + len, DARK),
    zrod(0.035, 0.34, 0, 0.31, 0.02, DARK), zrod(0.045, 0.06, 0, 0.31, 0.2, DARK), zrod(0.042, 0.05, 0, 0.31, -0.16, DARK),
    box(0.02, 0.06, 0.03, 0, 0.24, 0.08, DARK), box(0.02, 0.06, 0.03, 0, 0.24, -0.06, DARK),
    limb(SHAPE.box, 0.01, 0.18, -0.02, 0.15, 0.3, 200, 160, DARK), limb(SHAPE.box, 0.01, 0.18, 0.02, 0.15, 0.3, 160, 160, DARK),
    box(0.045, 0.12, 0.06, 0, 0.02, -0.12, 'second', { pitch: -12 }),
  ]);
}

function rocketLauncher(r: R): Def {
  const len = u(r, 1, 1.25), rad = u(r, 0.08, 0.11);
  return def('#5b6b3a', '#3a3f2a', [
    zrod(rad, len, 0, 0.26, 0, 'main'), zrod(rad * 1.2, 0.08, 0, 0.26, len / 2 - 0.04, 'second'), zrod(rad * 1.25, 0.1, 0, 0.26, -len / 2 + 0.05, 'second'),
    limb(SHAPE.cone, rad * 0.8, 0.18, 0, 0.26, len / 2, 0, 90, '#8a8a80'), box(0.05, 0.15, 0.07, 0, 0.05, 0.1, DARK, { pitch: -10 }),
    box(0.05, 0.13, 0.06, 0, 0.06, -0.2, DARK), box(0.08, 0.06, 0.12, -rad - 0.04, 0.3, 0.12, DARK), box(0.04, 0.04, 0.04, -rad - 0.04, 0.36, 0.12, GLOWO, { glow: true }),
  ]);
}

function grenade(r: R): Def {
  const h = u(r, 0.15, 0.2);
  return def('#4a5530', STEEL, [
    sph(0.14, h, 0.14, 0, h / 2, 0, 'main'), cyl(0.074, 0.012, 0, h * 0.35, 0, DARK), cyl(0.074, 0.012, 0, h * 0.62, 0, DARK),
    cyl(0.03, 0.05, 0, h - 0.01, 0, 'second'), box(0.02, 0.11, 0.03, 0.04, h * 0.45, 0, 'second', { roll: -8 }),
    at(SHAPE.cylinder, 0.05, 0.008, 0.05, -0.035, h + 0.03, 0, 'second', { roll: 90 }),
  ]);
}

function keycard(r: R): Def {
  const color = pick(r, ['#d02a2a', '#2a6ad0', '#d0b02a', '#2ab050']);
  return def(color, '#f0f0f0', [
    cyl(0.22, 0.03, 0, 0, 0, color, { glow: true }), box(0.3, 0.19, 0.015, 0, 0.25, 0, 'second', { yaw: 25 }),
    box(0.3, 0.05, 0.02, 0, 0.38, 0, 'main', { yaw: 25 }), box(0.06, 0.045, 0.02, -0.06, 0.29, 0.03, GOLD, { yaw: 25 }),
  ]);
}

function armor(r: R): Def {
  const pouches = int(r, 2, 4);
  return def('#3a4a5a', '#2a3440', [
    bev(0.5, 0.56, 0.26, 0, 0.1, 0, 'main'), box(0.15, 0.06, 0.26, -0.17, 0.64, 0, 'main'), box(0.15, 0.06, 0.26, 0.17, 0.64, 0, 'main'),
    bev(0.38, 0.3, 0.04, 0, 0.26, 0.13, 'second'), box(0.52, 0.05, 0.28, 0, 0.12, 0, DARK),
    ...spread(pouches, 0.3).map(x => box(0.09, 0.1, 0.06, x, 0.13, 0.15, 'second')),
  ]);
}

function turret(r: R): Def {
  const barrels = int(r, 1, 2), head = u(r, 0.55, 0.7);
  return def('#7a7f86', '#3e4248', [
    ...[0, 120, 240].map(a => limb(SHAPE.box, 0.05, 0.6, 0, 0.45, 0, a + 60, 130, 'second')),
    cyl(0.22, 0.25, 0, 0.3, 0, 'second'), cyl(0.1, 0.4, 0, 0.5, 0, STEEL),
    bev(head, 0.38, head * 1.1, 0, 0.85, 0, 'main'), box(0.2, 0.26, 0.36, head / 2 + 0.1, 0.88, -0.05, 'second'),
    ...spread(barrels, 0.16).map(x => zrod(0.045, 0.7, x, 1.02, head * 0.55 + 0.3, DARK)),
    sph(0.12, 0.12, 0.08, 0, 1.13, head * 0.55, '#ff3030', { glow: true }),
  ]);
}

function door(r: R): Def {
  const w = u(r, 2, 2.8), h = u(r, 2.8, 3.4), open = r() < 0.3 ? 0.35 : 0;
  return def('#8a9098', '#4a5058', [
    box(0.35, h, 0.6, -w / 2 - 0.17, 0, 0, 'second'), box(0.35, h, 0.6, w / 2 + 0.17, 0, 0, 'second'), box(w + 0.7, 0.45, 0.6, 0, h, 0, 'second'),
    box(w / 2, h, 0.2, -w / 4 - open, 0, 0, 'main'), box(w / 2, h, 0.2, w / 4 + open, 0, 0, 'main'),
    box(w / 2, 0.14, 0.22, -w / 4 - open, h * 0.45, 0, '#d8b020'), box(w / 2, 0.14, 0.22, w / 4 + open, h * 0.45, 0, '#d8b020'),
    box(0.3, 0.12, 0.1, 0, h + 0.16, 0.3, open ? GLOWG : '#ff4040', { glow: true }),
    ...(open ? [box(w * 0.3, h, 0.05, 0, 0, -0.05, DARK)] : []),
  ]);
}

function locker(r: R): Def {
  const n = int(r, 2, 4), ajar = int(r, -1, n - 1);
  const p: ModelPart[] = [];
  spread(n, (n - 1) * 0.52).forEach((x, i) => {
    p.push(box(0.5, 1.9, 0.5, x, 0, 0, 'main'));
    const dz = i === ajar ? 0.18 : 0, yaw = i === ajar ? -35 : 0;
    p.push(box(0.46, 1.8, 0.03, x + (i === ajar ? 0.06 : 0), 0.05, 0.26 + dz, 'second', { yaw }));
    for (const y of [1.55, 1.63, 1.71]) p.push(box(0.28, 0.03, 0.02, x, y, 0.28 + dz, DARK, { yaw }));
    p.push(box(0.03, 0.14, 0.03, x + 0.16, 0.95, 0.29 + dz, STEEL, { yaw }));
  });
  return def('#5a6a7a', '#6a7a8a', p);
}

function terminal(r: R): Def {
  const screens = int(r, 1, 3), w = 0.5 + screens * 0.35, glow = pick(r, [GLOWG, GLOWB, GLOWO]);
  return def('#5a5e66', '#3a3e46', [
    bev(w, 0.9, 0.6, 0, 0, 0, 'main'), wedge(w, 0.2, 0.45, 0, 0.9, 0.06, 'second'),
    ...spread(screens, w - 0.45).flatMap(x => [box(0.4, 0.34, 0.06, x, 1.15, -0.18, DARK, { pitch: -12 }), box(0.34, 0.28, 0.02, x, 1.18, -0.14, glow, { glow: true, pitch: -12 })]),
    ...spread(int(r, 3, 6), w - 0.3).map((x, i) => box(0.06, 0.03, 0.05, x, 1.04, 0.12, i % 2 ? RED : '#e0e0e0', { glow: true })),
    box(w - 0.1, 0.35, 0.02, 0, 0.3, 0.31, DARK),
  ]);
}

function pipes(r: R): Def {
  const n = int(r, 2, 4), len = u(r, 3, 5), p: ModelPart[] = [];
  for (let i = 0; i < n; i++) { const y = 0.6 + i * 0.4, rad = u(r, 0.1, 0.17); p.push(xrod(rad, len, 0, y, i * 0.05, i % 2 ? 'second' : 'main'), xrod(rad * 1.3, 0.12, len * u(r, -0.3, 0.3), y, i * 0.05, DARK)); }
  for (const x of [-len / 2 + 0.3, len / 2 - 0.3]) p.push(box(0.12, 0.5 + n * 0.4, 0.3, x, 0, 0, STEEL));
  const vx = u(r, -1, 1);
  p.push(cyl(0.12, 0.6, len / 2 - 0.05, 0, 0, 'main'), zrod(0.03, 0.25, vx, 0.6, 0.2, STEEL), at(SHAPE.cylinder, 0.36, 0.04, 0.36, vx, 0.6, 0.33, RED, { pitch: 90 }));
  return def('#8a6a3a', '#5a6e78', p);
}

function crates(r: R): Def {
  const p: ModelPart[] = [], base = int(r, 2, 3), s = u(r, 0.9, 1.2);
  const tex = { texture: 'crate', tile: 0 };
  spread(base, (base - 1) * s * 1.02).forEach(x => p.push(box(s, s, s, x, 0, u(r, -0.1, 0.1), 'main', { yaw: u(r, -8, 8), ...tex })));
  spread(base - 1, (base - 2) * s * 1.02).forEach(x => p.push(box(s, s, s, x, s, u(r, -0.1, 0.1), 'main', { yaw: u(r, -15, 15), ...tex })));
  if (r() < 0.6) p.push(box(s * 0.6, s * 0.6, s * 0.6, -base * s / 2 - 0.4, 0, s * 0.5, 'second', { yaw: 30, ...tex }));
  return def('#a07840', '#8a6a3a', p);
}

function drone(r: R): Def {
  const arms = pick(r, [4, 4, 6]), span = u(r, 0.6, 0.8), y = 1.4, p: ModelPart[] = [];
  p.push(sph(0.55, 0.22, 0.6, 0, y, 0, 'main'), dome(0.2, 0.15, 0, y + 0.08, 0, 'second'), sph(0.1, 0.1, 0.1, 0, y - 0.02, 0.3, '#ff3030', { glow: true }));
  for (let i = 0; i < arms; i++) {
    const a = 45 + i * 360 / arms, sx = Math.sin(a * Math.PI / 180) * span, sz = Math.cos(a * Math.PI / 180) * span;
    p.push(blade(0.08, 0.05, span, 0, y, 0, a, 0, 'second'), cyl(0.07, 0.1, sx, y - 0.02, sz, DARK), at(SHAPE.cylinder, 0.5, 0.015, 0.5, sx, y + 0.1, sz, '#b0b8c0'));
  }
  p.push(box(0.04, 0.3, 0.04, -0.15, y - 0.4, 0, DARK), box(0.04, 0.3, 0.04, 0.15, y - 0.4, 0, DARK));
  return def('#d8dce0', '#3a3e46', p);
}

function robot(r: R): Def {
  const h = u(r, 1.4, 1.8), guns = r() < 0.6, p: ModelPart[] = [];
  for (const s of [-1, 1]) {
    p.push(limb(SHAPE.box, 0.12, 0.9, 0.45 * s, h, 0, 0, 160, 'second'), limb(SHAPE.box, 0.1, 0.95, 0.45 * s, h - 0.85, -0.3, 180, 160, 'second'));
    p.push(box(0.35, 0.15, 0.6, 0.45 * s, 0, -0.05, 'second'), sph(0.26, 0.26, 0.26, 0.45 * s, h - 0.85, -0.3, DARK));
  }
  p.push(bev(1.2, 0.8, 1.1, 0, h - 0.05, 0, 'main'), bev(0.6, 0.35, 0.5, 0, h + 0.75, 0.15, 'main'), box(0.45, 0.1, 0.05, 0, h + 0.88, 0.41, '#ff3030', { glow: true }));
  for (const s of [-1, 1]) {
    p.push(box(0.3, 0.3, 0.4, 0.75 * s, h + 0.4, 0, 'second'));
    if (guns) p.push(zrod(0.08, 0.9, 0.78 * s, h + 0.25, 0.45, DARK), zrod(0.11, 0.2, 0.78 * s, h + 0.25, 0.05, 'second'));
    else p.push(limb(SHAPE.box, 0.09, 0.7, 0.78 * s, h + 0.45, 0, 0, 140, 'second'), box(0.2, 0.22, 0.2, 0.78 * s, h - 0.3, 0.45, DARK));
  }
  if (r() < 0.6) p.push(cyl(0.02, 0.6, -0.4, h + 0.75, -0.3, DARK), sph(0.06, 0.06, 0.06, -0.4, h + 1.37, -0.3, '#ff3030', { glow: true }));
  return def('#8a8f80', '#4a4e44', p);
}

function zombie(r: R): Def {
  const p = humanoid(r, { body: 'main', legs: 'second', skin: pick(r, ['#8aa070', '#9aa880', '#7a9468']), head: 'none', reach: true });
  p.push(box(0.12, 0.08, 0.02, u(r, -0.1, 0.1), u(r, 1.0, 1.3), 0.16, '#6a1a1a'), box(0.05, 0.04, 0.02, -0.06, 1.66, 0.12, '#ffe060', { glow: true }),
    box(0.05, 0.04, 0.02, 0.06, 1.66, 0.12, '#ffe060', { glow: true }), box(0.26, 0.06, 0.26, 0, 1.76, 0, '#3a3020'));
  p[6] = { ...p[6], roll: u(r, -14, 14) };   // the head hangs to one side
  return def('#5a5a48', '#3a3a50', p);
}

function spider(r: R): Def {
  const s = u(r, 0.8, 1.3), y = 0.6 * s, p: ModelPart[] = [];
  p.push(sph(0.9 * s, 0.7 * s, 1.1 * s, 0, y + 0.15 * s, -0.75 * s, 'main'), sph(0.6 * s, 0.45 * s, 0.6 * s, 0, y, 0, 'second'), sph(0.38 * s, 0.32 * s, 0.38 * s, 0, y, 0.42 * s, 'second'));
  for (const x of [-0.08, 0.08]) p.push(sph(0.08 * s, 0.08 * s, 0.08 * s, x * s, y + 0.06 * s, 0.6 * s, '#ff3030', { glow: true }));
  p.push(limb(SHAPE.cone, 0.04 * s, 0.25 * s, -0.08 * s, y - 0.05 * s, 0.55 * s, 20, 120, DARK), limb(SHAPE.cone, 0.04 * s, 0.25 * s, 0.08 * s, y - 0.05 * s, 0.55 * s, -20, 120, DARK));
  for (const side of [-1, 1]) for (let i = 0; i < 4; i++) {
    const a = side * (40 + i * 32), up = 0.55 * s, tilt = 55;
    const bx = side * 0.2 * s, bz = (0.15 - i * 0.12) * s, sa = Math.sin(a * Math.PI / 180), ca = Math.cos(a * Math.PI / 180);
    const kx = bx + Math.sin(tilt * Math.PI / 180) * sa * up, ky = y + Math.cos(tilt * Math.PI / 180) * up, kz = bz + Math.sin(tilt * Math.PI / 180) * ca * up;
    p.push(limb(SHAPE.capsule, 0.05 * s, up, bx, y, bz, a, tilt, 'second'), limb(SHAPE.cone, 0.05 * s, ky / Math.cos(25 * Math.PI / 180), kx, ky, kz, a, 155, 'main'));
  }
  return def('#3a2a3a', '#5a3a4a', p);
}

// =================================================================================================================== RTS ====

function hq(r: R): Def {
  const w = u(r, 6, 8), d = u(r, 5, 7), p: ModelPart[] = [];
  p.push(box(w + 1, 0.3, d + 1, 0, 0, 0, STONE), bev(w, 2.6, d, 0, 0.3, 0, 'main', { texture: 'metal', tile: 2 }), bev(w * 0.6, 1.6, d * 0.6, 0, 2.9, -0.3, 'main'));
  p.push(box(w * 0.9, 0.25, 0.05, 0, 2, d / 2 + 0.02, GLOWB, { glow: true }), box(1.8, 1.6, 0.1, 0, 0.3, d / 2 + 0.03, DARK));
  if (r() < 0.6) p.push(dome(w * 0.18, 0.9, 0, 4.5, -0.3, 'second')); else p.push(box(w * 0.35, 0.1, w * 0.35, 0, 4.5, -0.3, '#3a3a3a'), box(0.8, 0.02, 0.15, 0, 4.6, -0.3, '#e0e0e0'));
  p.push(cyl(0.05, 2, w * 0.25, 4.5, -d * 0.2, DARK), sph(0.15, 0.15, 0.15, w * 0.25, 6.5, -d * 0.2, '#ff3030', { glow: true }));
  for (const s of [-1, 1]) p.push(cyl(0.05, 2.5, s * (w / 2 + 0.3), 0.3, d / 2 + 0.3, '#c0c0c0'), box(0.9, 0.55, 0.03, s * (w / 2 + 0.3) + 0.47, 2.2, d / 2 + 0.3, 'second'));
  return def('#8a9098', '#2a5aa8', p);
}

function factory(r: R): Def {
  const w = u(r, 6, 8), d = u(r, 4.5, 6), teeth = int(r, 3, 4), stacks = int(r, 1, 3), p: ModelPart[] = [];
  p.push(box(w, 3, d, 0, 0, 0, 'main', { texture: 'bricks', tile: 2 }));
  spread(teeth, d - d / teeth).forEach(z => p.push(wedge(w, 1.1, d / teeth, 0, 3, z, 'second', { yaw: 180 })));
  spread(stacks, w * 0.5).forEach(x => p.push(cyl(0.35, u(r, 3, 4.5), x, 3, -d / 2 + 0.6, '#8a6a5a'), cyl(0.4, 0.2, x, 6.3, -d / 2 + 0.6, DARK)));
  p.push(box(2.4, 2.2, 0.1, 0, 0, d / 2 + 0.02, '#5a5e66'), ...[0.4, 0.9, 1.4, 1.9].map(y => box(2.4, 0.04, 0.12, 0, y, d / 2 + 0.03, DARK)));
  p.push(cyl(0.9, 2.2, w / 2 + 1.1, 0, 0, '#a8acb0'), dome(0.9, 0.5, w / 2 + 1.1, 2.2, 0, '#a8acb0'), xrod(0.12, 1, w / 2 + 0.3, 1.8, 0, STEEL));
  return def('#9a5a44', '#5a5e66', p);
}

function refinery(r: R): Def {
  const n = int(r, 2, 4), p: ModelPart[] = [];
  const xs = spread(n, (n - 1) * 2.2);
  p.push(box((n - 1) * 2.2 + 3, 0.3, 4, 0, 0, 0, STONE));
  xs.forEach((x, i) => { const h = u(r, 2.5, 4); p.push(cyl(0.9, h, x, 0.3, -0.5, 'main'), dome(0.9, 0.5, x, 0.3 + h, -0.5, 'second'), cyl(0.92, 0.12, x, 0.3 + h * 0.5, -0.5, 'second'));
    if (i < n - 1) p.push(xrod(0.12, 1.4, x + 1.1, 1.5 + i * 0.3, -0.5, STEEL)); });
  p.push(box(2, 1.4, 1.2, xs[0], 0.3, 1.3, 'second'), cyl(0.12, 4.5, xs[n - 1] + 0.3, 0.3, 1.3, STEEL), cone(0.25, 0.4, xs[n - 1] + 0.3, 4.8, 1.3, GLOWO, { glow: true }));
  return def('#c8c0a8', '#d0a030', p);
}

function powerplant(r: R): Def {
  const H = u(r, 5, 7), rad = u(r, 1.6, 2.1), p: ModelPart[] = [];
  const prof = [1, 0.88, 0.76, 0.7, 0.72, 0.8];
  prof.forEach((k, i) => p.push(cyl(rad * k, H / prof.length + 0.02, -1.5, i * H / prof.length, 0, 'main')));
  for (let i = 0; i < 3; i++) p.push(sph(rad * 1.2, rad * 0.7, rad * 1.2, -1.5 + u(r, -0.4, 0.4), H + 0.3 + i * 0.7, u(r, -0.3, 0.3), '#e8eef0'));
  p.push(box(2.6, 2, 3, 2.2, 0, 0, 'second', { texture: 'metal', tile: 2 }), cyl(0.3, H * 0.9, 3.2, 2, -1, '#a0a0a0'), cyl(0.32, 0.4, 3.2, 2 + H * 0.9 - 0.4, -1, RED));
  p.push(box(1.2, 0.5, 0.05, 2.2, 1.2, 1.52, '#ffe040', { glow: true }), box(0.2, 0.4, 0.06, 2.2, 1.25, 1.53, DARK, { roll: 20 }));
  return def('#d8d4cc', '#7a7f86', p);
}

function radar(r: R): Def {
  const h = u(r, 2.5, 4), dish = u(r, 1.2, 1.8), p: ModelPart[] = [];
  p.push(bev(2.6, 1.4, 2.6, 0, 0, 0, 'second'), box(0.8, 1.2, 0.08, 0, 0, 1.31, DARK));
  for (const [x, z] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) p.push(limb(SHAPE.box, 0.05, h + 0.05, x, 1.4, z, Math.atan2(-x, -z) * 180 / Math.PI, 8, STEEL));
  for (let i = 1; i <= 3; i++) p.push(box(1 - i * 0.15, 0.06, 1 - i * 0.15, 0, 1.4 + i * h / 4, 0, STEEL));
  p.push(cyl(0.2, 0.4, 0, 1.4 + h, 0, DARK), at(SHAPE.dome, dish * 2, dish * 0.55, dish * 2, 0, 1.8 + h + dish * 0.3, 0.2, 'main', { pitch: 120 }),
    limb(SHAPE.cylinder, 0.03, dish * 0.9, 0, 1.8 + h + dish * 0.3, 0.2, 0, 60, DARK), sph(0.12, 0.12, 0.12, 0, 1.8 + h + dish * 0.75, 0.2 + dish * 0.78, '#ff3030', { glow: true }));
  return def('#e0e4e8', '#6a7a6a', p);
}

function windmill(r: R): Def {
  const H = u(r, 5, 7), sails = pick(r, [4, 4, 5]), len = u(r, 2.6, 3.4), turn = u(r, 0, 90), p: ModelPart[] = [];
  p.push(cyl(1.3, H * 0.5, 0, 0, 0, 'main', { texture: 'stone', tile: 2 }), cyl(1.05, H * 0.5, 0, H * 0.5, 0, 'main', { texture: 'stone', tile: 2 }), cone(1.35, 1.6, 0, H, 0, 'second'));
  p.push(box(0.7, 1.2, 0.1, 0, 0, 1.3, WOOD), box(0.4, 0.5, 0.1, 0, H * 0.6, 1.07, DARK));
  const hy = H + 0.3, hz = 1.35;
  p.push(zrod(0.15, 0.6, 0, hy, hz - 0.2, DARK));
  for (let i = 0; i < sails; i++) {
    const a = turn + i * 360 / sails, sa = Math.sin(a * Math.PI / 180), ca = Math.cos(a * Math.PI / 180);
    p.push(at(SHAPE.box, 0.1, len, 0.06, -sa * len / 2, hy + ca * len / 2, hz, WOOD, { roll: a }), at(SHAPE.box, 0.6, len * 0.75, 0.03, -sa * len * 0.58 + ca * 0.32, hy + ca * len * 0.58 + sa * 0.32, hz + 0.03, '#e8e0cc', { roll: a }));
  }
  return def('#c8bca0', '#8b3a2a', p);
}

function barn(r: R): Def {
  const w = u(r, 4, 5.5), d = u(r, 5, 7), h = u(r, 2.4, 3), p: ModelPart[] = [], rise = w * 0.38, slope = Math.hypot(w / 2, rise);
  const ang = Math.atan2(rise, w / 2) * 180 / Math.PI;
  p.push(box(w, h, d, 0, 0, 0, 'main', { texture: 'wood', tile: 2 }), on(SHAPE.pyramid, w, rise, d, 0, h, 0, 'main'));
  for (const s of [-1, 1]) p.push(at(SHAPE.box, slope + 0.2, 0.12, d + 0.3, s * w / 4, h + rise / 2 + 0.06, 0, 'second', { roll: -s * ang }));
  p.push(box(w * 0.45, h * 0.8, 0.08, 0, 0, d / 2 + 0.03, '#e8e0d0'), box(w * 0.42, h * 0.75, 0.06, 0, 0.02, d / 2 + 0.06, 'main'));
  for (const s of [-1, 1]) p.push(at(SHAPE.box, 0.12, Math.hypot(w * 0.42, h * 0.75), 0.05, 0, h * 0.4, d / 2 + 0.1, '#e8e0d0', { roll: s * Math.atan2(w * 0.42, h * 0.75) * 180 / Math.PI }));
  if (r() < 0.7) { const sx = w / 2 + 1.3; p.push(cyl(1.1, h * 2, sx, 0, -d / 4, '#b8bcc0'), dome(1.1, 0.8, sx, h * 2, -d / 4, '#8a8e92')); }
  for (let i = 0; i < int(r, 1, 3); i++) p.push(xrod(0.45, 0.9, -w / 2 - 0.8, 0.45, d / 2 - 0.5 - i * 1.1, '#d8c070'));
  return def('#a83a2a', '#5a4a40', p);
}

function mine(r: R): Def {
  const p: ModelPart[] = [];
  p.push(sph(6, 4, 4, 0, 0.8, -1.5, 'main'), sph(3, 2.5, 3, -2.3, 0.4, -0.6, 'second'), sph(3, 2.2, 3, 2.4, 0.3, -0.7, 'main'));
  p.push(box(2, 2.2, 0.6, 0, 0, 0.55, '#141414'));
  for (const s of [-1, 1]) p.push(box(0.25, 2.4, 0.25, s * 1.1, 0, 0.9, WOOD));
  p.push(box(2.6, 0.3, 0.3, 0, 2.4, 0.9, WOOD));
  for (const s of [-1, 1]) p.push(box(0.08, 0.08, 4, s * 0.45, 0, 2.8, STEEL));
  for (let i = 0; i < 7; i++) p.push(box(1.3, 0.06, 0.18, 0, 0, 1.1 + i * 0.6, WOOD));
  const cz = u(r, 2.5, 4);
  p.push(box(0.9, 0.55, 1.2, 0, 0.18, cz, '#5a5e66'), ...[-1, 1].flatMap(sx => [-1, 1].map(sz => wheel(0.13, 0.06, sx * 0.47, 0.13, cz + sz * 0.4, DARK))));
  for (let i = 0; i < 4; i++) p.push(sph(0.3, 0.25, 0.3, u(r, -0.25, 0.25), 0.7, cz + u(r, -0.35, 0.35), pick(r, [GOLD, '#b0b8c0', '#60c0e0'])));
  if (r() < 0.6) p.push(cyl(0.05, 1.6, 1.6, 0, 1.4, DARK), box(0.3, 0.25, 0.3, 1.6, 1.6, 1.4, GLOWO, { glow: true }));
  return def(STONE, '#77746c', p);
}

function keep(r: R): Def {
  const round = r() < 0.5, h = u(r, 6, 9), rad = u(r, 1.8, 2.4), p: ModelPart[] = [];
  const stone = { texture: 'stone', tile: 2 };
  if (round) p.push(cyl(rad, h, 0, 0, 0, 'main', stone), cyl(rad + 0.3, 0.5, 0, h, 0, 'main', stone), ...ring(10, rad + 0.15, 0.55, 0.6, 0.35, 0, h + 0.5, 0, 'main'));
  else p.push(box(rad * 2, h, rad * 2, 0, 0, 0, 'main', stone), box(rad * 2 + 0.6, 0.5, rad * 2 + 0.6, 0, h, 0, 'main', stone),
    ...[-1, 1].flatMap(s => spread(4, rad * 2).flatMap(t => [box(0.4, 0.6, 0.35, t, h + 0.5, s * (rad + 0.12), 'main'), box(0.35, 0.6, 0.4, s * (rad + 0.12), h + 0.5, t, 'main')])));
  if (r() < 0.55) p.push(round ? cone(rad + 0.2, h * 0.4, 0, h + 0.5, 0, 'second') : pyr(rad * 2 + 0.4, h * 0.4, rad * 2 + 0.4, 0, h + 0.5, 0, 'second'));
  p.push(box(1.1, 1.8, 0.2, 0, 0, rad - 0.05, WOOD), dome(0.55, 0.35, 0, 1.6, rad + 0.02, WOOD));
  for (const y of [h * 0.45, h * 0.7]) p.push(box(0.25, 0.6, 0.1, 0, y, rad, '#141414'));
  p.push(cyl(0.04, 2, 0, h + 0.5, 0, DARK), box(1, 0.6, 0.03, 0.52, h + 1.8, 0, pick(r, [RED, '#2a5aa8', GOLD])));
  return def('#9a968c', '#3a4a6a', p);
}

function gate(r: R): Def {
  const gap = u(r, 3, 4.2), h = u(r, 4, 5.5), tw = 1.8, p: ModelPart[] = [];
  const stone = { texture: 'stone', tile: 2 };
  for (const s of [-1, 1]) p.push(box(tw, h + 1, tw, s * (gap / 2 + tw / 2), 0, 0, 'main', stone), ...[-1, 1].map(t => box(0.45, 0.5, 0.45, s * (gap / 2 + tw / 2) + t * 0.6, h + 1, 0.6, 'main')));
  p.push(box(gap, 1.4, tw * 0.9, 0, h - 0.4, 0, 'main', stone), ...spread(4, gap - 0.4).map(x => box(0.4, 0.45, 0.4, x, h + 1, 0.6, 'main')));
  const drop = r() < 0.5 ? 0 : u(r, 1.2, 2.2);
  spread(6, gap - 0.4).forEach(x => p.push(box(0.08, h - 0.4 - drop, 0.08, x, drop, 0.2, 'second')));
  for (let y = drop + 0.4; y < h - 0.4; y += 0.7) p.push(box(gap - 0.2, 0.08, 0.08, 0, y, 0.2, 'second'));
  return def('#9a968c', '#3a3a3e', p);
}

function harvester(r: R): Def {
  const p: ModelPart[] = [], wheels = pick(r, [4, 6]);
  p.push(bev(2.4, 0.8, 4.2, 0, 0.5, 0, 'main'), bev(1.3, 1, 1.2, -0.5, 1.3, 1.2, 'main'), box(1.1, 0.45, 0.05, -0.5, 1.7, 1.82, GLASS));
  p.push(bev(2, 1.5, 2.2, 0.1, 1.3, -0.9, 'second'), box(2.1, 0.1, 2.3, 0.1, 2.8, -0.9, DARK));
  p.push(xrod(0.45, 2.4, 0, 0.6, 2.6, STEEL), ...spread(5, 2).map(x => limb(SHAPE.cone, 0.12, 0.4, x, 0.6, 2.6, 0, 60, DARK)));
  spread(wheels / 2, 3).forEach(z => p.push(wheel(0.5, 0.35, -1.3, 0.5, z, DARK), wheel(0.5, 0.35, 1.3, 0.5, z, DARK)));
  p.push(box(0.15, 0.2, 0.15, 0.7, 2.3, 1.4, GLOWO, { glow: true }));
  return def('#d8b030', '#a88a30', p);
}

function apc(r: R): Def {
  const p: ModelPart[] = [], axles = int(r, 3, 4);
  p.push(bev(2.4, 1.2, 4.6, 0, 0.55, 0, 'main'), wedge(2.4, 0.6, 1.2, 0, 1.15, 1.7, 'main'), box(2.4, 0.6, 0.4, 0, 1.15, 2.5, 'second', { pitch: -40 }));
  spread(axles, 3.4).forEach(z => p.push(wheel(0.48, 0.3, -1.3, 0.48, z, DARK), wheel(0.48, 0.3, 1.3, 0.48, z, DARK)));
  p.push(cyl(0.55, 0.45, 0, 1.75, -0.2, 'second'), zrod(0.06, 1.2, 0.1, 2, 0.6, DARK), box(0.5, 0.06, 0.5, -0.6, 1.75, -1.4, 'second'));
  for (const s of [-1, 1]) p.push(box(0.05, 0.2, 0.3, s * 1.22, 1.3, 2, GLASS), box(0.1, 0.1, 0.05, s * 0.9, 0.9, 2.31, '#ffe8a0', { glow: true }));
  return def('#6a7048', '#4a5034', p);
}

function artillery(r: R): Def {
  const elev = u(r, 25, 55), len = u(r, 2.6, 3.4), p: ModelPart[] = [];
  p.push(box(1.3, 0.35, 1, 0, 0.6, 0, 'main'), wheel(0.65, 0.18, -0.85, 0.65, 0, DARK), wheel(0.65, 0.18, 0.85, 0.65, 0, DARK), xrod(0.06, 1.9, 0, 0.65, 0, STEEL));
  for (const s of [-1, 1]) p.push(limb(SHAPE.box, 0.07, 2.4, s * 0.3, 0.6, -0.2, 180 + s * 14, 98, 'second'));
  p.push(box(1.8, 0.9, 0.06, 0, 0.75, 0.55, 'main', { pitch: -10 }));
  p.push(limb(SHAPE.cylinder, 0.18, 0.9, 0, 1.05, -0.5, 0, 90 - elev, 'second'), limb(SHAPE.cylinder, 0.09, len, 0, 1.05, -0.1, 0, 90 - elev, DARK));
  return def('#5b6b3a', '#4a5530', p);
}

function helicopter(r: R): Def {
  const blades = pick(r, [2, 3, 4]), y = 0.55, rot = u(r, 0, 90), p: ModelPart[] = [];
  p.push(sph(1.6, 1.5, 3, 0, y + 0.85, 0.3, 'main'), sph(1.2, 0.9, 1.1, 0, y + 1, 1.35, GLASS), zrod(0.2, 3.4, 0, y + 1.1, -2.6, 'main'));
  p.push(box(0.08, 1, 0.6, 0, y + 1, -4.2, 'second'), box(1.2, 0.06, 0.4, 0, y + 1, -3.9, 'second'), xrod(0.08, 0.3, 0.2, y + 1.6, -4.2, DARK), at(SHAPE.cylinder, 0.9, 0.03, 0.9, 0.3, y + 1.6, -4.2, '#b0b8c0', { roll: 90 }));
  p.push(cyl(0.12, 0.45, 0, y + 1.55, 0.2, DARK));
  for (let i = 0; i < blades; i++) p.push(blade(0.25, 0.04, 3.4, 0, y + 1.98, 0.2, rot + i * 360 / blades, 0, DARK));
  for (const s of [-1, 1]) p.push(box(0.08, 0.08, 2.8, s * 0.7, 0, 0.3, DARK), box(0.06, 0.55, 0.06, s * 0.6, 0.05, 1, DARK), box(0.06, 0.55, 0.06, s * 0.6, 0.05, -0.4, DARK));
  if (r() < 0.5) for (const s of [-1, 1]) p.push(box(0.9, 0.06, 0.3, s * 1.1, y + 0.8, 0.2, 'second'), zrod(0.1, 0.9, s * 1.35, y + 0.7, 0.3, DARK));
  return def('#4a5a4a', '#3a4434', p);
}

function jet(r: R): Def {
  const sweep = u(r, 25, 45), span = u(r, 2.4, 3.2), y = 1, p: ModelPart[] = [];
  p.push(zcap(0.4, 5, 0, y, 0, 'main'), limb(SHAPE.cone, 0.36, 1, 0, y, 2.4, 0, 90, 'second'), sph(0.5, 0.45, 1.4, 0, y + 0.3, 1.2, GLASS));
  for (const s of [-1, 1]) {
    p.push(blade(1.6, 0.07, span, s * 0.3, y, 0.4, s * (90 + sweep), 0, 'main'), blade(0.7, 0.05, 1.3, s * 0.2, y + 0.05, -2, s * (90 + sweep), 0, 'main'));
    p.push(at(SHAPE.box, 0.06, 1.2, 0.8, s * 0.35, y + 0.7, -2.1, 'second', { roll: -s * 15 }), box(0.35, 0.35, 1.2, s * 0.45, y - 0.25, 0.6, 'second'));
  }
  p.push(cyl(0.32, 0.1, 0, y - 0.05, -2.6, GLOWO, { glow: true, pitch: 90 }));
  for (const z of [1.6, -1]) p.push(box(0.05, y - 0.35, 0.05, 0, 0, z, DARK), wheel(0.12, 0.08, 0, 0.12, z, DARK));
  return def('#8a96a2', '#5d6b78', p);
}

function boat(r: R): Def {
  const L = u(r, 4.5, 6), w = u(r, 1.6, 2.2), p: ModelPart[] = [], armed = r() < 0.5;
  p.push(bev(w, 0.9, L, 0, 0, 0, 'main'), box(w * 0.7071, 0.9, w * 0.7071, 0, 0, L / 2, 'main', { yaw: 45 }), box(w + 0.05, 0.12, L, 0, 0.75, 0, 'second'));
  p.push(bev(w * 0.6, 0.9, L * 0.3, 0, 0.9, -L * 0.1, 'second'), box(w * 0.5, 0.25, 0.05, 0, 1.45, L * 0.05 + 0.03, GLASS));
  p.push(cyl(0.05, 1.6, 0, 1.8, -L * 0.15, DARK), box(0.5, 0.05, 0.05, 0, 3, -L * 0.15, DARK));
  if (armed) p.push(cyl(0.25, 0.3, 0, 0.9, L * 0.3, DARK), zrod(0.04, 0.8, 0, 1.15, L * 0.3 + 0.45, DARK));
  else p.push(box(0.7, 0.4, 0.5, 0.2, 0.9, L * 0.3, LWOOD), box(0.5, 0.3, 0.4, -0.3, 0.9, L * 0.35, LWOOD));
  p.push(box(0.08, 0.6, 0.3, 0, -0.1, -L / 2 - 0.1, DARK));
  return def('#e0e0d8', '#2a5aa8', p);
}

function knight(r: R): Def {
  const p = humanoid(r, { body: 'main', legs: 'second', head: 'none', bulk: 1.08 });
  p.push(bev(0.3, 0.34, 0.3, 0, 1.48, 0, 'main'), box(0.2, 0.03, 0.02, 0, 1.64, 0.15, DARK));
  if (r() < 0.6) p.push(sph(0.08, 0.35, 0.25, 0, 1.92, -0.04, pick(r, [RED, '#2a5aa8', '#f0f0f0'])));
  p.push(box(0.04, 0.85, 0.1, 0.38, 0.95, 0.12, '#c8ccd0', { pitch: 30 }), box(0.22, 0.04, 0.05, 0.38, 0.92, 0.07, GOLD), box(0.05, 0.14, 0.05, 0.38, 0.8, 0.0, WOOD, { pitch: 30 }));
  p.push(bev(0.08, 0.7, 0.55, -0.44, 0.7, 0.05, 'second'), box(0.09, 0.25, 0.1, -0.45, 0.95, 0.05, GOLD));
  return def('#b0b4b8', '#8a2a2a', p);
}

function archer(r: R): Def {
  const p = humanoid(r, { body: 'main', legs: 'second', head: 'hood' });
  const bx = -0.45, by = 1.1;
  p.push(at(SHAPE.box, 0.04, 0.6, 0.04, bx, by + 0.28, 0.12, WOOD, { pitch: -18 }), at(SHAPE.box, 0.04, 0.6, 0.04, bx, by - 0.28, 0.12, WOOD, { pitch: 18 }),
    box(0.01, 1.1, 0.01, bx, by - 0.55, 0.0, '#e0e0d0'));
  p.push(cyl(0.08, 0.6, 0.12, 1.05, -0.2, LWOOD, { roll: -18 }), ...spread(3, 0.08).map(x => box(0.02, 0.08, 0.02, 0.2 + x, 1.62, -0.2, '#f0f0f0')));
  return def(pick(r, ['#3a6a30', '#5a4a30', '#2a4a3a']), '#4a3a2a', p);
}

function worker(r: R): Def {
  const p = humanoid(r, { body: 'main', legs: 'second', head: 'cap' });
  const tool = r() < 0.5;
  if (tool) p.push(at(SHAPE.box, 0.04, 0.9, 0.04, 0.38, 1.35, -0.05, WOOD, { roll: -35 }), at(SHAPE.box, 0.45, 0.05, 0.05, 0.62, 1.72, -0.05, STEEL, { roll: -35 }));
  else p.push(at(SHAPE.box, 0.04, 0.9, 0.04, 0.38, 1.35, -0.05, WOOD, { roll: -35 }), box(0.22, 0.14, 0.06, 0.66, 1.74, -0.05, STEEL, { roll: -35 }));
  p.push(sph(0.45, 0.5, 0.4, -0.05, 1.2, -0.3, '#c8b080'));
  return def(pick(r, ['#c87a30', '#3a6ea5', '#8a6a40']), '#3a3a50', p);
}

function catapult(r: R): Def {
  const p: ModelPart[] = [], arm = u(r, 2.4, 3), tilt = u(r, 10, 50);
  for (const s of [-1, 1]) p.push(box(0.2, 0.25, 3, s * 0.7, 0.35, 0, 'main'), box(0.2, 1.3, 0.2, s * 0.6, 0.6, 0.2, 'main'), limb(SHAPE.box, 0.08, 1.4, s * 0.6, 0.6, -0.6, 0, 35, 'main'));
  for (const z of [-1, 1]) p.push(wheel(0.4, 0.15, -0.9, 0.4, z * 1.1, 'second'), wheel(0.4, 0.15, 0.9, 0.4, z * 1.1, 'second'), xrod(0.05, 1.9, 0, 0.4, z * 1.1, DARK));
  p.push(box(1.4, 0.2, 0.2, 0, 0.5, 1.3, 'main'), xrod(0.08, 1.4, 0, 1.85, 0.2, DARK));
  p.push(limb(SHAPE.box, 0.08, arm, 0, 1.6, 0.6, 180, tilt, LWOOD), box(0.55, 0.25, 0.55, 0, 1.6 + Math.cos(tilt * Math.PI / 180) * arm - 0.1, 0.6 - Math.sin(tilt * Math.PI / 180) * arm, 'second'));
  p.push(sph(0.35, 0.35, 0.35, 0, 1.75 + Math.cos(tilt * Math.PI / 180) * arm, 0.6 - Math.sin(tilt * Math.PI / 180) * arm, STONE), box(0.6, 0.6, 0.6, 0, 1.2, 1.05, STONE));
  return def('#8a6a40', '#5a4028', p);
}

function crystals(r: R): Def {
  const n = int(r, 4, 8), color = pick(r, ['#40d0ff', '#60ff90', '#c060ff', '#ffd040']), p: ModelPart[] = [];
  p.push(sph(2.4, 0.7, 2.2, 0, 0.1, 0, 'second'), sph(1.2, 0.5, 1, 0.9, 0.1, 0.6, 'second'));
  for (let i = 0; i < n; i++) {
    const a = u(r, 0, 360), d = i === 0 ? 0 : u(r, 0.3, 0.8), h = i === 0 ? u(r, 1.6, 2.2) : u(r, 0.6, 1.4);
    const x = Math.sin(a * Math.PI / 180) * d, z = Math.cos(a * Math.PI / 180) * d;
    p.push(limb(SHAPE.cylinder, h * 0.12, h * 0.75, x, 0.3, z, a, d * 35, 'main', { glow: true }), limb(SHAPE.cone, h * 0.12, h * 0.3, x + Math.sin(a * Math.PI / 180) * Math.sin(d * 35 * Math.PI / 180) * h * 0.74, 0.3 + Math.cos(d * 35 * Math.PI / 180) * h * 0.74, z + Math.cos(a * Math.PI / 180) * Math.sin(d * 35 * Math.PI / 180) * h * 0.74, a, d * 35, 'main', { glow: true }));
  }
  return def(color, '#6a6670', p);
}

function lumber(r: R): Def {
  const rows = int(r, 2, 4), len = u(r, 2.6, 3.4), rad = u(r, 0.18, 0.25), p: ModelPart[] = [];
  for (let row = 0; row < rows; row++) {
    const n = rows - row + 1;
    spread(n, (n - 1) * rad * 2).forEach(z => { p.push(xrod(rad, len, u(r, -0.15, 0.15), rad + row * rad * 1.75, z, 'main'), xrod(rad * 0.8, 0.02, len / 2 + 0.01, rad + row * rad * 1.75, z, '#d8b880')); });
  }
  p.push(cyl(0.4, 0.5, len / 2 + 1, 0, 0.5, 'main'), cyl(0.38, 0.02, len / 2 + 1, 0.5, 0.5, '#d8b880'));
  if (r() < 0.7) p.push(at(SHAPE.box, 0.05, 0.7, 0.05, len / 2 + 1.05, 0.8, 0.5, LWOOD, { roll: 20 }), box(0.06, 0.15, 0.2, len / 2 + 0.95, 0.48, 0.5, STEEL, { roll: 20 }));
  return def('#7a5230', '#5a3a20', p);
}

// ================================================================================================================= World ====

function bench(r: R): Def {
  const w = u(r, 1.6, 2.2), p: ModelPart[] = [];
  for (const z of [-0.15, 0, 0.15]) p.push(box(w, 0.05, 0.12, 0, 0.45, z, 'main'));
  for (const y of [0.65, 0.82]) p.push(box(w, 0.1, 0.04, 0, y, -0.26, 'main', { pitch: -10 }));
  for (const s of [-1, 1]) p.push(box(0.08, 0.45, 0.45, s * (w / 2 - 0.15), 0, 0, 'second'), box(0.06, 0.55, 0.06, s * (w / 2 - 0.15), 0.45, -0.25, 'second'),
    box(0.07, 0.05, 0.45, s * (w / 2 - 0.12), 0.68, 0, 'second'));
  return def('#8a5a30', '#2a2a2e', p);
}

function well(r: R): Def {
  const p: ModelPart[] = [], rad = u(r, 0.8, 1.05), roof = r() < 0.7;
  p.push(...ring(12, rad, 0.5, 0.75, 0.3, 0, 0, 0, 'main', { texture: 'stone', tile: 1 }), cyl(rad - 0.1, 0.6, 0, 0, 0, '#2a4a6a'));
  for (const s of [-1, 1]) p.push(box(0.14, 2.1, 0.14, s * (rad + 0.05), 0, 0, WOOD));
  p.push(xrod(0.06, rad * 2 + 0.3, 0, 1.65, 0, LWOOD), box(0.05, 0.25, 0.05, rad + 0.25, 1.5, 0, DARK), box(0.02, 0.6, 0.02, 0, 1.05, 0, '#c0b090'), cyl(0.13, 0.2, 0, 0.85, 0, WOOD));
  if (roof) { const half = rad + 0.4; for (const s of [-1, 1]) p.push(at(SHAPE.box, half * 1.05, 0.08, 1.2, s * half / 2.2, 2.3, 0, 'second', { roll: -s * 32 })); }
  return def('#8a877e', '#8b3a2a', p);
}

function statue(r: R): Def {
  const p: ModelPart[] = [], fig = humanoid(r, { body: 'main', legs: 'main', skin: '#b8b4a8', head: 'hair' });
  p.push(box(1.4, 0.3, 1.4, 0, 0, 0, 'second'), box(1.1, 0.9, 1.1, 0, 0.3, 0, 'second'), box(1.25, 0.15, 1.25, 0, 1.2, 0, 'second'));
  for (const q of fig) p.push({ ...q, y: q.y + 1.35, color: 'main' });
  if (r() < 0.6) p.push(limb(SHAPE.box, 0.075, 0.65, 0.33, 2.8, 0, 0, 160, 'main'), box(0.05, 0.6, 0.05, 0.33, 3.4, 0.2, 'main'));
  p.push(box(0.5, 0.12, 0.03, 0, 0.6, 0.56, GOLD));
  return def('#b0aca0', '#8a877e', p);
}

function bridge(r: R): Def {
  const L = u(r, 7, 10), w = u(r, 2.2, 3), stone = r() < 0.45, p: ModelPart[] = [];
  if (stone) {
    p.push(box(w, 0.5, L, 0, 1.4, 0, 'second', { texture: 'stone', tile: 2 }));
    for (const s of [-1, 1]) p.push(box(w, 1.9, 1, 0, 0, s * (L / 2 - 0.5), 'second', { texture: 'stone', tile: 2 }), box(0.3, 0.6, L, s * (w / 2 - 0.15), 1.9, 0, 'second'));
    p.push(box(w, 1.4, 0.8, 0, 0, 0, 'second', { texture: 'stone', tile: 2 }));
  } else {
    p.push(box(w, 0.15, L, 0, 1.2, 0, 'main', { texture: 'wood', tile: 1 }));
    for (const z of spread(4, L - 0.5)) for (const s of [-1, 1]) p.push(box(0.2, 2.3, 0.2, s * (w / 2 - 0.1), 0, z, 'main'));
    for (const s of [-1, 1]) p.push(box(0.1, 0.1, L, s * (w / 2 - 0.1), 2.1, 0, 'main'), box(0.06, 0.06, L, s * (w / 2 - 0.1), 1.7, 0, 'main'));
  }
  return def('#7a5838', '#8a877e', p);
}

function ruins(r: R): Def {
  const p: ModelPart[] = [], n = int(r, 3, 6);
  p.push(box(5, 0.25, 4, 0, 0, 0, 'second', { texture: 'stone', tile: 2 }), box(2, 0.25, 1.5, 1.2, 0, 2.5, 'second', { yaw: 12 }));
  for (let i = 0; i < n; i++) {
    const x = -2 + i * 4 / Math.max(1, n - 1), h = u(r, 0.6, 3.5);
    p.push(cyl(0.3, h, x, 0.25, -1.3, 'main'), box(0.75, 0.2, 0.75, x, 0.25, -1.3, 'main'));
    if (h > 3) p.push(box(0.75, 0.25, 0.75, x, 0.25 + h, -1.3, 'main'));
  }
  p.push(xrod(0.3, 2.6, u(r, -0.5, 0.5), 0.55, 0.6, 'main', { yaw: u(r, -30, 30) }));
  for (let i = 0; i < 6; i++) p.push(box(u(r, 0.25, 0.5), u(r, 0.15, 0.3), u(r, 0.25, 0.5), u(r, -2.3, 2.3), 0.25, u(r, -0.5, 1.8), 'main', { yaw: u(r, 0, 90) }));
  if (r() < 0.5) p.push(box(3, 0.35, 0.8, -1, 3.75, -1.3, 'main'));
  return def('#c8c0aa', '#9a948a', p);
}

function stall(r: R): Def {
  const w = u(r, 2.2, 3), stripes = 6, c1 = pick(r, [RED, '#2a7ad0', '#30a050', '#d0a020']), p: ModelPart[] = [];
  p.push(box(w, 0.9, 0.9, 0, 0, 0.2, 'second', { texture: 'wood', tile: 1 }), box(w + 0.1, 0.06, 1, 0, 0.9, 0.2, LWOOD));
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) p.push(box(0.08, z < 0 ? 2.4 : 2.1, 0.08, x * (w / 2 - 0.05), 0, z * 0.6 + 0.1, 'second'));
  spread(stripes, w - w / stripes).forEach((x, i) => p.push(box(w / stripes + 0.01, 0.05, 1.6, x, 2.25, 0.25, i % 2 ? '#f0f0f0' : 'main', { pitch: 12 })));
  for (let i = 0; i < int(r, 5, 9); i++) p.push(sph(0.18, 0.18, 0.18, u(r, -w / 2 + 0.3, w / 2 - 0.3), 1.05, u(r, 0, 0.5), pick(r, ['#e04030', '#f0c030', '#70c040', '#e07a20'])));
  p.push(box(0.4, 0.3, 0.3, -w / 2 - 0.3, 0, 0.6, WOOD), box(0.4, 0.3, 0.3, -w / 2 - 0.3, 0.3, 0.6, WOOD));
  return def(c1, '#8a6a44', p);
}

function campfire(r: R): Def {
  const p: ModelPart[] = [], logs = int(r, 3, 5);
  p.push(...ring(9, 0.6, 0.25, 0.18, 0.2, 0, 0, 0, 'second'));
  for (let i = 0; i < logs; i++) p.push(limb(SHAPE.cylinder, 0.06, 0.8, Math.sin(i * 6.283 / logs) * 0.45, 0, Math.cos(i * 6.283 / logs) * 0.45, i * 360 / logs + 180, 60, WOOD));
  p.push(cone(0.28, u(r, 0.7, 1), 0, 0.05, 0, GLOWO, { glow: true }), cone(0.17, u(r, 0.8, 1.2), 0.05, 0.1, 0.03, '#ffe060', { glow: true }), cone(0.12, 0.5, -0.12, 0.05, -0.08, 'main', { glow: true }));
  if (r() < 0.6) p.push(xrod(0.17, 1.4, 0, 0.17, -1.3, WOOD));
  if (r() < 0.5) { for (const s of [-1, 1]) p.push(box(0.04, 1, 0.04, s * 0.75, 0, 0, DARK)); p.push(xrod(0.02, 1.6, 0, 0.98, 0, DARK), cyl(0.15, 0.22, 0, 0.62, 0, DARK)); }
  return def('#ff6020', STONE, p);
}

function chest(r: R): Def {
  const w = u(r, 0.9, 1.2), d = w * 0.6, h = 0.5, open = r() < 0.35, p: ModelPart[] = [];
  p.push(box(w, h, d, 0, 0, 0, 'main', { texture: 'wood', tile: 0 }));
  if (open) p.push(at(SHAPE.box, w, d, 0.08, 0, h + d / 2 - 0.05, -d / 2 - 0.1, 'main', { pitch: -15 }), ...spread(4, w - 0.3).map(x => sph(0.2, 0.12, 0.2, x, h - 0.02, 0, GOLD, { glow: true })));
  else p.push(xrod(d / 2, w, 0, h, 0, 'main'), box(0.12, 0.16, 0.04, 0, h - 0.12, d / 2 + 0.01, 'second'));
  for (const x of [-w / 2 + 0.12, w / 2 - 0.12]) p.push(box(0.06, h + 0.01, d + 0.02, x, 0, 0, 'second'));
  return def('#8a5a2a', GOLD, p);
}

function portal(r: R): Def {
  const rad = u(r, 1.4, 1.9), n = 14, color = pick(r, ['#a050ff', '#40c0ff', '#50ff90', '#ff5050']), p: ModelPart[] = [];
  p.push(box(rad * 2 + 1.6, 0.25, 1.6, 0, 0, 0, 'second', { texture: 'stone', tile: 1 }), box(rad * 2 + 0.8, 0.25, 1.2, 0, 0.25, 0, 'second'));
  const cy = rad + 0.6;
  for (let i = 0; i < n; i++) { const a = i * 360 / n; p.push(at(SHAPE.box, 0.55, 0.5, 0.6, -Math.sin(a * Math.PI / 180) * rad, cy + Math.cos(a * Math.PI / 180) * rad, 0, 'second', { roll: a })); }
  p.push(at(SHAPE.cylinder, rad * 1.85, 0.06, rad * 1.85, 0, cy, 0, 'main', { pitch: 90, glow: true }));
  for (let i = 0; i < 4; i++) { const a = i * 90 + 45; p.push(sph(0.18, 0.18, 0.18, -Math.sin(a * Math.PI / 180) * (rad + 0.45), cy + Math.cos(a * Math.PI / 180) * (rad + 0.45), 0.2, 'main', { glow: true })); }
  return def(color, '#5a5660', p);
}

function spaceship(r: R): Def {
  const L = u(r, 5, 7), span = u(r, 2.5, 3.5), y = 1.1, engines = int(r, 1, 3), p: ModelPart[] = [];
  p.push(at(SHAPE.bevel, 1.4, 0.8, L, 0, y + 0.4, 0, 'main'), limb(SHAPE.pyramid, 0.7, 1.4, 0, y + 0.4, L / 2, 0, 90, 'main'), sph(0.8, 0.5, 1.6, 0, y + 0.85, L * 0.15, GLASS));
  for (const s of [-1, 1]) {
    p.push(wedge(span, 0.15, L * 0.45, s * (span / 2 + 0.5), y + 0.2, -L * 0.15, 'second'), box(0.15, 0.7, 0.9, s * (span + 0.45), y + 0.2, -L * 0.3, 'second'));
    p.push(limb(SHAPE.box, 0.05, y + 0.1, s * 0.6, y + 0.2, L * 0.2, s * 90 + 180, 160, DARK), limb(SHAPE.box, 0.05, y + 0.1, s * 0.6, y + 0.2, -L * 0.3, s * 90 + 180, 160, DARK));
  }
  spread(engines, 0.9).forEach(x => p.push(zrod(0.3, 0.9, x, y + 0.4, -L / 2, DARK), at(SHAPE.cylinder, 0.5, 0.06, 0.5, x, y + 0.4, -L / 2 - 0.46, GLOWB, { pitch: 90, glow: true })));
  p.push(box(0.1, 1, 1.2, 0, y + 0.8, -L / 2 + 0.6, 'second'));
  return def('#c8ccd4', '#c84a2a', p);
}

// =================================================================================================================== RPG ====


function sword(r: R): Def {
  const len = u(r, 0.7, 1), y = 0.06;
  return def('#c8ccd0', GOLD, [
    box(0.07, 0.02, len, 0, y - 0.01, len / 2 + 0.1, 'main'), at(SHAPE.pyramid, 0.07, 0.14, 0.02, 0, y, len + 0.17, 'main', { pitch: -90 }),
    box(0.012, 0.025, len * 0.8, 0, y - 0.01, len / 2 + 0.05, '#9aa0a6'), box(pick(r, [0.22, 0.3, 0.36]), 0.04, 0.05, 0, y - 0.02, 0.08, 'second'),
    zrod(0.022, 0.2, 0, y, -0.05, pick(r, [WOOD, '#5a2020', '#20305a'])), sph(0.06, 0.06, 0.06, 0, y, -0.17, 'second'),
  ]);
}

function axe(r: R): Def {
  const h = u(r, 0.8, 1.1), double = r() < 0.4, p: ModelPart[] = [cyl(0.03, h, 0, 0, 0, WOOD)];
  for (const s of double ? [-1, 1] : [1]) p.push(box(0.04, 0.22, 0.2, 0, h - 0.32, s * 0.12, 'main'), box(0.045, 0.3, 0.05, 0, h - 0.36, s * 0.23, '#d8dce0'));
  p.push(cyl(0.04, 0.05, 0, h, 0, 'second'), cyl(0.035, 0.18, 0, 0.1, 0, 'second'));
  return def('#7a7f86', '#3a3a3e', p);
}

function staff(r: R): Def {
  const h = u(r, 1.6, 1.9), orb = pick(r, ['#60c8ff', '#c060ff', '#ff5040', '#50ff90']), p: ModelPart[] = [];
  p.push(limb(SHAPE.cylinder, 0.03, h * 0.55, 0, 0, 0, 0, 3, 'second'), limb(SHAPE.cylinder, 0.03, h * 0.47, 0, h * 0.55, 0.03, 180, 3, 'second'));
  p.push(sph(0.2, 0.2, 0.2, 0, h + 0.12, 0, 'main', { glow: true }));
  for (let i = 0; i < 3; i++) p.push(limb(SHAPE.cone, 0.025, 0.3, 0, h - 0.04, 0, i * 120, 25, 'second'));
  p.push(cyl(0.04, 0.04, 0, h * 0.6, 0, GOLD), cyl(0.04, 0.04, 0, h * 0.3, 0, GOLD));
  return def(orb, '#5a3a20', p);
}

function potion(r: R): Def {
  const color = pick(r, [RED, '#3070ff', '#40d060', '#c050ff']), round = r() < 0.6, p: ModelPart[] = [];
  if (round) p.push(sph(0.3, 0.28, 0.3, 0, 0.14, 0, 'main', { glow: true })); else p.push(box(0.22, 0.3, 0.22, 0, 0, 0, 'main', { glow: true }));
  p.push(cyl(0.05, 0.14, 0, round ? 0.26 : 0.3, 0, '#c8d8e0'), cyl(0.055, 0.06, 0, round ? 0.4 : 0.44, 0, WOOD), box(0.16, 0.08, 0.01, 0, 0.1, round ? 0.145 : 0.115, '#e8dcb8'));
  return def(color, '#c8d8e0', p);
}

function shield(r: R): Def {
  const round = r() < 0.5, p: ModelPart[] = [];
  if (round) {
    const rad = u(r, 0.4, 0.5);
    p.push(at(SHAPE.cylinder, rad * 2, 0.06, rad * 2, 0, rad, 0, 'main', { pitch: 90 }), at(SHAPE.cylinder, rad * 2 + 0.04, 0.04, rad * 2 + 0.04, 0, rad, -0.02, '#8a8e92', { pitch: 90 }),
      sph(0.18, 0.18, 0.1, 0, rad, 0.04, '#b0b4b8'), box(0.06, rad * 1.8, 0.07, 0, rad * 0.1, 0.01, 'second'), box(rad * 1.8, 0.06, 0.07, 0, rad - 0.03, 0.01, 'second'));
  } else {
    p.push(bev(0.7, 0.55, 0.06, 0, 0.45, 0, 'main'), at(SHAPE.pyramid, 0.7, 0.45, 0.06, 0, 0.225, 0, 'main', { roll: 180 }), box(0.08, 0.9, 0.07, 0, 0.05, 0.01, 'second'),
      box(0.6, 0.08, 0.07, 0, 0.75, 0.01, 'second'), box(0.74, 0.05, 0.08, 0, 0.98, 0, GOLD));
  }
  return def(pick(r, ['#2a4aa8', '#a82a2a', '#2a7a3a']), '#e0c040', p);
}

function wizard(r: R): Def {
  const p = humanoid(r, { body: 'main', legs: 'main', head: 'none' });
  p.push(cone(0.42, 1.1, 0, 0, 0, 'main'), cyl(0.3, 0.03, 0, 1.73, 0, 'main'), cone(0.17, u(r, 0.5, 0.75), 0, 1.75, 0, 'main', { roll: u(r, -12, 12) }),
    box(0.2, 0.3, 0.06, 0, 1.33, 0.12, '#e8e8e8'), box(0.2, 0.04, 0.02, 0, 1.6, 0.13, '#202030'));
  if (r() < 0.6) p.push(cyl(0.025, 1.95, -0.42, 0, 0.1, WOOD), sph(0.16, 0.16, 0.16, -0.42, 2.0, 0.1, '#60c8ff', { glow: true }));
  else p.push(box(0.25, 0.32, 0.08, 0.38, 0.95, 0.15, '#6a2020'));
  for (const y of [0.4, 0.85]) p.push(cyl(0.28 - y * 0.12, 0.04, 0, y, 0, 'second'));
  return def(pick(r, ['#3a3aa0', '#6a2a8a', '#7a7a80', '#2a6a5a']), GOLD, p);
}

function skeleton(r: R): Def {
  const bone = 'main', reach = r() < 0.5, p: ModelPart[] = [];
  for (const s of [-1, 1]) p.push(box(0.07, 0.85, 0.07, s * 0.11, 0.05, 0, bone), box(0.12, 0.05, 0.2, s * 0.11, 0, 0.04, bone), sph(0.09, 0.09, 0.09, s * 0.11, 0.48, 0.02, bone));
  p.push(box(0.32, 0.1, 0.14, 0, 0.88, 0, bone), box(0.06, 0.5, 0.06, 0, 0.95, -0.04, bone));
  for (let i = 0; i < 4; i++) p.push(box(0.36 - i * 0.03, 0.035, 0.22, 0, 1.12 + i * 0.08, 0, bone));
  p.push(box(0.52, 0.05, 0.08, 0, 1.45, 0, bone), sph(0.25, 0.27, 0.27, 0, 1.64, 0, bone), box(0.16, 0.06, 0.12, 0, 1.48, 0.06, bone));
  for (const s of [-1, 1]) p.push(box(0.05, 0.05, 0.02, s * 0.06, 1.65, 0.135, '#ff3020', { glow: true }));
  for (const s of [-1, 1]) p.push(reach ? limb(SHAPE.box, 0.035, 0.6, s * 0.27, 1.44, 0, 0, 85, bone) : box(0.06, 0.6, 0.06, s * 0.28, 0.86, 0, bone));
  if (r() < 0.5) p.push(box(0.04, 0.03, 0.75, 0.28, reach ? 1.36 : 0.86, reach ? 0.85 : 0.35, '#8a8e92'));
  return def('#e8e0c8', '#8a8478', p);
}

function goblin(r: R): Def {
  const skin = pick(r, ['#6a9a3a', '#7aaa4a', '#5a8a4a']);
  const p = scaled(humanoid(r, { body: 'main', legs: 'second', skin, head: 'none', bulk: 1.15 }), u(r, 0.6, 0.72));
  const k = p[6].h / 0.26, hy = p[6].y, hz = p[6].z;
  p[6] = { ...p[6], w: p[6].w * 1.35, h: p[6].h * 1.1 };
  for (const s of [-1, 1]) p.push(at(SHAPE.pyramid, 0.08 * k, 0.32 * k, 0.04 * k, s * 0.24 * k, hy + 0.03 * k, hz, skin, { roll: -s * 70 }), box(0.05 * k, 0.04 * k, 0.02 * k, s * 0.07 * k, hy, hz + 0.13 * k, '#ffe040', { glow: true }));
  p.push(at(SHAPE.cone, 0.06 * k, 0.12 * k, 0.06 * k, 0, hy - 0.04 * k, hz + 0.16 * k, skin, { pitch: -90 }));
  p.push(limb(SHAPE.cone, 0.09 * k, 0.75 * k, 0.33 * k, 0.6 * k, 0.1 * k, 0, 20, WOOD));
  return def('#6a5030', '#4a3a28', p);
}

function dragon(r: R): Def {
  const s = u(r, 0.85, 1.2), p: ModelPart[] = [], D = Math.PI / 180;
  p.push(zcap(0.75 * s, 3 * s, 0, 1.5 * s, 0, 'main'), sph(1.1 * s, 0.9 * s, 2.2 * s, 0, 1.2 * s, 0.1 * s, 'second'));
  p.push(limb(SHAPE.capsule, 0.32 * s, 1.7 * s, 0, 1.75 * s, 1.1 * s, 0, 38, 'main'));
  const hx = 1.1 * s + Math.sin(38 * D) * 1.7 * s, hy = 1.75 * s + Math.cos(38 * D) * 1.7 * s;
  p.push(bev(0.55 * s, 0.45 * s, 0.95 * s, 0, hy - 0.1 * s, hx + 0.3 * s, 'main'), box(0.45 * s, 0.12 * s, 0.75 * s, 0, hy - 0.22 * s, hx + 0.4 * s, 'second', { pitch: 12 }));
  for (const x of [-1, 1]) p.push(limb(SHAPE.cone, 0.07 * s, 0.6 * s, x * 0.18 * s, hy + 0.25 * s, hx + 0.05 * s, 180, 50, '#e8dcc0'), box(0.08 * s, 0.06 * s, 0.05 * s, x * 0.2 * s, hy + 0.12 * s, hx + 0.58 * s, '#ffd030', { glow: true }));
  let tx = 0, ty = 1.4 * s, tz = -1.4 * s;
  for (let i = 0; i < 4; i++) {
    const len = 0.9 * s, tilt = 105 + i * 5, toward = 180 + (i - 1.5) * 8;
    p.push(limb(i === 3 ? SHAPE.cone : SHAPE.capsule, (0.4 - i * 0.08) * s, len * 1.1, tx, ty, tz, toward, tilt, 'main'));
    tx += Math.sin(tilt * D) * Math.sin(toward * D) * len; ty += Math.cos(tilt * D) * len; tz += Math.sin(tilt * D) * Math.cos(toward * D) * len;
  }
  for (const x of [-1, 1]) for (const z of [-1, 1]) p.push(limb(SHAPE.capsule, 0.2 * s, 1.15 * s, x * 0.55 * s, 1.2 * s, z * 0.8 * s, x * 90, 172, 'main'), box(0.3 * s, 0.12 * s, 0.4 * s, x * 0.62 * s, 0, z * 0.8 * s + 0.1 * s, 'second'));
  for (const x of [-1, 1]) {
    const spread = u(r, 20, 45);
    p.push(limb(SHAPE.capsule, 0.08 * s, 2.2 * s, x * 0.5 * s, 2.0 * s, 0.4 * s, x * 80, 90 - spread, 'main'),
      blade(1.5 * s, 0.05, 2.3 * s, x * 0.5 * s, 1.9 * s, -0.15 * s, x * 95, spread, 'second'));
  }
  for (let i = 0; i < 4; i++) p.push(pyr(0.08 * s, 0.25 * s, 0.25 * s, 0, 2.2 * s, (0.9 - i * 0.55) * s, '#e8dcc0'));
  return def(pick(r, ['#8a2a20', '#2a6a3a', '#3a3a6a', '#2a2a2a']), '#c8a060', p);
}

function tavern(r: R): Def {
  const w = u(r, 5, 6.5), d = u(r, 4, 5), p: ModelPart[] = [];
  p.push(box(w, 2.2, d, 0, 0, 0, 'second', { texture: 'stone', tile: 2 }), box(w + 0.4, 2, d + 0.4, 0, 2.2, 0, 'main', { texture: 'wood', tile: 2 }));
  p.push(...gable(w + 0.4, d + 0.4, 4.2, 1.8, '#5a3a2a', 'main'));
  p.push(box(0.6, 2.4, 0.6, w / 2 - 0.6, 4.2, -0.8, 'second'), box(1.1, 1.9, 0.1, -w * 0.15, 0, d / 2 + 0.03, WOOD));
  for (const x of [w * 0.15 + 0.2, w * 0.35]) p.push(box(0.7, 0.6, 0.06, x, 1, d / 2 + 0.03, '#ffc060', { glow: true }));
  for (const x of [-w * 0.3, 0, w * 0.3]) p.push(box(0.6, 0.6, 0.06, x, 2.8, d / 2 + 0.23, '#ffc060', { glow: true }));
  p.push(box(0.08, 0.08, 1.1, -w * 0.15 - 1, 2.3, d / 2 + 0.75, DARK), box(0.8, 0.55, 0.06, -w * 0.15 - 1, 1.6, d / 2 + 1, LWOOD), box(0.3, 0.3, 0.07, -w * 0.15 - 1, 1.73, d / 2 + 1, GOLD));
  for (let i = 0; i < int(r, 1, 3); i++) p.push(cyl(0.3, 0.8, -w / 2 - 0.5, 0, d / 2 - 0.4 - i * 0.7, WOOD), cyl(0.31, 0.05, -w / 2 - 0.5, 0.55, d / 2 - 0.4 - i * 0.7, DARK));
  return def('#a07848', '#8a877e', p);
}

function signpost(r: R): Def {
  const n = int(r, 2, 4), p: ModelPart[] = [cyl(0.07, 2.4, 0, 0, 0, 'second'), cone(0.09, 0.15, 0, 2.4, 0, 'second')];
  for (let i = 0; i < n; i++) {
    const yaw = u(r, -70, 250), dir = r() < 0.5 ? 1 : -1, y = 2.1 - i * 0.38;
    const sa = Math.sin(yaw * Math.PI / 180), ca = Math.cos(yaw * Math.PI / 180);
    p.push(box(0.9, 0.24, 0.04, ca * 0.5 * dir, y, -sa * 0.5 * dir, 'main', { yaw }), at(SHAPE.pyramid, 0.24, 0.2, 0.04, ca * 1.05 * dir, y + 0.12, -sa * 1.05 * dir, 'main', { yaw, roll: dir * -90 }));
  }
  return def(LWOOD, WOOD, p);
}

function tombstone(r: R): Def {
  const kind = pick(r, ['round', 'cross', 'slab']), w = u(r, 0.55, 0.8), h = u(r, 0.7, 1.1), p: ModelPart[] = [];
  p.push(box(w + 0.25, 0.15, 0.45, 0, 0, 0, 'second'));
  if (kind === 'round') p.push(box(w, h - w / 2, 0.16, 0, 0.15, 0, 'main'), at(SHAPE.cylinder, w, 0.16, w, 0, 0.15 + h - w / 2, 0, 'main', { pitch: 90 }));
  else if (kind === 'cross') p.push(box(0.16, h + 0.3, 0.14, 0, 0.15, 0, 'main'), box(w, 0.16, 0.14, 0, 0.15 + h * 0.7, 0, 'main'));
  else p.push(bev(w, h, 0.18, 0, 0.15, 0, 'main', { roll: u(r, -8, 8) }));
  if (kind !== 'cross') p.push(box(w * 0.6, 0.05, 0.02, 0, 0.15 + h * 0.55, 0.09, '#4a4840'), box(w * 0.4, 0.05, 0.02, 0, 0.15 + h * 0.42, 0.09, '#4a4840'));
  p.push(sph(w + 0.3, 0.3, 1.6, 0, -0.1, 1, '#5a4a30'));
  if (r() < 0.5) p.push(sph(0.12, 0.12, 0.12, 0.15, 0.12, 0.35, RED), sph(0.1, 0.1, 0.1, 0.25, 0.12, 0.4, '#f0f0f0'));
  return def('#8a877e', '#6a675e', p);
}

// ================================================================================================================ Sci-fi ====

function blaster(r: R): Def {
  const len = u(r, 0.35, 0.5), glow = pick(r, [GLOWB, GLOWG, '#ff4060']);
  return def('#d8dce0', '#3a3e46', [
    zcap(0.06, len, 0, 0.18, 0, 'main'), box(0.08, 0.06, len * 0.6, 0, 0.17, -0.02, 'second'), box(0.05, 0.15, 0.07, 0, 0.02, -len * 0.25, 'second', { pitch: -14 }),
    zrod(0.04, 0.12, 0, 0.18, len / 2 + 0.04, 'second'), zrod(0.045, 0.02, 0, 0.18, len / 2 - 0.02, glow, { glow: true }), zrod(0.03, 0.01, 0, 0.18, len / 2 + 0.105, glow, { glow: true }),
    box(0.03, 0.03, len * 0.4, 0.05, 0.19, -0.02, glow, { glow: true }), box(0.03, 0.05, 0.05, 0, 0.25, -0.05, 'second'),
  ]);
}

function energycell(r: R): Def {
  const glow = pick(r, [GLOWB, GLOWG, '#ffd040']), h = u(r, 0.4, 0.55);
  return def('#8a9098', '#3a3e46', [
    cyl(0.14, 0.08, 0, 0, 0, 'second'), cyl(0.11, h, 0, 0.08, 0, glow, { glow: true }), cyl(0.14, 0.08, 0, h + 0.08, 0, 'second'), cyl(0.06, 0.06, 0, h + 0.16, 0, 'main'),
    ...[0, 90, 180, 270].map(a => box(0.04, h, 0.04, Math.sin(a * Math.PI / 180) * 0.12, 0.08, Math.cos(a * Math.PI / 180) * 0.12, 'main')),
  ]);
}

function alien(r: R): Def {
  const skin = pick(r, ['#9aa0a8', '#7ab070', '#a0b8c8']);
  const p = humanoid(r, { body: skin, legs: skin, skin, head: 'none', bulk: 0.75 });
  p[6] = { ...p[6], w: 0.1, h: 0.12 };
  p.push(sph(0.42, 0.5, 0.42, 0, 1.75, 0, skin));
  for (const s of [-1, 1]) p.push(sph(0.13, 0.08, 0.06, s * 0.1, 1.72, 0.19, '#101010', { roll: s * -25 }));
  if (r() < 0.5) p.push(box(0.12, 0.05, 0.3, 0.33, 0.92, 0.2, '#3a3e46'), box(0.04, 0.04, 0.04, 0.33, 0.95, 0.36, GLOWG, { glow: true }));
  return def(skin, skin, p);
}

function ufo(r: R): Def {
  const rad = u(r, 2, 2.8), y = u(r, 1.2, 2), p: ModelPart[] = [];
  p.push(sph(rad * 2, 0.6, rad * 2, 0, y, 0, 'main'), sph(rad * 1.2, 0.4, rad * 1.2, 0, y - 0.25, 0, 'second'), dome(rad * 0.45, 0.7, 0, y + 0.2, 0, GLASS));
  const n = int(r, 8, 12);
  for (let i = 0; i < n; i++) { const a = i * 2 * Math.PI / n; p.push(sph(0.18, 0.12, 0.18, Math.sin(a) * rad * 0.88, y, Math.cos(a) * rad * 0.88, i % 2 ? GLOWG : '#ffe040', { glow: true })); }
  for (let i = 0; i < 3; i++) { const a = i * 120 + 60; p.push(limb(SHAPE.box, 0.05, y - 0.2, 0, y - 0.3, 0, a, 155, 'second')); }
  if (r() < 0.4) p.push(cone(rad * 0.4, y - 0.4, 0, 0, 0, '#a0ffa0', { glow: true }));
  return def('#a8b0b8', '#5a6068', p);
}

function hovertank(r: R): Def {
  const y = 0.5, twin = r() < 0.5, p: ModelPart[] = [];
  p.push(bev(2.6, 0.7, 4.2, 0, y, 0, 'main'), wedge(2.6, 0.4, 1, 0, y + 0.7, 1.6, 'main'));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.push(cyl(0.45, 0.25, sx * 0.9, y - 0.2, sz * 1.4, 'second'), cyl(0.38, 0.05, sx * 0.9, y - 0.22, sz * 1.4, GLOWB, { glow: true }));
  p.push(bev(1.6, 0.55, 1.8, 0, y + 0.7, -0.3, 'second'));
  for (const x of twin ? [-0.2, 0.2] : [0]) p.push(zrod(0.08, 2.2, x, y + 0.95, 1.6, DARK), zrod(0.1, 0.1, x, y + 0.95, 2.65, GLOWB, { glow: true }));
  p.push(box(0.5, 0.1, 0.05, 0, y + 1.1, 0.6, GLOWB, { glow: true }), box(0.08, 0.6, 0.08, -0.6, y + 1.25, -0.9, DARK));
  return def('#5a6a78', '#3a4450', p);
}

function rover(r: R): Def {
  const p: ModelPart[] = [];
  for (const s of [-1, 1]) {
    for (const z of [-1.1, 0, 1.1]) p.push(wheel(0.33, 0.28, s * 1.15, 0.33, z, '#4a4a4a'));
    p.push(limb(SHAPE.box, 0.05, 1.25, s * 1.1, 0.33, -1.1, 30, 70, 'second'), limb(SHAPE.box, 0.05, 1.25, s * 1.1, 0.33, 1.1, 210, 70, 'second'));
  }
  p.push(box(1.7, 0.55, 2.2, 0, 0.75, 0, 'main'), box(1.9, 0.04, 2.4, 0, 1.32, -0.1, '#2a3a6a'), ...spread(4, 2).map(z => box(1.9, 0.01, 0.03, 0, 1.36, z - 0.1, '#8a9ab0')));
  p.push(cyl(0.05, 0.9, 0.55, 1.36, 0.85, 'second'), box(0.35, 0.18, 0.18, 0.55, 2.26, 0.85, 'second'), box(0.06, 0.06, 0.02, 0.48, 2.32, 0.95, '#101010'), box(0.06, 0.06, 0.02, 0.62, 2.32, 0.95, '#101010'));
  p.push(at(SHAPE.dome, 0.6, 0.15, 0.6, -0.5, 1.6, -0.6, '#e0e0e0', { pitch: -30 }), cyl(0.02, 0.25, -0.5, 1.36, -0.6, 'second'));
  if (r() < 0.6) p.push(limb(SHAPE.box, 0.04, 0.8, 0.6, 0.9, 1.1, 0, 120, 'second'), box(0.15, 0.15, 0.15, 0.6, 0.45, 1.75, DARK));
  return def('#d8d0c0', '#8a8e92', p);
}

function satellite(r: R): Def {
  const span = u(r, 2.2, 3.2), y = 1.6, p: ModelPart[] = [];
  p.push(box(0.9, 1, 0.9, 0, y - 0.5, 0, 'main'), box(0.92, 0.06, 0.92, 0, y - 0.1, 0, 'second'));
  for (const s of [-1, 1]) {
    p.push(xrod(0.03, 0.5, s * 0.7, y, 0, DARK), box(span, 0.04, 0.9, s * (0.95 + span / 2), y - 0.02, 0, '#2a3a7a'));
    for (const x of spread(4, span - 0.3)) p.push(box(0.02, 0.05, 0.9, s * (0.95 + span / 2) + x, y - 0.02, 0, '#8a9ab0'));
  }
  p.push(at(SHAPE.dome, 0.9, 0.25, 0.9, 0, y + 0.65, 0.2, '#e8e8e8', { pitch: 140 }), limb(SHAPE.cylinder, 0.02, 0.4, 0, y + 0.5, 0, 0, 30, DARK));
  p.push(cyl(0.04, y - 0.5, 0, 0, 0, '#3a3e46'), cyl(0.4, 0.08, 0, 0, 0, '#3a3e46'));
  return def('#d8b040', '#8a7020', p);
}

function reactor(r: R): Def {
  const h = u(r, 2.5, 3.5), glow = pick(r, [GLOWB, GLOWG, '#ff6040']), p: ModelPart[] = [];
  p.push(cyl(1.5, 0.4, 0, 0, 0, 'second'), cyl(1.1, 0.3, 0, 0.4, 0, 'main'), cyl(0.5, h, 0, 0.7, 0, glow, { glow: true }));
  for (let i = 0; i < 3; i++) p.push(cyl(0.65, 0.12, 0, 0.9 + i * (h - 0.4) / 2, 0, 'main'));
  for (const a of [0, 90, 180, 270]) { const sa = Math.sin(a * Math.PI / 180), ca = Math.cos(a * Math.PI / 180); p.push(box(0.15, h, 0.15, sa * 0.7, 0.7, ca * 0.7, 'second'), blade(0.25, 0.25, 1.2, sa * 0.9, 0.55, ca * 0.9, a, 0, 'main')); }
  p.push(cyl(0.9, 0.35, 0, 0.7 + h, 0, 'second'), cyl(0.3, 0.3, 0, 1.05 + h, 0, glow, { glow: true }));
  return def('#8a9098', '#4a5058', p);
}

function cryopod(r: R): Def {
  const tilt = u(r, 8, 20), glow = pick(r, [GLOWB, '#a0f0ff', GLOWG]), p: ModelPart[] = [];
  p.push(box(1.3, 0.3, 1.1, 0, 0, -0.2, 'second'));
  const cy = 1.25, cz = -0.3 + Math.sin(tilt * Math.PI / 180) * 0.2;
  p.push(at(SHAPE.capsule, 0.95, 2.1, 0.85, 0, cy, cz, 'main', { pitch: -tilt }), at(SHAPE.capsule, 0.7, 1.6, 0.2, 0, cy + 0.05, cz + 0.38, glow, { pitch: -tilt, glow: true }));
  p.push(at(SHAPE.box, 1.05, 0.15, 0.95, 0, 0.35, cz - 0.05, 'second'), box(0.3, 0.45, 0.06, 0.62, 0.3, 0.2, 'second'), box(0.2, 0.08, 0.02, 0.62, 0.6, 0.235, GLOWG, { glow: true }));
  if (r() < 0.5) p.push(sph(0.3, 0.32, 0.3, 0, cy + 0.55, cz + 0.18, '#405060'));
  return def('#d8dce0', '#5a6068', p);
}

function teleporter(r: R): Def {
  const rad = u(r, 1.3, 1.8), n = int(r, 3, 6), glow = pick(r, [GLOWB, '#c060ff', GLOWG]), p: ModelPart[] = [];
  p.push(cyl(rad + 0.4, 0.2, 0, 0, 0, 'second'), cyl(rad, 0.2, 0, 0.2, 0, 'main'), cyl(rad * 0.8, 0.05, 0, 0.4, 0, glow, { glow: true }));
  for (let i = 0; i < n; i++) { const a = i * 2 * Math.PI / n; const x = Math.sin(a) * (rad + 0.2), z = Math.cos(a) * (rad + 0.2);
    p.push(box(0.25, 2, 0.25, x, 0.2, z, 'second', { yaw: i * 360 / n }), sph(0.2, 0.2, 0.2, x, 2.35, z, glow, { glow: true })); }
  p.push(box(0.7, 0.5, 0.2, 0, 0.2, rad + 0.6, 'second', { pitch: -20 }), box(0.5, 0.25, 0.02, 0, 0.42, rad + 0.67, glow, { glow: true, pitch: -20 }));
  return def('#8a9098', '#4a5058', p);
}

// ================================================================================================================== City ====

function streetlight(r: R): Def {
  const h = u(r, 4, 5.5), double = r() < 0.35, p: ModelPart[] = [cyl(0.15, 0.4, 0, 0, 0, 'second'), cyl(0.08, h, 0, 0, 0, 'main')];
  for (const s of double ? [-1, 1] : [1]) p.push(blade(0.08, 0.08, 1.1, 0, h - 0.05, 0, s > 0 ? 0 : 180, 8, 'main'), box(0.4, 0.15, 0.6, 0, h + 0.03, s * 1.25, 'main'), box(0.32, 0.03, 0.5, 0, h, s * 1.25, '#fff0b0', { glow: true }));
  return def('#3a3e46', '#2a2e36', p);
}

function trafficlight(r: R): Def {
  const lit = int(r, 0, 2), arm = r() < 0.4, p: ModelPart[] = [cyl(0.07, 3, 0, 0, 0, 'second')];
  const hx = arm ? 1.6 : 0, hy = arm ? 3.6 : 2.4, hz = arm ? 0 : 0.15;
  if (arm) p.push(cyl(0.07, 1, 0, 3, 0, 'second'), xrod(0.05, 1.8, 0.9, 3.9, 0, 'second'));
  p.push(box(0.35, 1, 0.25, hx, hy - (arm ? 0.6 : 0), hz, 'main'));
  ['#ff2020', '#ffc020', '#20e040'].forEach((c, i) => p.push(at(SHAPE.cylinder, 0.22, 0.04, 0.22, hx, hy - (arm ? 0.6 : 0) + 0.82 - i * 0.32, hz + 0.13, i === lit ? c : '#303030', { pitch: 90, glow: i === lit }),
    box(0.26, 0.03, 0.12, hx, hy - (arm ? 0.6 : 0) + 0.93 - i * 0.32, hz + 0.18, 'main')));
  if (!arm) p.push(box(0.3, 0.3, 0.05, 0, 1.2, 0.08, '#f0f0f0'), box(0.2, 0.2, 0.02, 0, 1.25, 0.11, '#2a7ad0'));
  return def('#2a2e36', '#5a5e66', p);
}

function hydrant(r: R): Def {
  return def(pick(r, [RED, '#e0c020', '#d0d0d0']), '#c0c4c8', [
    cyl(0.2, 0.08, 0, 0, 0, 'main'), cyl(0.15, 0.55, 0, 0.08, 0, 'main'), cyl(0.18, 0.06, 0, 0.5, 0, 'main'), dome(0.15, 0.13, 0, 0.56, 0, 'main'), cyl(0.04, 0.06, 0, 0.68, 0, 'second'),
    xrod(0.06, 0.45, 0, 0.38, 0, 'main'), xrod(0.07, 0.03, -0.23, 0.38, 0, 'second'), xrod(0.07, 0.03, 0.23, 0.38, 0, 'second'), zrod(0.08, 0.12, 0, 0.3, 0.16, 'main'), zrod(0.09, 0.03, 0, 0.3, 0.22, 'second'),
  ]);
}

function mailbox(r: R): Def {
  if (r() < 0.5) return def(RED, DARK, [cyl(0.28, 1.1, 0, 0, 0, 'main'), dome(0.3, 0.2, 0, 1.1, 0, 'main'), cyl(0.3, 0.06, 0, 1.05, 0, 'main'), box(0.3, 0.05, 0.05, 0, 0.85, 0.27, 'second'), box(0.2, 0.15, 0.03, 0, 0.55, 0.27, '#f0f0f0'), cyl(0.3, 0.06, 0, 0, 0, 'second')]);
  return def('#2a4aa8', WOOD, [cyl(0.05, 1, 0, 0, 0, 'second'), box(0.3, 0.25, 0.55, 0, 1, 0, 'main'), xrod(0.15, 0.3, 0, 1.25, 0, 'main'), box(0.04, 0.22, 0.04, 0.17, 1.2, -0.12, RED), box(0.04, 0.04, 0.12, 0.17, 1.4, -0.04, RED), box(0.28, 0.3, 0.02, 0, 1, 0.28, 'main')]);
}

function busstop(r: R): Def {
  const w = u(r, 2.6, 3.4), p: ModelPart[] = [];
  for (const s of [-1, 1]) p.push(box(0.08, 2.4, 0.08, s * w / 2, 0, -0.5, 'second'), box(0.08, 2.4, 0.08, s * w / 2, 0, 0.6, 'second'), box(0.04, 1.8, 1, s * w / 2, 0.3, 0.05, GLASS));
  p.push(box(w + 0.3, 0.1, 1.5, 0, 2.4, 0.05, 'main', { pitch: -4 }), box(w, 1.8, 0.04, 0, 0.3, -0.5, GLASS), box(w * 0.7, 0.08, 0.35, 0, 0.45, -0.3, 'second'));
  p.push(box(0.9, 1.4, 0.06, -w / 2 + 0.6, 0.5, -0.46, '#f0e8c0', { glow: true }), cyl(0.04, 2.6, w / 2 + 0.6, 0, 0.6, 'second'), at(SHAPE.cylinder, 0.45, 0.04, 0.45, w / 2 + 0.6, 2.5, 0.6, 'main', { pitch: 90 }));
  return def(pick(r, ['#c83a2a', '#2a7ad0', '#30a050']), '#5a5e66', p);
}

function phonebooth(r: R): Def {
  const color = pick(r, [RED, '#2a4aa8', '#2a6a3a']), p: ModelPart[] = [];
  p.push(box(1, 0.1, 1, 0, 0, 0, 'main'), box(1, 0.3, 1, 0, 2.3, 0, 'main'), dome(0.5, 0.15, 0, 2.6, 0, 'main'), box(0.8, 0.15, 1.02, 0, 2.38, 0, '#f0f0e0', { glow: true }));
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) p.push(box(0.1, 2.2, 0.1, x * 0.45, 0.1, z * 0.45, 'main'));
  for (const y of [0.7, 1.2, 1.7]) for (const s of [-1, 1]) p.push(box(0.9, 0.05, 0.05, 0, y, 0.47, 'main'), box(0.05, 0.05, 0.9, s * 0.47, y, 0, 'main'));
  p.push(box(0.8, 2.2, 0.05, 0, 0.1, -0.47, 'main'), box(0.3, 0.4, 0.15, 0, 1.1, -0.38, DARK));
  return def(color, '#3a3a3e', p);
}

function trashcan(r: R): Def {
  if (r() < 0.5) return def('#5a7a5a', '#3a3e46', [cyl(0.3, 0.85, 0, 0, 0, 'main'), cyl(0.32, 0.05, 0, 0.2, 0, 'second'), cyl(0.32, 0.05, 0, 0.6, 0, 'second'), dome(0.33, 0.15, 0, 0.85, 0, 'second'), box(0.12, 0.05, 0.05, 0, 1, 0, 'second')]);
  return def('#2a6a3a', '#202020', [bev(0.8, 1, 0.7, 0, 0.1, 0, 'main'), wedge(0.84, 0.15, 0.74, 0, 1.1, 0, 'second', { yaw: 180 }), ...[-1, 1].flatMap(sx => [-1, 1].map(sz => wheel(0.06, 0.05, sx * 0.35, 0.06, sz * 0.28, DARK))), box(0.3, 0.06, 0.04, 0, 0.8, 0.37, 'second')]);
}

function vending(r: R): Def {
  const glow = pick(r, ['#f0f8ff', '#ffe8c0']), p: ModelPart[] = [];
  p.push(bev(1, 1.95, 0.8, 0, 0, 0, 'main'), box(0.6, 1.2, 0.04, -0.12, 0.55, 0.4, glow, { glow: true }));
  for (let row = 0; row < 4; row++) for (let i = 0; i < 3; i++) p.push(cyl(0.05, 0.16, -0.3 + i * 0.18, 0.62 + row * 0.29, 0.38, pick(r, [RED, '#2a7ad0', '#30c050', '#f0c030'])));
  p.push(box(0.2, 0.5, 0.03, 0.36, 1, 0.41, 'second'), box(0.1, 0.1, 0.02, 0.36, 1.2, 0.43, GLOWG, { glow: true }), box(0.6, 0.2, 0.04, -0.12, 0.2, 0.41, DARK), box(0.9, 0.2, 0.04, 0, 1.72, 0.41, 'second', { glow: true }));
  return def(pick(r, [RED, '#2a5ad0', '#202020']), '#f0f0f0', p);
}

function bus(r: R): Def {
  const L = u(r, 8, 10), p: ModelPart[] = [];
  p.push(bev(2.4, 2.4, L, 0, 0.45, 0, 'main'), box(2.42, 0.8, L - 2.2, 0, 1.55, -0.6, '#203040'), box(2.2, 1, 0.06, 0, 1.4, L / 2 + 0.01, GLASS), box(2.42, 0.15, L, 0, 1.0, 0, 'second'));
  for (const z of [L / 2 - 1.7, -L / 2 + 1.7]) for (const s of [-1, 1]) p.push(wheel(0.5, 0.35, s * 1.12, 0.5, z, DARK));
  p.push(box(0.04, 1.9, 1, 1.21, 0.5, L / 2 - 0.8, '#203040'));
  for (const s of [-1, 1]) p.push(box(0.35, 0.18, 0.05, s * 0.85, 0.75, L / 2 + 0.02, '#ffe8a0', { glow: true }), box(0.3, 0.2, 0.05, s * 0.9, 0.75, -L / 2 - 0.02, RED, { glow: true }));
  p.push(box(1.4, 0.28, 0.05, 0, 2.45, L / 2 + 0.02, '#ffb020', { glow: true }));
  return def(pick(r, ['#e0b020', '#c83a2a', '#2a7ad0', '#e8e8e8']), '#303030', p);
}

function skyscraper(r: R): Def {
  const tiers = int(r, 1, 3), floors = int(r, 10, 18), fh = 1.1, p: ModelPart[] = [];
  let w = u(r, 5, 7), y = 0;
  for (let t = 0; t < tiers; t++) {
    const n = Math.round(floors / tiers), h = n * fh;
    p.push(box(w, h, w, 0, y, 0, 'main', { texture: 'metal', tile: 3 }));
    for (let f = 0; f < n; f += 2) p.push(box(w + 0.04, 0.45, w + 0.04, 0, y + f * fh + 0.4, 0, r() < 0.5 ? 'second' : '#ffe8a0', { glow: true }));
    y += h; w *= 0.72;
  }
  p.push(box(w, 0.6, w, 0, y, 0, 'main'), cyl(0.08, 4, 0, y + 0.6, 0, DARK), sph(0.25, 0.25, 0.25, 0, y + 4.6, 0, RED, { glow: true }));
  return def(pick(r, ['#5a6a7a', '#8a8070', '#4a5a5a']), '#2a3a4a', p);
}

function gaspump(r: R): Def {
  const p: ModelPart[] = [], canopy = r() < 0.6;
  p.push(box(4, 0.2, 1.4, 0, 0, 0, '#a0a0a0'));
  for (const x of [-1.1, 1.1]) {
    p.push(bev(0.7, 1.6, 0.5, x, 0.2, 0, 'main'), box(0.5, 0.35, 0.03, x, 1.2, 0.26, '#203040'), box(0.4, 0.15, 0.02, x, 1.3, 0.28, GLOWG, { glow: true }), box(0.72, 0.25, 0.52, x, 1.8, 0, 'second'));
    p.push(box(0.1, 0.2, 0.08, x + 0.3, 0.9, 0.3, DARK), limb(SHAPE.cylinder, 0.025, 0.8, x + 0.3, 0.9, 0.3, 90, 170, DARK));
  }
  if (canopy) { for (const x of [-1.9, 1.9]) p.push(box(0.25, 4.2, 0.25, x, 0.2, 0, '#e0e0e0')); p.push(box(6, 0.5, 4, 0, 4.4, 0, 'second'), box(6.02, 0.2, 4.02, 0, 4.4, 0, 'main', { glow: true })); }
  return def(pick(r, [RED, '#2a7ad0', '#30a050']), '#e8e8e8', p);
}

function billboard(r: R): Def {
  const w = u(r, 5, 7), h = u(r, 2.2, 3), b = u(r, 3, 4), p: ModelPart[] = [];
  for (const x of [-w / 3, w / 3]) p.push(box(0.25, b, 0.25, x, 0, -0.2, 'second'), box(0.6, 0.06, 0.6, x, b * 0.5, -0.1, 'second'));
  p.push(box(w + 0.2, h + 0.2, 0.2, 0, b, -0.1, 'second'), box(w, h, 0.05, 0, b + 0.1, 0.02, 'main'));
  p.push(box(w * 0.45, h * 0.6, 0.03, -w * 0.2, b + 0.3, 0.06, pick(r, ['#ffe040', '#40c0ff', '#ff6080'])), sph(h * 0.5, h * 0.5, 0.05, w * 0.25, b + h * 0.35, 0.06, pick(r, [RED, '#30c050', '#f0f0f0'])));
  for (const y of [0.1, 0.3]) p.push(box(w * 0.35, 0.12, 0.03, -w * 0.2, b + h - 0.45 + y, 0.07, '#202020'));
  for (const x of spread(3, w * 0.7)) p.push(blade(0.06, 0.06, 0.6, x, b + h + 0.3, -0.2, 0, -30, DARK), box(0.25, 0.1, 0.15, x, b + h, 0.35, '#fff0b0', { glow: true }));
  return def('#f0f0f0', '#4a4e56', p);
}

// ================================================================================================================ Racing ====

function trafficcone(r: R): Def {
  const h = u(r, 0.6, 0.8);
  return def('#ff6a10', '#f0f0f0', [box(h * 0.6, 0.05, h * 0.6, 0, 0, 0, 'main'), cone(h * 0.22, h, 0, 0.05, 0, 'main'), cyl(h * 0.15, h * 0.12, 0, h * 0.4, 0, 'second'), cyl(h * 0.1, h * 0.1, 0, h * 0.68, 0, 'second')]);
}

function tires(r: R): Def {
  const stacks = int(r, 1, 3), p: ModelPart[] = [];
  spread(stacks, (stacks - 1) * 0.85).forEach(x => {
    const n = int(r, 2, 5);
    for (let i = 0; i < n; i++) { const dx = x + u(r, -0.05, 0.05); p.push(cyl(0.4, 0.26, dx, i * 0.26, 0, 'main'), cyl(0.2, 0.27, dx, i * 0.26, 0, '#0a0a0a'), cyl(0.41, 0.03, dx, i * 0.26 + 0.12, 0, i % 2 ? 'second' : 'main')); }
  });
  return def('#202022', '#e0e0e0', p);
}

function finish(r: R): Def {
  const w = u(r, 8, 11), h = u(r, 4, 5), p: ModelPart[] = [];
  for (const s of [-1, 1]) p.push(bev(0.6, h, 0.6, s * w / 2, 0, 0, 'main'), cyl(0.35, 0.1, s * w / 2, h, 0, 'second'));
  p.push(box(w, 1, 0.3, 0, h - 0.4, 0, 'main'), box(w - 0.6, 0.8, 0.05, 0, h - 0.3, 0.16, '#ffffff', { texture: 'checker', tile: 1 }));
  for (const x of spread(5, w * 0.6)) p.push(sph(0.2, 0.2, 0.2, x, h + 0.75, 0.1, '#ff3020', { glow: true }));
  p.push(box(w, 0.02, 0.8, 0, 0, 0, '#ffffff', { texture: 'checker', tile: 0.8 }));
  return def(pick(r, [RED, '#2a5ad0', '#202020']), '#e0e0e0', p);
}

function kart(r: R): Def {
  const p: ModelPart[] = [];
  p.push(box(1.1, 0.12, 1.8, 0, 0.12, 0, 'second'), wedge(1, 0.25, 0.5, 0, 0.24, 0.75, 'main'), box(1.3, 0.12, 0.15, 0, 0.15, 1.05, 'main'));
  for (const sz of [-1, 1]) for (const sx of [-1, 1]) p.push(wheel(sz > 0 ? 0.18 : 0.22, sz > 0 ? 0.2 : 0.28, sx * 0.62, sz > 0 ? 0.18 : 0.22, sz * 0.65, DARK));
  p.push(box(0.5, 0.35, 0.15, 0, 0.24, -0.35, 'main', { pitch: -15 }), box(0.45, 0.1, 0.45, 0, 0.24, -0.15, 'main'), limb(SHAPE.cylinder, 0.02, 0.35, 0, 0.24, 0.35, 180, 40, DARK), at(SHAPE.cylinder, 0.26, 0.03, 0.26, 0, 0.52, 0.12, DARK, { pitch: 50 }));
  p.push(box(0.4, 0.3, 0.3, 0, 0.24, -0.8, STEEL), zrod(0.04, 0.2, 0.15, 0.4, -1.0, DARK), box(1.2, 0.08, 0.15, 0, 0.55, -0.95, 'main'));
  if (r() < 0.6) p.push(box(0.4, 0.4, 0.25, 0, 0.36, -0.15, 'main'), sph(0.3, 0.3, 0.32, 0, 0.92, -0.12, pick(r, ['#f0f0f0', '#202020', GOLD])), box(0.22, 0.08, 0.02, 0, 0.94, 0.04, '#203040'));
  return def(pick(r, [RED, '#2a5ad0', '#30a050', '#e0b020']), '#3a3a3e', p);
}

function ramp(r: R): Def {
  const w = u(r, 3, 4), h = u(r, 1, 1.8), d = u(r, 3, 5), p: ModelPart[] = [];
  p.push(wedge(w, h, d, 0, 0, 0, 'main', { yaw: 180 }));
  for (let i = 0; i < 4; i++) p.push(at(SHAPE.box, w * 0.98, 0.02, d / 9, 0, h * (i * 2 + 1.5) / 9 + 0.02, -d / 2 + d * (i * 2 + 1.5) / 9, 'second', { pitch: -Math.atan2(h, d) * 180 / Math.PI }));
  for (const s of [-1, 1]) p.push(box(0.1, h, 0.1, s * (w / 2 - 0.1), 0, d / 2 - 0.1, STEEL));
  return def('#d0d0d0', '#e0b020', p);
}

function goal(r: R): Def {
  const w = u(r, 5, 7.3), h = u(r, 2, 2.4), d = 1.6, p: ModelPart[] = [];
  for (const s of [-1, 1]) p.push(cyl(0.06, h, s * w / 2, 0, 0, 'main'), box(0.05, 0.05, d, s * w / 2, 0, -d / 2, 'main'), limb(SHAPE.cylinder, 0.03, Math.hypot(h, d), s * w / 2, h, 0, 180, Math.atan2(d, -h) * 180 / Math.PI, 'main'));
  p.push(xrod(0.06, w + 0.12, 0, h, 0, 'main'), xrod(0.03, w, 0, 0.03, -d, 'main'));
  for (const x of spread(8, w)) p.push(at(SHAPE.box, 0.015, Math.hypot(h, d), 0.015, x, h / 2, -d / 2, 'second', { pitch: Math.atan2(d, h) * 180 / Math.PI }));
  for (let i = 1; i < 5; i++) p.push(box(w, 0.015, 0.015, 0, h * i / 5, -d * (1 - i / 5), 'second'));
  return def('#f0f0f0', '#b0b4b8', p);
}

// ================================================================================================================ Horror ====

function coffin(r: R): Def {
  const L = u(r, 1.9, 2.2), open = r() < 0.4, p: ModelPart[] = [];
  p.push(box(0.55, 0.45, L * 0.45, 0, 0, L * 0.18, 'main'), box(0.7, 0.45, L * 0.3, 0, 0, -L * 0.18, 'main'), box(0.45, 0.45, L * 0.22, 0, 0, -L * 0.4, 'main'));
  if (open) p.push(box(0.72, 0.06, L, 0.45, 0.45, 0, 'main', { roll: -60, yaw: 4 }), box(0.5, 0.05, L * 0.85, 0, 0.4, 0, '#6a1a1a'));
  else p.push(box(0.72, 0.08, L * 0.95, 0, 0.45, 0, 'main'), box(0.08, 0.02, 0.6, 0, 0.53, -0.1, 'second'), box(0.32, 0.02, 0.08, 0, 0.53, -0.25, 'second'));
  for (const z of [-0.5, 0.4]) for (const s of [-1, 1]) p.push(box(0.04, 0.05, 0.18, s * 0.36, 0.22, z, 'second'));
  return def('#3a2418', GOLD, p);
}

function pumpkin(r: R): Def {
  const s = u(r, 0.8, 1.3), n = 6, lit = r() < 0.7, p: ModelPart[] = [];
  for (let i = 0; i < n; i++) { const a = i * 2 * Math.PI / n; p.push(sph(0.42 * s, 0.6 * s, 0.42 * s, Math.sin(a) * 0.17 * s, 0.3 * s, Math.cos(a) * 0.17 * s, 'main')); }
  p.push(cyl(0.05 * s, 0.18 * s, 0, 0.55 * s, 0, 'second', { roll: 12 }));
  if (lit) {
    for (const x of [-1, 1]) p.push(at(SHAPE.pyramid, 0.12 * s, 0.1 * s, 0.03, x * 0.12 * s, 0.4 * s, 0.37 * s, '#ffe040', { glow: true }));
    p.push(box(0.3 * s, 0.07 * s, 0.03, 0, 0.18 * s, 0.37 * s, '#ffe040', { glow: true }), at(SHAPE.pyramid, 0.07 * s, 0.07 * s, 0.03, 0, 0.29 * s, 0.38 * s, '#ffe040', { glow: true }));
  }
  if (r() < 0.5) p.push(blade(0.12 * s, 0.01, 0.2 * s, 0, 0.62 * s, 0, 120, -20, 'second'));
  return def('#e07010', '#4a6a20', p);
}

function scarecrow(r: R): Def {
  const p: ModelPart[] = [], shirt = pick(r, ['#8a3a2a', '#3a5a8a', '#6a6a3a']);
  p.push(cyl(0.06, 2.3, 0, 0, 0, WOOD), box(1.7, 0.1, 0.1, 0, 1.55, 0, WOOD));
  p.push(bev(0.55, 0.65, 0.3, 0, 0.95, 0, shirt), box(1.5, 0.18, 0.2, 0, 1.5, 0, shirt), box(0.5, 0.5, 0.25, 0, 0.5, 0, '#4a4030', { roll: 4 }));
  for (const s of [-1, 1]) p.push(cone(0.06, 0.2, s * 0.8, 1.38, 0, '#d8c060', { roll: 180 }), box(0.1, 0.18, 0.05, s * 0.18, 0.4, 0, '#d8c060'));
  p.push(sph(0.34, 0.36, 0.32, 0, 1.95, 0, '#c8b080'), box(0.06, 0.06, 0.02, -0.07, 1.98, 0.15, DARK), box(0.06, 0.06, 0.02, 0.07, 1.98, 0.15, DARK), box(0.16, 0.03, 0.02, 0, 1.88, 0.15, DARK));
  p.push(cyl(0.36, 0.04, 0, 2.1, 0, '#a08040', { roll: u(r, -8, 8) }), cone(0.18, 0.3, 0, 2.12, 0, '#a08040'));
  if (r() < 0.5) p.push(box(0.2, 0.1, 0.3, 0.6, 1.65, 0, '#101010'), sph(0.1, 0.1, 0.1, 0.6, 1.77, 0.12, '#101010'));
  return def(shirt, '#d8c060', p);
}

function candles(r: R): Def {
  const n = int(r, 3, 7), stand = r() < 0.5, p: ModelPart[] = [];
  if (stand) {
    p.push(cyl(0.25, 0.06, 0, 0, 0, 'second'), cyl(0.04, 0.8, 0, 0.06, 0, 'second'), xrod(0.03, 0.9, 0, 0.86, 0, 'second'));
    for (const x of [-0.42, 0, 0.42]) { const h = u(r, 0.25, 0.35); p.push(cyl(0.06, 0.05, x, 0.88, 0, 'second'), cyl(0.04, h, x, 0.93, 0, 'main'), cone(0.03, 0.09, x, 0.95 + h, 0, GLOWO, { glow: true })); }
  } else for (let i = 0; i < n; i++) {
    const a = u(r, 0, 6.28), d = u(r, 0, 0.35), h = u(r, 0.1, 0.45), x = Math.sin(a) * d, z = Math.cos(a) * d;
    p.push(cyl(0.045, h, x, 0, z, 'main'), cyl(0.06, 0.02, x, 0, z, 'main'), cone(0.03, 0.09, x, h + 0.02, z, GLOWO, { glow: true }));
  }
  return def('#f0e8d0', '#3a3a3e', p);
}

function cage(r: R): Def {
  const rad = u(r, 0.6, 0.9), h = u(r, 1.6, 2.2), hang = r() < 0.5, b = hang ? 1 : 0, n = 12, p: ModelPart[] = [];
  p.push(cyl(rad + 0.05, 0.1, 0, b, 0, 'main'), cyl(rad + 0.05, 0.08, 0, b + h, 0, 'main'), dome(rad + 0.05, 0.4, 0, b + h + 0.08, 0, 'main'));
  for (let i = 0; i < n; i++) { const a = i * 2 * Math.PI / n; p.push(cyl(0.025, h, Math.sin(a) * rad, b + 0.05, Math.cos(a) * rad, 'main')); }
  p.push(cyl(rad + 0.04, 0.05, 0, b + h * 0.5, 0, 'main'));
  if (hang) p.push(cyl(0.02, 1.4, 0, b + h + 0.45, 0, 'second'), box(0.08, 3.1 + h, 0.08, -rad - 0.5, 0, 0, WOOD), box(rad + 0.6, 0.08, 0.08, -rad / 2 - 0.25, b + h + 1.85, 0, WOOD));
  if (r() < 0.6) p.push(sph(0.24, 0.26, 0.26, 0.1, b + 0.22, 0.1, '#e8e0c8'), box(0.05, 0.05, 0.02, 0.05, b + 0.25, 0.23, '#101010'), box(0.05, 0.05, 0.02, 0.15, b + 0.25, 0.23, '#101010'));
  return def('#4a4a4e', '#6a6a6e', p);
}

// ======================================================================================================= World, part two ====

function tractor(r: R): Def {
  const p: ModelPart[] = [], cab = r() < 0.6;
  p.push(box(1, 0.8, 2.2, 0, 0.55, 0.4, 'main'), box(1.1, 0.9, 1, 0, 0.6, -0.8, 'main'), box(0.9, 0.5, 0.08, 0, 0.7, 1.52, '#303030'));
  for (const s of [-1, 1]) p.push(wheel(0.8, 0.5, s * 0.95, 0.8, -0.8, DARK), wheel(0.4, 0.3, s * 0.75, 0.4, 1.2, DARK), at(SHAPE.cylinder, 0.7, 0.52, 0.7, s * 0.95, 0.8, -0.8, 'second', { roll: 90 }));
  p.push(box(0.6, 0.4, 0.5, 0, 1.5, -0.9, DARK), cyl(0.06, 1, 0.3, 1.35, 1.2, DARK));
  if (cab) { for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) p.push(box(0.06, 1.3, 0.06, x * 0.5, 1.5, -0.8 + z * 0.5, DARK)); p.push(box(1.2, 0.08, 1.2, 0, 2.8, -0.8, 'main')); }
  return def(pick(r, [RED, '#30a050', '#2a6ad0']), '#e0c040', p);
}

function fountain(r: R): Def {
  const rad = u(r, 1.8, 2.5), tiers = int(r, 1, 2), p: ModelPart[] = [];
  p.push(...ring(16, rad, rad * 0.42, 0.6, 0.35, 0, 0, 0, 'main', { texture: 'stone', tile: 1 }), cyl(rad, 0.45, 0, 0, 0, '#3a7ab0'));
  let y = 0.45;
  for (let t = 0; t < tiers; t++) { const rr = rad * (0.4 - t * 0.15); p.push(cyl(0.18, 0.8, 0, y, 0, 'main'), cyl(rr, 0.15, 0, y + 0.8, 0, 'main'), cyl(rr * 0.9, 0.05, 0, y + 0.95, 0, '#5aa0d8')); y += 0.95; }
  p.push(cone(0.1, 0.5, 0, y, 0, '#a0d8ff'), sph(0.25, 0.3, 0.25, 0, y + 0.45, 0, '#c0e8ff'));
  return def('#c8c0b0', '#3a7ab0', p);
}

function lighthouse(r: R): Def {
  const H = u(r, 9, 12), bands = int(r, 4, 6), p: ModelPart[] = [];
  p.push(cyl(2.2, 0.6, 0, 0, 0, STONE), box(2, 1.6, 2, 1.8, 0, 0, '#e8e0d0'), pyr(2.2, 0.9, 2.2, 1.8, 1.6, 0, 'second'));
  for (let i = 0; i < bands; i++) { const f = i / bands; p.push(cyl(1.3 - f * 0.45, H / bands + 0.02, 0, 0.6 + f * H, 0, i % 2 ? 'second' : 'main')); }
  const t = 0.6 + H;
  p.push(cyl(1.15, 0.15, 0, t, 0, DARK), ...ring(10, 1.05, 0.05, 0.4, 0.05, 0, t + 0.15, 0, DARK), cyl(0.6, 1, 0, t + 0.15, 0, '#fff0a0', { glow: true }), cone(0.75, 0.8, 0, t + 1.15, 0, 'second'), sph(0.15, 0.15, 0.15, 0, t + 2, 0, DARK));
  p.push(box(0.6, 1.2, 0.1, 0, 0.6, 1.22, WOOD));
  return def('#f0f0f0', RED, p);
}

function hut(r: R): Def {
  const rad = u(r, 1.6, 2.2), stilts = r() < 0.4, b = stilts ? 1 : 0, p: ModelPart[] = [];
  if (stilts) { for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; p.push(cyl(0.1, 1, Math.sin(a) * rad * 0.8, 0, Math.cos(a) * rad * 0.8, WOOD)); } p.push(cyl(rad + 0.3, 0.12, 0, 1, 0, LWOOD), ...spread(4, 0.8).map((y, i) => box(0.8, 0.06, 0.25, 0, 0.12 + i * 0.25, rad + 0.6 + (3 - i) * 0.25, WOOD))); }
  p.push(cyl(rad, 1.8, 0, b, 0, 'main', { texture: 'wood', tile: 1.5 }), cone(rad + 0.6, rad * 1.1, 0, b + 1.6, 0, 'second'), box(0.8, 1.4, 0.2, 0, b, rad - 0.05, '#2a1a10'));
  if (r() < 0.5) p.push(cyl(0.05, 0.5, 0, b + 1.6 + rad * 1.1 - 0.1, 0, WOOD));
  return def('#a08050', '#c8a860', p);
}

function dock(r: R): Def {
  const L = u(r, 7, 10), w = u(r, 2, 2.8), p: ModelPart[] = [];
  p.push(box(w + 6, 0.02, L + 2, 0, 0, L * 0.1, '#2a5a8a'), box(w, 0.15, L, 0, 0.8, 0, 'main', { texture: 'wood', tile: 1 }));
  for (const z of spread(5, L - 0.4)) for (const s of [-1, 1]) p.push(cyl(0.12, 1.3, s * (w / 2 - 0.05), 0, z, 'second'));
  for (const z of spread(3, L * 0.6)) p.push(cyl(0.1, 0.3, w / 2 - 0.2, 0.95, z, DARK), cyl(0.14, 0.05, w / 2 - 0.2, 1.25, z, DARK));
  p.push(cyl(0.3, 0.8, -w / 2 + 0.4, 0.95, -L / 2 + 0.8, WOOD), cyl(0.3, 0.8, -w / 2 + 0.4, 0.95, -L / 2 + 1.5, WOOD), box(0.8, 0.6, 0.8, -w / 2 + 0.5, 0.95, -L / 2 + 2.6, LWOOD, { texture: 'crate', tile: 0 }));
  for (const s of [-1, 1]) p.push(box(0.06, 1.2, 0.06, s * 0.3, -0.2, L / 2 + 0.05, DARK));
  if (r() < 0.6) p.push(bev(1.1, 0.4, 2.6, w / 2 + 1.1, 0.02, L * 0.25, '#8a5a30', { yaw: u(r, -10, 10) }), box(0.9, 0.05, 2.2, w / 2 + 1.1, 0.4, L * 0.25, '#6a4428'));
  return def('#8a6a44', '#5a4028', p);
}

/** The library: name, group and builder. Names are the words a program writes after "model:" or "gen:". */
export const LIBRARY: Readonly<Record<string, LibEntry>> = {
  pistol: { category: 'FPS', label: 'Pistol', build: pistol },
  rifle: { category: 'FPS', label: 'Assault rifle', build: rifle },
  shotgun: { category: 'FPS', label: 'Shotgun', build: shotgun },
  sniper: { category: 'FPS', label: 'Sniper rifle', build: sniper },
  launcher: { category: 'FPS', label: 'Rocket launcher', build: rocketLauncher },
  grenade: { category: 'FPS', label: 'Grenade', build: grenade },
  keycard: { category: 'FPS', label: 'Keycard pickup', build: keycard },
  armor: { category: 'FPS', label: 'Armor vest', build: armor },
  turret: { category: 'FPS', label: 'Sentry turret', build: turret },
  door: { category: 'FPS', label: 'Blast door', build: door },
  locker: { category: 'FPS', label: 'Lockers', build: locker },
  terminal: { category: 'FPS', label: 'Computer terminal', build: terminal },
  pipes: { category: 'FPS', label: 'Industrial pipes', build: pipes },
  crates: { category: 'FPS', label: 'Crate stack', build: crates },
  drone: { category: 'FPS', label: 'Drone', build: drone },
  mech: { category: 'FPS', label: 'Mech walker', build: robot },
  zombie: { category: 'FPS', label: 'Zombie', build: zombie },
  spider: { category: 'FPS', label: 'Giant spider', build: spider },
  hq: { category: 'RTS', label: 'Command HQ', build: hq },
  factory: { category: 'RTS', label: 'Factory', build: factory },
  refinery: { category: 'RTS', label: 'Refinery', build: refinery },
  powerplant: { category: 'RTS', label: 'Power plant', build: powerplant },
  radar: { category: 'RTS', label: 'Radar station', build: radar },
  windmill: { category: 'RTS', label: 'Windmill', build: windmill },
  barn: { category: 'RTS', label: 'Barn and silo', build: barn },
  mine: { category: 'RTS', label: 'Mine entrance', build: mine },
  keep: { category: 'RTS', label: 'Castle keep', build: keep },
  gate: { category: 'RTS', label: 'Castle gate', build: gate },
  harvester: { category: 'RTS', label: 'Harvester', build: harvester },
  apc: { category: 'RTS', label: 'APC', build: apc },
  artillery: { category: 'RTS', label: 'Artillery', build: artillery },
  helicopter: { category: 'RTS', label: 'Helicopter', build: helicopter },
  jet: { category: 'RTS', label: 'Fighter jet', build: jet },
  boat: { category: 'RTS', label: 'Patrol boat', build: boat },
  knight: { category: 'RTS', label: 'Knight', build: knight },
  archer: { category: 'RTS', label: 'Archer', build: archer },
  worker: { category: 'RTS', label: 'Worker', build: worker },
  catapult: { category: 'RTS', label: 'Catapult', build: catapult },
  crystals: { category: 'RTS', label: 'Crystal field', build: crystals },
  lumber: { category: 'RTS', label: 'Log pile', build: lumber },
  bench: { category: 'World', label: 'Park bench', build: bench },
  well: { category: 'World', label: 'Well', build: well },
  statue: { category: 'World', label: 'Statue', build: statue },
  bridge: { category: 'World', label: 'Bridge', build: bridge },
  ruins: { category: 'World', label: 'Ruins', build: ruins },
  stall: { category: 'World', label: 'Market stall', build: stall },
  campfire: { category: 'World', label: 'Campfire', build: campfire },
  chest: { category: 'World', label: 'Treasure chest', build: chest },
  portal: { category: 'World', label: 'Portal', build: portal },
  spaceship: { category: 'World', label: 'Spaceship', build: spaceship },
  sword: { category: 'RPG', label: 'Sword', build: sword },
  axe: { category: 'RPG', label: 'Battle axe', build: axe },
  staff: { category: 'RPG', label: 'Magic staff', build: staff },
  potion: { category: 'RPG', label: 'Potion', build: potion },
  shield: { category: 'RPG', label: 'Shield', build: shield },
  wizard: { category: 'RPG', label: 'Wizard', build: wizard },
  skeleton: { category: 'RPG', label: 'Skeleton', build: skeleton },
  goblin: { category: 'RPG', label: 'Goblin', build: goblin },
  dragon: { category: 'RPG', label: 'Dragon', build: dragon },
  tavern: { category: 'RPG', label: 'Tavern', build: tavern },
  signpost: { category: 'RPG', label: 'Signpost', build: signpost },
  tombstone: { category: 'RPG', label: 'Tombstone', build: tombstone },
  blaster: { category: 'Sci-fi', label: 'Blaster', build: blaster },
  energycell: { category: 'Sci-fi', label: 'Energy cell', build: energycell },
  alien: { category: 'Sci-fi', label: 'Alien', build: alien },
  ufo: { category: 'Sci-fi', label: 'UFO', build: ufo },
  hovertank: { category: 'Sci-fi', label: 'Hover tank', build: hovertank },
  rover: { category: 'Sci-fi', label: 'Planet rover', build: rover },
  satellite: { category: 'Sci-fi', label: 'Satellite', build: satellite },
  reactor: { category: 'Sci-fi', label: 'Reactor core', build: reactor },
  cryopod: { category: 'Sci-fi', label: 'Cryo pod', build: cryopod },
  teleporter: { category: 'Sci-fi', label: 'Teleporter pad', build: teleporter },
  streetlight: { category: 'City', label: 'Street light', build: streetlight },
  trafficlight: { category: 'City', label: 'Traffic light', build: trafficlight },
  hydrant: { category: 'City', label: 'Fire hydrant', build: hydrant },
  mailbox: { category: 'City', label: 'Mailbox', build: mailbox },
  busstop: { category: 'City', label: 'Bus stop', build: busstop },
  phonebooth: { category: 'City', label: 'Phone booth', build: phonebooth },
  trashcan: { category: 'City', label: 'Trash can', build: trashcan },
  vending: { category: 'City', label: 'Vending machine', build: vending },
  bus: { category: 'City', label: 'Bus', build: bus },
  skyscraper: { category: 'City', label: 'Skyscraper', build: skyscraper },
  gaspump: { category: 'City', label: 'Gas station', build: gaspump },
  billboard: { category: 'City', label: 'Billboard', build: billboard },
  trafficcone: { category: 'Racing', label: 'Traffic cone', build: trafficcone },
  tires: { category: 'Racing', label: 'Tire stack', build: tires },
  finish: { category: 'Racing', label: 'Finish arch', build: finish },
  kart: { category: 'Racing', label: 'Go-kart', build: kart },
  ramp: { category: 'Racing', label: 'Jump ramp', build: ramp },
  goal: { category: 'Racing', label: 'Football goal', build: goal },
  coffin: { category: 'Horror', label: 'Coffin', build: coffin },
  pumpkin: { category: 'Horror', label: 'Jack-o-lantern', build: pumpkin },
  scarecrow: { category: 'Horror', label: 'Scarecrow', build: scarecrow },
  candles: { category: 'Horror', label: 'Candles', build: candles },
  cage: { category: 'Horror', label: 'Iron cage', build: cage },
  tractor: { category: 'World', label: 'Tractor', build: tractor },
  fountain: { category: 'World', label: 'Fountain', build: fountain },
  lighthouse: { category: 'World', label: 'Lighthouse', build: lighthouse },
  hut: { category: 'World', label: 'Round hut', build: hut },
  dock: { category: 'World', label: 'Dock', build: dock },
  ...LIBRARY_B,
  ...LIBRARY_C,
};
export const LIBRARY_NAMES = Object.keys(LIBRARY);
