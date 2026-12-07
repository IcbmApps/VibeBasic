// The model library, third part: military, more sci-fi, nature and farm, sports and playground, medieval, and city vehicles. Built
// and shown like those of library3d.ts, which adds them to LIBRARY.

import { SHAPE, at, limb, blade, wheel, box, bev, cyl, cone, pyr, wedge, dome, sph, zrod, xrod, zcap, u, int, pick, def, spread, humanoid, ring, gable,
  DARK, STEEL, WOOD, LWOOD, STONE, GLASS, GOLD, RED, GLOWG, GLOWO, GLOWB, type R, type Def, type ModelPart, type LibEntry } from './libparts3d';

const D2R = Math.PI / 180;

// =============================================================================================================== Military ====

function jeep(r: R): Def {
  const p: ModelPart[] = [], top = r() < 0.4;
  p.push(bev(1.7, 0.6, 3.4, 0, 0.45, 0, 'main'), box(1.5, 0.35, 1.1, 0, 1.05, 0.95, 'main'), box(1.5, 0.45, 0.05, 0, 1.05, 0.4, GLASS, { pitch: -10 }));
  for (const s of [-1, 1]) for (const z of [1.1, -1.1]) p.push(wheel(0.4, 0.3, s * 0.85, 0.4, z, DARK));
  for (const s of [-1, 1]) p.push(box(0.4, 0.45, 0.3, s * 0.4, 1.05, -0.3, 'second'), box(0.25, 0.15, 0.05, s * 0.55, 0.75, 1.71, '#fff0b0', { glow: true }));
  p.push(wheel(0.35, 0.25, 0, 0.9, -1.85, DARK), box(1.5, 0.06, 0.3, 0, 0.5, 1.8, DARK));
  if (top) p.push(box(1.6, 0.06, 2.2, 0, 1.9, -0.4, 'second'), ...[-1, 1].flatMap(s => [box(0.05, 0.85, 0.05, s * 0.78, 1.05, 0.4, DARK), box(0.05, 0.85, 0.05, s * 0.78, 1.05, -1.45, DARK)]));
  else p.push(cyl(0.05, 0.8, 0, 1.05, -0.8, DARK), zrod(0.05, 1, 0, 1.9, -0.5, DARK), box(0.2, 0.2, 0.35, 0, 1.8, -0.8, DARK));
  return def('#5b6b3a', '#4a5530', p);
}

function missiles(r: R): Def {
  const n = int(r, 2, 4), elev = u(r, 25, 55), p: ModelPart[] = [];
  p.push(bev(2.4, 0.8, 4.6, 0, 0.45, 0, 'main'));
  for (const s of [-1, 1]) for (const z of spread(4, 3.4)) p.push(wheel(0.45, 0.3, s * 1.2, 0.45, z, DARK));
  p.push(bev(2.2, 1, 1.2, 0, 1.25, 1.6, 'main'), box(2, 0.35, 0.05, 0, 1.75, 2.21, GLASS), cyl(0.6, 0.3, 0, 1.25, -0.7, 'second'));
  for (const x of spread(n, (n - 1) * 0.5)) {
    p.push(limb(SHAPE.cylinder, 0.2, 3.2, x, 1.75, -1.8, 0, 90 - elev, 'second'));
    const tx = 1.75 + Math.cos((90 - elev) * D2R) * 3.2, tz = -1.8 + Math.sin((90 - elev) * D2R) * 3.2;
    p.push(limb(SHAPE.cone, 0.18, 0.4, x, tx, tz, 0, 90 - elev, RED));
  }
  return def('#5b6b3a', '#6a7048', p);
}

function submarine(r: R): Def {
  const L = u(r, 9, 12), rad = u(r, 0.8, 1.1), surf = r() < 0.6, y = surf ? rad * 0.6 : rad + 0.4, p: ModelPart[] = [];
  p.push(zcap(rad, L, 0, y, 0, 'main'), bev(0.8, 1.4, 2, 0, y + rad * 0.8, L * 0.12, 'main'), cyl(0.05, 1.2, 0.15, y + rad * 0.8 + 1.4, L * 0.12 + 0.3, DARK), cyl(0.08, 0.8, -0.15, y + rad * 0.8 + 1.4, L * 0.12 + 0.3, DARK));
  for (const s of [-1, 1]) p.push(blade(0.9, 0.08, 0.7, s * 0.4, y + rad * 0.8 + 1, L * 0.12, s * 90, 0, 'second'), blade(0.8, 0.08, 0.9, s * rad * 0.6, y, -L / 2 + 0.8, s * 90, 0, 'second'));
  p.push(box(0.08, 1.6, 0.8, 0, y - 0.8, -L / 2 + 0.7, 'second'), zrod(0.3, 0.3, 0, y, -L / 2 - 0.05, DARK));
  if (surf) p.push(box(L * 1.1, 0.02, rad * 4, 0, y - rad * 0.1, 0, '#2a5a8a', { yaw: 90 }));
  return def(pick(r, ['#2a2e36', '#3a4048', '#5a2a2a']), '#1a1e24', p);
}

function warship(r: R): Def {
  const L = u(r, 14, 18), w = u(r, 2.6, 3.4), p: ModelPart[] = [];
  p.push(bev(w, 1.6, L, 0, 0, 0, 'main'), box(w * 0.7071, 1.6, w * 0.7071, 0, 0, L / 2, 'main', { yaw: 45 }), box(w + 0.02, 0.15, L, 0, 1.45, 0, 'second'));
  p.push(bev(w * 0.7, 1.6, L * 0.2, 0, 1.6, -L * 0.05, 'main'), bev(w * 0.5, 1, L * 0.1, 0, 3.2, -L * 0.03, 'main'), box(w * 0.52, 0.2, 0.05, 0, 3.8, L * 0.02 + 0.03, GLASS));
  p.push(cyl(0.06, 3, 0, 4.2, -L * 0.04, DARK), xrod(0.03, 1.4, 0, 6, -L * 0.04, DARK), cyl(0.45, 1.6, 0, 1.6, -L * 0.2, 'second'));
  for (const z of [L * 0.28, -L * 0.35]) p.push(cyl(0.65, 0.5, 0, 1.6, z, 'main'), zrod(0.1, 2.4, -0.15, 1.9, z + 1.4 * Math.sign(z), DARK), zrod(0.1, 2.4, 0.15, 1.9, z + 1.4 * Math.sign(z), DARK));
  if (r() < 0.5) p.push(at(SHAPE.dome, 1.2, 0.4, 1.2, 0, 5, -L * 0.04, '#e0e0e0', { pitch: 120 }));
  return def('#7a8088', '#4a5058', p);
}

function bomber(r: R): Def {
  const span = u(r, 9, 12), engines = pick(r, [2, 4]), y = 1.5, p: ModelPart[] = [];
  p.push(zcap(0.6, 8, 0, y, 0, 'main'), sph(0.9, 0.7, 1.4, 0, y + 0.1, 3.6, GLASS), blade(2.2, 0.15, span / 2, -0.3, y, 0.6, -95, 0, 'main'), blade(2.2, 0.15, span / 2, 0.3, y, 0.6, 95, 0, 'main'));
  p.push(blade(1.2, 0.1, 2.2, -0.2, y + 0.3, -3.5, -90, 0, 'main'), blade(1.2, 0.1, 2.2, 0.2, y + 0.3, -3.5, 90, 0, 'main'), box(0.1, 1.8, 1.4, 0, y + 0.3, -3.6, 'second'));
  for (const x of spread(engines, span * 0.55)) p.push(zrod(0.3, 1.5, x, y - 0.2, 1.2, 'second'), at(SHAPE.cylinder, 1.4, 0.04, 0.12, x, y - 0.2, 2, DARK, { pitch: 90, roll: 30 }));
  for (const s of [-1, 1]) p.push(box(0.08, y - 0.5, 0.08, s * 1.5, 0, 0.8, DARK), wheel(0.25, 0.2, s * 1.5, 0.25, 0.8, DARK));
  p.push(box(0.06, y - 0.5, 0.06, 0, 0, 3, DARK), wheel(0.18, 0.12, 0, 0.18, 3, DARK));
  return def('#6a7258', '#4a5040', p);
}

function hangar(r: R): Def {
  const w = u(r, 10, 14), L = u(r, 10, 14), p: ModelPart[] = [];
  p.push(at(SHAPE.cylinder, w, L, w * 0.8, 0, 0, 0, 'main', { pitch: 90, texture: 'metal', tile: 3 }), box(w + 0.4, 0.3, L + 0.4, 0, -0.3, 0, STONE));
  p.push(box(w * 0.75, w * 0.3, 0.1, 0, 0, L / 2 + 0.01, 'second'), box(0.06, w * 0.3, 0.12, 0, 0, L / 2 + 0.03, DARK));
  for (let i = 0; i < 4; i++) p.push(box(w * 0.75, 0.05, 0.12, 0, w * 0.07 * (i + 1), L / 2 + 0.03, DARK));
  p.push(box(2, 0.4, 0.06, 0, w * 0.33, L / 2 + 0.02, '#e0c040'), box(w + 2, 0.02, 4, 0, 0, L / 2 + 2, '#5a5e66'));
  if (r() < 0.5) p.push(cyl(0.08, 3, w / 2 + 1, 0, L / 2, '#e0e0e0'), cone(0.25, 1, w / 2 + 1, 2.4, L / 2 + 0.3, '#ff6a10', { pitch: 80 }));
  return def('#8a9098', '#5a6068', p);
}

function helipad(r: R): Def {
  const rad = u(r, 4, 5.5), p: ModelPart[] = [];
  p.push(cyl(rad, 0.3, 0, 0, 0, 'main', { texture: 'stone', tile: 3 }), cyl(rad * 0.8, 0.02, 0, 0.3, 0, '#f0f0f0'), cyl(rad * 0.73, 0.02, 0, 0.31, 0, 'main'));
  p.push(box(0.4, 0.02, 2.4, -0.8, 0.32, 0, '#f0f0f0'), box(0.4, 0.02, 2.4, 0.8, 0.32, 0, '#f0f0f0'), box(1.2, 0.02, 0.4, 0, 0.32, 0, '#f0f0f0'));
  const n = int(r, 6, 10);
  for (let i = 0; i < n; i++) { const a = i * 2 * Math.PI / n; p.push(sph(0.2, 0.12, 0.2, Math.sin(a) * (rad - 0.25), 0.36, Math.cos(a) * (rad - 0.25), i % 2 ? GLOWG : '#ffe040', { glow: true })); }
  if (r() < 0.5) p.push(cyl(0.05, 2.5, rad + 0.5, 0, 0, DARK), cone(0.2, 0.8, rad + 0.5, 2.2, 0.3, '#ff6a10', { pitch: 80 }));
  return def('#5a5e66', '#f0f0f0', p);
}

function barbedwire(r: R): Def {
  const L = u(r, 4, 6), coils = int(r, 6, 9), p: ModelPart[] = [];
  for (const x of spread(3, L)) p.push(limb(SHAPE.box, 0.04, 1.3, x, 0, 0, 0, 30, WOOD), limb(SHAPE.box, 0.04, 1.3, x, 0, 0, 180, 30, WOOD));
  for (const x of spread(coils, L - 0.4)) p.push(at(SHAPE.cylinder, 0.75, 0.02, 0.75, x, 0.6, 0, 'main', { roll: 90, yaw: u(r, -10, 10) }));
  p.push(xrod(0.01, L, 0, 1.1, 0, 'main'), xrod(0.01, L, 0, 0.3, 0.3, 'main'), xrod(0.01, L, 0, 0.3, -0.3, 'main'));
  return def('#8a8e92', WOOD, p);
}

function tanktrap(r: R): Def {
  const n = int(r, 1, 3), p: ModelPart[] = [];
  for (const x of spread(n, (n - 1) * 2)) {
    const y = u(r, 0, 30);
    for (const [pitch, roll] of [[0, 55], [0, -55], [55, 0]]) p.push(at(SHAPE.box, 0.2, 1.7, 0.2, x, 0.55, 0, 'main', { yaw: y, pitch, roll }));
  }
  return def('#5a5450', '#3a3430', p);
}

function radio(r: R): Def {
  const p: ModelPart[] = [];
  p.push(box(0.8, 0.5, 0.5, 0, 0.7, 0, 'main'), box(0.6, 0.12, 0.02, -0.05, 0.95, 0.26, GLOWG, { glow: true }), ...spread(4, 0.5).map(x => zrod(0.035, 0.05, x, 0.8, 0.27, DARK)));
  p.push(box(0.9, 0.05, 0.6, 0, 0.65, 0, 'second'), ...[-1, 1].flatMap(sx => [-1, 1].map(sz => box(0.05, 0.65, 0.05, sx * 0.4, 0, sz * 0.25, 'second'))));
  p.push(cyl(0.015, 2.2, 0.32, 1.2, -0.15, DARK), sph(0.05, 0.05, 0.05, 0.32, 3.42, -0.15, RED, { glow: true }), box(0.15, 0.25, 0.08, -0.5, 0.75, 0.05, DARK), limb(SHAPE.cylinder, 0.01, 0.5, -0.5, 0.95, 0.05, 90, 120, DARK));
  if (r() < 0.6) p.push(box(0.5, 0.3, 0.2, 0.2, 0, 0.5, 'main'), box(0.3, 0.3, 0.3, -0.25, 0, 0.45, '#4a5530'));
  return def('#5b6b3a', '#4a3a28', p);
}

// ================================================================================================================ Sci-fi ====

function asteroid(r: R): Def {
  const s = u(r, 2, 3.5), y = s * 0.8, p: ModelPart[] = [sph(s, s * 0.85, s * 0.9, 0, y, 0, 'main')];
  for (let i = 0; i < int(r, 4, 7); i++) { const a = u(r, 0, 6.28), b = u(r, -1, 1); p.push(sph(s * u(r, 0.35, 0.6), s * u(r, 0.3, 0.5), s * u(r, 0.35, 0.6), Math.cos(a) * s * 0.4, y + b * s * 0.3, Math.sin(a) * s * 0.4, 'main')); }
  for (let i = 0; i < int(r, 3, 6); i++) { const a = u(r, 0, 6.28); p.push(sph(s * 0.2, s * 0.06, s * 0.2, Math.cos(a) * s * 0.47, y + u(r, -0.3, 0.3) * s, Math.sin(a) * s * 0.47, 'second', { yaw: a / D2R, roll: 80 })); }
  if (r() < 0.5) for (let i = 0; i < 3; i++) p.push(limb(SHAPE.pyramid, 0.15 * s, 0.4 * s, u(r, -0.3, 0.3) * s, y + s * 0.3, u(r, -0.3, 0.3) * s, u(r, 0, 360), u(r, 0, 40), GLOWB, { glow: true }));
  return def('#6a6460', '#3a3634', p);
}

function planet(r: R): Def {
  const rad = u(r, 1.5, 2.2), y = rad + 0.6, c = pick(r, ['#c87a3a', '#3a7ac8', '#7ac85a', '#c8b07a', '#a050c0']), p: ModelPart[] = [];
  p.push(sph(rad * 2, rad * 2, rad * 2, 0, y, 0, 'main'));
  for (let i = 0; i < 3; i++) p.push(sph(rad * 2.02, rad * 0.25, rad * 2.02, 0, y + (i - 1) * rad * 0.5, 0, 'second'));
  if (r() < 0.7) p.push(at(SHAPE.cylinder, rad * 3.6, 0.03, rad * 3.6, 0, y, 0, '#d8c8a0', { roll: 20, pitch: 10 }), at(SHAPE.cylinder, rad * 3, 0.04, rad * 3, 0, y, 0, '#a89878', { roll: 20, pitch: 10 }));
  if (r() < 0.5) p.push(sph(rad * 0.4, rad * 0.4, rad * 0.4, rad * 1.8, y + rad * 0.6, 0, '#c0c0c0'));
  p.push(cyl(0.08, 0.6, 0, 0, 0, DARK), cyl(0.5, 0.06, 0, 0, 0, DARK));
  return def(c, '#f0e8d0', p);
}

function rocket(r: R): Def {
  const h = u(r, 7, 10), rad = u(r, 0.6, 0.8), stages = int(r, 1, 3), p: ModelPart[] = [];
  p.push(box(4, 0.3, 4, 0, 0, 0, STONE), cyl(rad, h * 0.55, 0, 0.8, 0, 'main'), cyl(rad * 0.9, h * 0.25, 0, 0.8 + h * 0.55, 0, 'main'), cone(rad * 0.9, h * 0.18, 0, 0.8 + h * 0.8, 0, 'second'));
  for (let i = 0; i < stages; i++) p.push(cyl(rad + 0.02, 0.12, 0, 0.8 + h * (0.2 + i * 0.25), 0, 'second'));
  for (let i = 0; i < 4; i++) { const a = i * 90 + 45; p.push(blade(0.08, 1.1, 0.9, Math.sin(a * D2R) * rad * 0.6, 0.9, Math.cos(a * D2R) * rad * 0.6, a, 0, 'second')); }
  p.push(cone(rad * 0.7, 0.5, 0, 0.3, 0, DARK, { pitch: 180 }));
  if (r() < 0.6) p.push(box(0.6, h * 0.9, 0.6, rad + 1.2, 0.3, 0, '#c84a2a'), blade(0.2, 0.2, 1.2, rad + 0.9, h * 0.6, 0, -90, 0, '#c84a2a'));
  else p.push(cone(rad * 0.8, 1.2, 0, -0.4, 0, GLOWO, { glow: true, pitch: 180 }));
  return def('#f0f0f0', '#c83a2a', p);
}

function lander(r: R): Def {
  const p: ModelPart[] = [];
  p.push(bev(2, 0.8, 2, 0, 1.1, 0, 'second'), bev(1.5, 1.1, 1.5, 0, 1.9, 0, 'main', { yaw: 45 }), box(0.4, 0.3, 0.05, 0, 2.4, 0.72, '#202830'), cone(0.5, 0.4, 0, 0.7, 0, DARK, { pitch: 180 }));
  for (let i = 0; i < 4; i++) { const a = i * 90 + 45, sa = Math.sin(a * D2R), ca = Math.cos(a * D2R); p.push(limb(SHAPE.cylinder, 0.04, 1.5, sa * 0.8, 1.3, ca * 0.8, a, 140, STEEL), cyl(0.2, 0.05, sa * 1.75, 0, ca * 1.75, STEEL)); }
  p.push(box(0.5, 0.06, 1, 0, 1.1, 1.3, STEEL, { pitch: -30 }), cyl(0.02, 0.8, -0.5, 3, 0, DARK), at(SHAPE.dome, 0.6, 0.15, 0.6, 0.5, 3.1, 0, '#e0e0e0', { pitch: 150 }));
  if (r() < 0.5) p.push(cyl(0.02, 1.2, 1.8, 0, 1, DARK), box(0.6, 0.4, 0.02, 2.1, 0.85, 1, '#2a4aa8'));
  return def('#c0c4c8', '#d8b040', p);
}

function laserturret(r: R): Def {
  const glow = pick(r, ['#ff3050', GLOWB, GLOWG]), p: ModelPart[] = [];
  p.push(cyl(0.9, 0.4, 0, 0, 0, 'second'), cyl(0.6, 0.6, 0, 0.4, 0, 'main'), dome(0.7, 0.6, 0, 1, 0, 'main'));
  for (const s of [-1, 1]) p.push(zrod(0.1, 1.6, s * 0.3, 1.3, 0.8, 'second'), zrod(0.06, 0.2, s * 0.3, 1.3, 1.7, glow, { glow: true }));
  p.push(box(0.5, 0.12, 0.05, 0, 1.4, 0.65, glow, { glow: true }), cyl(0.02, 0.5, -0.3, 1.5, -0.3, DARK));
  return def('#b8bcc4', '#4a4e56', p);
}

function shieldgen(r: R): Def {
  const glow = pick(r, [GLOWB, '#a060ff', GLOWG]), p: ModelPart[] = [];
  p.push(box(2, 0.4, 2, 0, 0, 0, 'second'), cyl(0.5, 1.6, 0, 0.4, 0, 'main'));
  for (let i = 0; i < 3; i++) p.push(at(SHAPE.cylinder, 1.4 - i * 0.2, 0.08, 1.4 - i * 0.2, 0, 0.8 + i * 0.4, 0, 'main', { roll: (i - 1) * 15 }));
  p.push(sph(0.6, 0.6, 0.6, 0, 2.4, 0, glow, { glow: true }));
  if (r() < 0.5) p.push(cyl(1.6, 0.02, 0, 0, 0, glow, { glow: true }), ...[0, 120, 240].map(a => limb(SHAPE.cylinder, 0.03, 1.2, 0, 2.4, 0, a, 120, glow, { glow: true })));
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) p.push(box(0.15, 0.6, 0.15, x * 0.8, 0.4, z * 0.8, 'second'), box(0.1, 0.1, 0.1, x * 0.8, 1, z * 0.8, glow, { glow: true }));
  return def('#c8ccd4', '#4a4e56', p);
}

function android(r: R): Def {
  const p = humanoid(r, { body: 'main', legs: 'second', skin: '#d8dce0', head: 'none', bulk: 0.95 });
  const glow = pick(r, [GLOWB, '#ff4040', GLOWG]);
  p.push(bev(0.3, 0.3, 0.3, 0, 1.5, 0, 'main'), box(0.24, 0.06, 0.02, 0, 1.64, 0.15, glow, { glow: true }), box(0.1, 0.1, 0.02, 0, 1.15, 0.16, glow, { glow: true }));
  for (const s of [-1, 1]) p.push(sph(0.12, 0.12, 0.12, s * 0.33, 1.42, 0, 'second'), sph(0.1, 0.1, 0.1, s * 0.12, 0.5, 0.05, 'second'));
  if (r() < 0.5) p.push(cyl(0.01, 0.2, 0.1, 1.8, 0, DARK), sph(0.03, 0.03, 0.03, 0.1, 2.0, 0, glow, { glow: true }));
  return def('#e8ecf0', '#5a6068', p);
}

function holotable(r: R): Def {
  const glow = pick(r, [GLOWB, GLOWG, '#ffa040']), p: ModelPart[] = [];
  p.push(cyl(0.9, 0.85, 0, 0, 0, 'second'), cyl(1, 0.08, 0, 0.85, 0, 'main'), cyl(0.85, 0.02, 0, 0.93, 0, glow, { glow: true }), cone(0.6, 0.6, 0, 0.95, 0, glow, { glow: true, pitch: 180 }));
  const kind = int(r, 0, 2);
  if (kind === 0) p.push(sph(0.6, 0.6, 0.6, 0, 1.8, 0, glow, { glow: true }), at(SHAPE.cylinder, 1, 0.02, 1, 0, 1.8, 0, glow, { glow: true, roll: 20 }));
  else if (kind === 1) for (let i = 0; i < 6; i++) p.push(box(0.15, u(r, 0.2, 0.8), 0.15, u(r, -0.5, 0.5), 1.45, u(r, -0.5, 0.5), glow, { glow: true }));
  else p.push(at(SHAPE.pyramid, 0.5, 0.6, 0.5, 0, 1.7, 0, glow, { glow: true, yaw: 30 }), at(SHAPE.pyramid, 0.5, 0.4, 0.5, 0, 1.3, 0, glow, { glow: true, roll: 180, yaw: 30 }));
  return def('#4a5058', '#2a2e36', p);
}

function solarpanel(r: R): Def {
  const n = int(r, 1, 3), tilt = u(r, 20, 40), p: ModelPart[] = [];
  for (const x of spread(n, (n - 1) * 2.4)) {
    p.push(cyl(0.08, 1, x, 0, 0, 'second'), at(SHAPE.box, 2.2, 0.06, 1.5, x, 1.1, 0, 'main', { pitch: -tilt }));
    for (const gx of spread(4, 1.8)) p.push(at(SHAPE.box, 0.02, 0.07, 1.5, x + gx, 1.11, 0, '#8a9ab0', { pitch: -tilt }));
  }
  return def('#1a2a5a', '#8a8e92', p);
}

function dropship(r: R): Def {
  const y = 1.4, p: ModelPart[] = [];
  p.push(bev(2.6, 1.6, 6, 0, y, 0, 'main'), wedge(2.6, 0.8, 1.6, 0, y + 1.6, 1.6, 'main'), box(2, 0.5, 0.05, 0, y + 1.3, 3.01, '#203040'));
  for (const s of [-1, 1]) p.push(blade(1.6, 0.2, 2.2, s * 1.2, y + 1, -0.6, s * 90, -10, 'second'), zrod(0.55, 2, s * 3.2, y + 0.7, -0.6, 'second'), at(SHAPE.cylinder, 0.9, 0.05, 0.9, s * 3.2, y + 0.7, -1.62, GLOWB, { glow: true, pitch: 90 }));
  for (const [x, z] of [[-1, 1.8], [1, 1.8], [-1, -2], [1, -2]]) p.push(box(0.12, y, 0.12, x * 0.9, 0, z, DARK), box(0.4, 0.08, 0.5, x * 0.9, 0, z, DARK));
  p.push(at(SHAPE.box, 2.2, 0.1, 1.8, 0, 0.7, -3.6, 'second', { pitch: 50 }), box(0.08, 1.2, 1.4, 0, y + 1.6, -2.2, 'second'));
  if (r() < 0.5) p.push(zrod(0.08, 1.2, 0, y + 0.1, 3.4, DARK));
  return def('#7a8070', '#4a5048', p);
}

// ============================================================================================================ Nature, farm ====

function fallenlog(r: R): Def {
  const L = u(r, 3, 5), rad = u(r, 0.3, 0.45), p: ModelPart[] = [];
  p.push(xrod(rad, L, 0, rad, 0, 'main', { yaw: u(r, -20, 20) }), xrod(rad * 0.85, 0.02, L / 2 + 0.01, rad, 0, '#c8a870'));
  for (let i = 0; i < int(r, 2, 5); i++) p.push(sph(u(r, 0.3, 0.6), 0.15, u(r, 0.3, 0.5), u(r, -L / 2, L / 2), rad * 1.8, u(r, -0.15, 0.15), '#4a8a3a'));
  for (let i = 0; i < int(r, 0, 3); i++) { const x = u(r, -L / 3, L / 3); p.push(cyl(0.03, 0.12, x, rad * 1.7, 0.1, '#e0d8c0'), sph(0.16, 0.06, 0.16, x, rad * 1.7 + 0.12, 0.1, pick(r, [RED, '#c89040']))); }
  p.push(limb(SHAPE.cylinder, 0.08, 0.8, -L * 0.2, rad, 0, 30, 60, 'main'));
  return def('#6a4a2b', '#4a3420', p);
}

function stump(r: R): Def {
  const rad = u(r, 0.35, 0.6), h = u(r, 0.4, 0.8), p: ModelPart[] = [cyl(rad, h, 0, 0, 0, 'main'), cyl(rad * 0.88, 0.02, 0, h, 0, '#c8a870'), cyl(rad * 0.4, 0.025, 0, h, 0, '#a88850')];
  for (let i = 0; i < 4; i++) p.push(limb(SHAPE.cone, rad * 0.3, rad * 1.2, Math.sin(i * 1.57) * rad * 0.7, 0.15, Math.cos(i * 1.57) * rad * 0.7, i * 90, 110, 'main'));
  if (r() < 0.6) p.push(at(SHAPE.box, 0.06, 0.7, 0.06, rad * 0.3, h + 0.25, 0, LWOOD, { roll: 20 }), box(0.06, 0.15, 0.25, rad * 0.25, h - 0.05, 0, STEEL, { roll: 20 }));
  return def('#7a5230', '#5a3a20', p);
}

function rockarch(r: R): Def {
  const span = u(r, 4, 6), h = u(r, 3, 4.5), p: ModelPart[] = [];
  for (const s of [-1, 1]) { p.push(sph(1.8, h * 1.1, 1.6, s * span / 2, h * 0.5, 0, 'main'), sph(1.3, h * 0.7, 1.2, s * span / 2 + s * 0.3, h * 0.3, 0.3, 'second')); }
  for (let i = 0; i < 5; i++) { const t = i / 4, x = -span / 2 + span * t, y = h + Math.sin(t * Math.PI) * 0.8; p.push(sph(1.7, 1.2, 1.4, x, y, 0, i % 2 ? 'main' : 'second')); }
  for (let i = 0; i < 4; i++) p.push(sph(u(r, 0.4, 0.8), u(r, 0.3, 0.5), u(r, 0.4, 0.8), u(r, -span / 2, span / 2), 0.15, u(r, 0.8, 1.6), 'second'));
  return def(pick(r, ['#b8784a', '#8a877e', '#c8a070']), '#9a6040', p);
}

function volcano(r: R): Def {
  const rad = u(r, 5, 7), h = u(r, 4, 6), active = r() < 0.7, p: ModelPart[] = [];
  p.push(cone(rad, h, 0, 0, 0, 'main'), cyl(rad * 0.25, 0.2, 0, h * 0.95, 0, active ? '#ff6020' : '#2a2a2a', { glow: active }), cone(rad * 0.7, h * 0.5, rad * 0.3, 0, -rad * 0.2, 'second'));
  if (active) {
    for (let i = 0; i < 3; i++) { const a = u(r, 0, 360); p.push(limb(SHAPE.box, 0.25, h * 0.9, Math.sin(a * D2R) * rad * 0.12, h * 0.98, Math.cos(a * D2R) * rad * 0.12, a, 180 - Math.atan2(rad * 0.8, h) / D2R, '#ff7020', { glow: true })); }
    for (let i = 0; i < 3; i++) p.push(sph(u(r, 1.5, 2.5), u(r, 1, 1.6), u(r, 1.5, 2.5), u(r, -0.5, 0.5), h + 0.8 + i * 1.1, u(r, -0.5, 0.5), '#5a5a5a'));
  }
  return def('#5a4a40', '#4a3e36', p);
}

function lilypads(r: R): Def {
  const p: ModelPart[] = [cyl(u(r, 1.8, 2.5), 0.02, 0, 0, 0, '#2a5a7a')];
  for (let i = 0; i < int(r, 4, 7); i++) { const a = u(r, 0, 6.28), d = u(r, 0.2, 1.6), s = u(r, 0.3, 0.5); p.push(cyl(s, 0.03, Math.sin(a) * d, 0.03, Math.cos(a) * d, 'main')); if (r() < 0.35) p.push(cone(0.12, 0.15, Math.sin(a) * d, 0.06, Math.cos(a) * d, pick(r, ['#ff80b0', '#ffffff', '#ffe060']))); }
  if (r() < 0.5) { const x = u(r, -0.8, 0.8); p.push(sph(0.25, 0.18, 0.3, x, 0.15, 0.3, '#4aa040'), box(0.05, 0.05, 0.02, x - 0.06, 0.25, 0.44, '#101010'), box(0.05, 0.05, 0.02, x + 0.06, 0.25, 0.44, '#101010')); }
  for (let i = 0; i < 4; i++) p.push(cyl(0.02, u(r, 0.6, 1.2), u(r, 1.4, 2), 0, u(r, -1, 1), '#5a7a30'), );
  return def('#3a8a3a', '#2a6a2a', p);
}

function beehive(r: R): Def {
  const skep = r() < 0.5, p: ModelPart[] = [];
  if (skep) { p.push(box(1, 0.6, 1, 0, 0, 0, WOOD)); for (let i = 0; i < 5; i++) p.push(cyl(0.45 - i * 0.07, 0.17, 0, 0.6 + i * 0.16, 0, i % 2 ? 'main' : 'second')); p.push(box(0.12, 0.1, 0.05, 0, 0.62, 0.42, '#101010')); }
  else { p.push(...[-1, 1].flatMap(sx => [-1, 1].map(sz => box(0.06, 0.4, 0.06, sx * 0.3, 0, sz * 0.25, WOOD)))); for (let i = 0; i < int(r, 2, 4); i++) p.push(box(0.7, 0.28, 0.6, 0, 0.4 + i * 0.29, 0, i % 2 ? 'main' : 'second')); p.push(box(0.8, 0.08, 0.7, 0, 0.4 + 4 * 0.29, 0, '#e0e0e0'), box(0.25, 0.04, 0.05, 0, 0.42, 0.3, '#101010')); }
  for (let i = 0; i < 5; i++) p.push(sph(0.06, 0.05, 0.08, u(r, -0.6, 0.6), u(r, 0.5, 1.5), u(r, 0.3, 0.9), '#e0c020'));
  return def('#e0c070', '#c8a050', p);
}

function haystack(r: R): Def {
  const bales = r() < 0.5, p: ModelPart[] = [];
  if (bales) { for (const [x, y, z] of [[-0.65, 0, 0], [0.65, 0, 0], [0, 0.6, 0]]) p.push(box(1.2, 0.6, 0.8, x, y, z, 'main', { yaw: u(r, -8, 8) }), box(1.22, 0.04, 0.82, x, y + 0.2, z, 'second'), box(1.22, 0.04, 0.82, x, y + 0.4, z, 'second')); }
  else { p.push(dome(1.4, 1.2, 0, 0, 0, 'main'), cone(1.1, 1.5, 0, 0.8, 0, 'main'), cyl(0.05, 0.6, 0, 2.1, 0, WOOD)); for (let i = 0; i < 6; i++) p.push(limb(SHAPE.box, 0.02, 0.4, u(r, -1, 1), 0, 1.3, u(r, -60, 60), 70, 'second')); }
  if (r() < 0.5) p.push(at(SHAPE.box, 0.04, 1.4, 0.04, 1.2, 0.7, 0.6, LWOOD, { roll: -15 }), ...[-1, 0, 1].map(i => box(0.02, 0.2, 0.02, 1.38 + i * 0.06, 1.3, 0.6, STEEL)));
  return def('#e0c060', '#c8a040', p);
}

function cornrow(r: R): Def {
  const rows = int(r, 2, 3), n = int(r, 4, 6), p: ModelPart[] = [];
  p.push(box(n * 0.6 + 0.4, 0.06, rows * 0.8 + 0.2, 0, 0, 0, '#5a4030'));
  for (const z of spread(rows, (rows - 1) * 0.8)) for (const x of spread(n, (n - 1) * 0.6)) {
    const h = u(r, 1.4, 2);
    p.push(cyl(0.035, h, x, 0.06, z, 'main'), blade(0.12, 0.02, 0.45, x, h * 0.5, z, u(r, 0, 360), -20, 'main'));
    if (r() < 0.6) p.push(at(SHAPE.capsule, 0.1, 0.3, 0.1, x + 0.07, h * 0.65, z, 'second', { roll: -20 }));
  }
  return def('#6aa040', '#e8c840', p.slice(0, 60));
}

function vegpatch(r: R): Def {
  const p: ModelPart[] = [box(2.6, 0.25, 1.8, 0, 0, 0, WOOD), box(2.4, 0.06, 1.6, 0, 0.2, 0, '#4a3020')];
  for (const z of [-0.5, 0, 0.5]) {
    const kind = int(r, 0, 2);
    for (const x of spread(5, 2)) {
      if (kind === 0) p.push(sph(0.25, 0.22, 0.25, x, 0.35, z, '#5ab040'));
      else if (kind === 1) p.push(cone(0.04, 0.2, x, 0.12, z, '#ff8a20', { pitch: 180 }), blade(0.05, 0.01, 0.2, x, 0.25, z, u(r, 0, 360), 60, '#4aa040'));
      else p.push(sph(0.15, 0.12, 0.15, x, 0.3, z, RED), blade(0.12, 0.01, 0.2, x, 0.25, z, u(r, 0, 360), 30, '#4aa040'));
    }
  }
  return def('#6a4a2b', '#4a3020', p);
}

function chickencoop(r: R): Def {
  const p: ModelPart[] = [];
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) p.push(box(0.1, 0.6, 0.1, x * 0.75, 0, z * 0.55, WOOD));
  p.push(box(1.7, 1, 1.3, 0, 0.6, 0, 'main', { texture: 'wood', tile: 1 }), ...gable(1.7, 1.3, 1.6, 0.6, 'second', 'main'));
  p.push(box(0.35, 0.4, 0.05, 0.4, 0.75, 0.66, '#1a1008'), at(SHAPE.box, 0.35, 0.04, 1, 0.4, 0.38, 1.1, LWOOD, { pitch: 35 }));
  for (let i = 0; i < 3; i++) p.push(box(0.35, 0.02, 0.04, 0.4, 0.2 + i * 0.12, 0.8 + i * 0.18, WOOD));
  for (let i = 0; i < int(r, 1, 3); i++) { const x = u(r, -1.2, 1.2), z = u(r, 1, 1.8); p.push(sph(0.2, 0.2, 0.26, x, 0.15, z, '#f0ece0'), sph(0.1, 0.12, 0.1, x, 0.3, z + 0.1, '#f0ece0'), box(0.03, 0.05, 0.05, x, 0.37, z + 0.1, RED)); }
  return def('#a85a3a', '#5a4030', p);
}

// ======================================================================================================= Sports, playground ====

function hoop(r: R): Def {
  const p: ModelPart[] = [box(0.8, 0.2, 1.2, 0, 0, -0.6, 'second'), cyl(0.08, 3.1, 0, 0.2, -0.6, 'second'), blade(0.08, 0.08, 0.7, 0, 3, -0.6, 0, 10, 'second')];
  p.push(box(1.8, 1.1, 0.05, 0, 2.7, 0.1, '#f0f0f0'), box(0.6, 0.45, 0.06, 0, 2.85, 0.1, 'main'), box(0.5, 0.35, 0.07, 0, 2.9, 0.1, '#f0f0f0'));
  p.push(at(SHAPE.cylinder, 0.46, 0.03, 0.46, 0, 3.05, 0.38, 'main'), cone(0.22, 0.45, 0, 2.6, 0.38, '#e8e8e8', { pitch: 180 }));
  if (r() < 0.5) p.push(sph(0.24, 0.24, 0.24, 0.6, 0.12, 0.8, '#e07020'));
  return def('#e05020', '#2a3a5a', p);
}

function swings(r: R): Def {
  const n = int(r, 2, 3), w = n * 0.9 + 0.4, p: ModelPart[] = [];
  for (const s of [-1, 1]) p.push(limb(SHAPE.cylinder, 0.06, 2.4, s * w / 2, 0, 0.7, 180, 17, 'second'), limb(SHAPE.cylinder, 0.06, 2.4, s * w / 2, 0, -0.7, 0, 17, 'second'));
  p.push(xrod(0.06, w + 0.1, 0, 2.3, 0, 'second'));
  for (const x of spread(n, (n - 1) * 0.9)) { const sw = u(r, -15, 15), z = Math.sin(sw * D2R) * 1.6; p.push(...[-0.2, 0.2].map(dx => limb(SHAPE.box, 0.01, 1.7, x + dx, 2.3, 0, 0, 180 - sw, '#8a8e92')), box(0.5, 0.05, 0.22, x, 2.3 - Math.cos(sw * D2R) * 1.7, z, 'main')); }
  return def(pick(r, [RED, '#2a7ad0', '#e0b020']), '#4a7a3a', p);
}

function slide(r: R): Def {
  const h = u(r, 1.6, 2.2), p: ModelPart[] = [];
  for (const s of [-1, 1]) p.push(box(0.08, h + 0.9, 0.08, s * 0.4, 0, -1, 'second'), box(0.08, h + 0.9, 0.08, s * 0.4, 0, -0.3, 'second'));
  p.push(box(0.9, 0.08, 0.8, 0, h, -0.65, 'second'));
  for (let i = 0; i < 5; i++) p.push(box(0.6, 0.05, 0.12, 0, h * (i + 1) / 6, -1.05 - (5 - i) * 0.18, '#8a8e92'));
  for (const s of [-1, 1]) p.push(limb(SHAPE.box, 0.03, h * 1.25, s * 0.35, 0, -2.1, 0, 37, '#8a8e92'));
  const len = Math.hypot(h, 2.4);
  p.push(at(SHAPE.box, 0.6, 0.05, len, 0, h / 2 + 0.05, 0.9, 'main', { pitch: Math.atan2(h, 2.4) / D2R }));
  for (const s of [-1, 1]) p.push(at(SHAPE.box, 0.05, 0.15, len, s * 0.32, h / 2 + 0.12, 0.9, 'main', { pitch: Math.atan2(h, 2.4) / D2R }));
  p.push(pyr(1, 0.6, 1, 0, h + 0.9, -0.65, 'main'));
  return def(pick(r, [RED, '#e0b020', '#2a9a5a']), '#2a6ad0', p);
}

function seesaw(r: R): Def {
  const tilt = u(r, -14, 14), L = 3.2;
  return def(pick(r, [RED, '#2a7ad0', '#e0b020']), '#4a4e56', [
    wedge(0.4, 0.5, 0.4, 0, 0, 0, 'second', { yaw: 90 }), wedge(0.4, 0.5, 0.4, 0, 0, 0, 'second', { yaw: -90 }), xrod(0.05, 0.5, 0, 0.5, 0, DARK),
    at(SHAPE.box, 0.3, 0.06, L, 0, 0.55, 0, 'main', { pitch: tilt }),
    ...[-1, 1].flatMap(s => [at(SHAPE.box, 0.35, 0.05, 0.35, 0, 0.6 - s * Math.sin(tilt * D2R) * 1.3, s * 1.3, 'main', { pitch: tilt }), box(0.25, 0.04, 0.04, 0, 0.75 - s * Math.sin(tilt * D2R) * 1.05, s * 1.05, DARK)]),
  ]);
}

function tennisnet(r: R): Def {
  const w = u(r, 6, 8), p: ModelPart[] = [];
  for (const s of [-1, 1]) p.push(cyl(0.05, 1.07, s * w / 2, 0, 0, 'second'));
  p.push(box(w, 0.9, 0.02, 0, 0.1, 0, '#2a2a2e'), box(w, 0.07, 0.04, 0, 0.98, 0, '#f0f0f0'), box(0.05, 0.9, 0.03, 0, 0.1, 0, '#f0f0f0'));
  for (const y of [0.3, 0.55, 0.8]) p.push(box(w, 0.01, 0.025, 0, y, 0, '#4a4a4e'));
  p.push(box(w + 2, 0.01, 6, 0, 0, 0, 'main'), box(w, 0.015, 0.06, 0, 0, 2.9, '#f0f0f0'), box(0.06, 0.015, 5.8, 0, 0, 0, '#f0f0f0'));
  if (r() < 0.5) p.push(sph(0.1, 0.1, 0.1, u(r, -2, 2), 0.05, 1.5, '#d8f040'));
  return def(pick(r, ['#3a7a4a', '#c86a3a', '#3a6aa8']), '#8a8e92', p);
}

function pooltable(r: R): Def {
  const p: ModelPart[] = [box(1.4, 0.15, 2.5, 0, 0.65, 0, 'second'), box(1.2, 0.02, 2.3, 0, 0.8, 0, 'main')];
  for (const s of [-1, 1]) p.push(box(0.1, 0.06, 2.5, s * 0.65, 0.8, 0, 'second'), box(1.4, 0.06, 0.1, 0, 0.8, s * 1.2, 'second'));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.push(box(0.12, 0.65, 0.12, sx * 0.6, 0, sz * 1.1, 'second'));
  for (let i = 0; i < int(r, 3, 8); i++) p.push(sph(0.06, 0.06, 0.06, u(r, -0.5, 0.5), 0.85, u(r, -1, 1), pick(r, ['#f0f0f0', '#e0c020', RED, '#2a4ad0', '#101010', '#e07020'])));
  p.push(at(SHAPE.cylinder, 0.025, 1.45, 0.025, 0.2, 0.9, 0.3, LWOOD, { pitch: 88, yaw: 30 }));
  return def(pick(r, ['#2a7a3a', '#2a4a8a', '#8a2a2a']), '#5a3020', p);
}

function golfflag(r: R): Def {
  const c = pick(r, [RED, '#e0c020', '#f0f0f0']);
  return def(c, '#5ab040', [cyl(1.6, 0.03, 0, 0, 0, 'second'), cyl(0.06, 0.035, 0, 0.005, 0, '#101010'), cyl(0.02, 2.2, 0, 0, 0, '#f0f0f0'),
    at(SHAPE.box, 0.6, 0.4, 0.02, 0.31, 1.95, 0, 'main', { yaw: u(r, -20, 20) }), sph(0.05, 0.05, 0.05, u(r, 0.3, 1), 0.06, u(r, 0.3, 1), '#ffffff')]);
}

function bleachers(r: R): Def {
  const rows = int(r, 3, 5), w = u(r, 4, 6), p: ModelPart[] = [];
  for (let i = 0; i < rows; i++) p.push(box(w, 0.08, 0.35, 0, 0.4 + i * 0.4, -i * 0.55, 'main'), box(w, 0.04, 0.25, 0, i * 0.4 + 0.2, -i * 0.55 + 0.2, 'second'));
  for (const x of spread(3, w - 0.2)) p.push(limb(SHAPE.box, 0.04, Math.hypot(rows * 0.4, rows * 0.55), x, 0, 0.1, 180, Math.atan2(rows * 0.55, rows * 0.4) / D2R, STEEL), box(0.06, rows * 0.4 + 0.1, 0.06, x, 0, -(rows - 1) * 0.55, STEEL));
  for (let i = 0; i < int(r, 0, 4); i++) { const row = int(r, 0, rows - 1); p.push(box(0.35, 0.5, 0.25, u(r, -w / 2 + 0.3, w / 2 - 0.3), 0.48 + row * 0.4, -row * 0.55, pick(r, [RED, '#2a5ad0', '#e0c020', '#f0f0f0']))); }
  return def(pick(r, ['#2a5ad0', '#c83a2a', '#a0a4a8']), '#6a6e75', p);
}

// =============================================================================================================== Medieval ====

function anvil(r: R): Def {
  const p: ModelPart[] = [cyl(0.35, 0.6, 0, 0, 0, WOOD), box(0.3, 0.15, 0.25, 0, 0.6, 0, 'main'), box(0.2, 0.15, 0.15, 0, 0.75, 0, 'main'), box(0.35, 0.15, 0.7, 0, 0.9, -0.05, 'main'), limb(SHAPE.cone, 0.07, 0.3, 0, 0.97, 0.3, 0, 90, 'main')];
  if (r() < 0.6) p.push(at(SHAPE.box, 0.03, 0.35, 0.03, 0.1, 1.07, -0.1, LWOOD, { roll: 80 }), box(0.1, 0.08, 0.08, -0.08, 1.05, -0.1, 'second'));
  if (r() < 0.5) p.push(box(0.05, 0.03, 0.3, -0.05, 1.05, 0.1, '#ff8030', { glow: true }));
  return def('#3a3a3e', '#5a5a5e', p);
}

function forge(r: R): Def {
  const p: ModelPart[] = [box(1.6, 0.9, 1.2, 0, 0, 0, 'main', { texture: 'stone', tile: 1 }), box(1.2, 0.1, 0.8, 0, 0.9, 0.05, '#2a2020'), box(1.1, 0.08, 0.7, 0, 0.95, 0.05, GLOWO, { glow: true })];
  p.push(pyr(1.4, 0.9, 1.1, 0, 1.6, -0.05, 'main'), box(0.5, 1.6, 0.5, 0, 2.4, -0.1, 'main', { texture: 'stone', tile: 1 }));
  for (const s of [-1, 1]) p.push(box(0.15, 0.7, 0.15, s * 0.65, 0.9, -0.45, 'main'));
  p.push(box(0.4, 0.3, 0.6, 1.1, 0.4, 0.1, '#5a3a20'), wedge(0.4, 0.25, 0.5, 1.1, 0.7, 0.1, '#5a3a20'));
  if (r() < 0.6) for (let i = 0; i < 3; i++) p.push(sph(0.25, 0.2, 0.25, u(r, -0.1, 0.1), 4.2 + i * 0.4, u(r, -0.2, 0.1), '#6a6a6a'));
  return def('#8a7a6a', '#5a4a3a', p);
}

function throne(r: R): Def {
  const tall = u(r, 2, 2.6), p: ModelPart[] = [box(1.6, 0.2, 1.4, 0, 0, 0, 'second'), box(1.3, 0.2, 1.2, 0, 0.2, 0, 'second')];
  p.push(box(1, 0.45, 0.85, 0, 0.4, 0, 'main'), bev(0.85, 0.1, 0.75, 0, 0.85, 0.02, '#a02a2a'), box(1, tall, 0.15, 0, 0.4, -0.42, 'main'), bev(0.75, tall - 0.6, 0.05, 0, 0.95, -0.33, '#a02a2a'));
  for (const s of [-1, 1]) p.push(box(0.12, 0.4, 0.85, s * 0.5, 0.85, 0, 'main'), sph(0.16, 0.16, 0.16, s * 0.5, 1.3, 0.38, GOLD), cone(0.08, 0.35, s * 0.42, 0.4 + tall, -0.42, GOLD));
  p.push(cone(0.1, 0.45, 0, 0.4 + tall, -0.42, GOLD), sph(0.15, 0.15, 0.1, 0, tall + 0.1, -0.33, pick(r, [RED, '#2a6ad0', '#40c060']), { glow: true }));
  return def(pick(r, [GOLD, '#5a3a20', '#8a8e92']), '#8a6a3a', p);
}

function banner(r: R): Def {
  const c = pick(r, [RED, '#2a4aa8', '#2a7a3a', '#5a2a7a', '#101010']), h = u(r, 3, 4), p: ModelPart[] = [];
  p.push(box(0.5, 0.15, 0.5, 0, 0, 0, STONE), cyl(0.05, h, 0, 0.15, 0, WOOD), xrod(0.03, 1.1, 0, h, 0.05, WOOD), cone(0.07, 0.2, 0, h + 0.15, 0, GOLD));
  p.push(box(1, 1.6, 0.03, 0, h - 1.6, 0.08, 'main'), at(SHAPE.pyramid, 1, 0.4, 0.03, 0, h - 1.8, 0.08, 'main', { roll: 180 }));
  const sym = int(r, 0, 2);
  if (sym === 0) p.push(box(0.12, 0.8, 0.035, 0, h - 1.3, 0.08, 'second'), box(0.6, 0.12, 0.035, 0, h - 0.8, 0.08, 'second'));
  else if (sym === 1) p.push(sph(0.5, 0.5, 0.035, 0, h - 0.9, 0.08, 'second'));
  else p.push(at(SHAPE.pyramid, 0.5, 0.6, 0.035, 0, h - 0.95, 0.08, 'second'));
  return def(c, GOLD, p);
}

function ballista(r: R): Def {
  const p: ModelPart[] = [];
  for (const s of [-1, 1]) p.push(box(0.15, 0.15, 2.4, s * 0.5, 0.35, 0, 'main'), limb(SHAPE.box, 0.06, 1, s * 0.4, 0.45, 0.6, 0, 20, 'main'));
  for (const z of [-0.9, 0.9]) for (const s of [-1, 1]) p.push(wheel(0.35, 0.1, s * 0.65, 0.35, z, 'second'));
  p.push(box(1.1, 0.15, 0.15, 0, 0.35, 0.9, 'main'), box(0.25, 0.15, 2.4, 0, 1.15, 0.1, 'main', { pitch: -8 }));
  for (const s of [-1, 1]) p.push(blade(0.1, 0.1, 1.2, s * 0.12, 1.35, 1, s * 70, 0, LWOOD), limb(SHAPE.box, 0.008, 1.5, s * 1.25, 1.35, 1.4, -s * 80, 95, '#e0e0d0'));
  p.push(zrod(0.025, 2, 0, 1.35, 0.6, WOOD), limb(SHAPE.pyramid, 0.05, 0.25, 0, 1.35, 1.6, 0, 90, STEEL));
  if (r() < 0.5) p.push(box(0.4, 0.3, 0.6, 0.8, 0, -1.3, WOOD), ...spread(3, 0.2).map(x => zrod(0.02, 1.2, 0.8 + x, 0.33, -1.3, WOOD)));
  return def('#7a5230', '#4a3020', p);
}

function torch(r: R): Def {
  const h = u(r, 1.4, 2), wall = r() < 0.4, p: ModelPart[] = [];
  if (wall) p.push(box(1, 1.6, 0.4, 0, 0, -0.3, STONE, { texture: 'stone', tile: 1 }), limb(SHAPE.cylinder, 0.04, 0.5, 0, 1.2, -0.08, 0, 25, 'second'));
  else p.push(cyl(0.06, h, 0, 0, 0, 'second'), cyl(0.1, 0.12, 0, h - 0.05, 0, DARK));
  const ty = wall ? 1.65 : h + 0.07, tz = wall ? 0.13 : 0;
  p.push(cyl(0.1, 0.12, 0, ty - 0.12, tz, DARK), cone(0.13, 0.4, 0, ty, tz, GLOWO, { glow: true }), cone(0.07, 0.3, 0.02, ty + 0.03, tz, '#ffe060', { glow: true }));
  return def(GLOWO, '#4a3020', p);
}

function altar(r: R): Def {
  const p: ModelPart[] = [box(3, 0.2, 2, 0, 0, 0, 'second'), box(2.4, 0.2, 1.4, 0, 0.2, 0, 'second'), box(1.8, 0.7, 0.9, 0, 0.4, 0, 'main'), box(2, 0.12, 1.1, 0, 1.1, 0, 'main')];
  for (const s of [-1, 1]) p.push(cyl(0.1, 0.4, s * 0.8, 1.22, 0, '#f0e8d0'), cone(0.05, 0.12, s * 0.8, 1.62, 0, GLOWO, { glow: true }));
  const glow = pick(r, ['#c060ff', GLOWB, '#ff4040']);
  if (r() < 0.6) p.push(sph(0.35, 0.35, 0.35, 0, 1.4, 0, glow, { glow: true }), cyl(0.15, 0.1, 0, 1.22, 0, GOLD));
  else p.push(box(0.6, 0.06, 0.4, 0, 1.22, 0, '#5a2a1a'), box(0.25, 0.25, 0.25, 0, 1.28, 0, GOLD));
  for (const s of [-1, 1]) p.push(box(0.4, 2.2, 0.4, s * 1.6, 0, -0.9, 'second'), box(0.5, 0.15, 0.5, s * 1.6, 2.2, -0.9, 'second'));
  return def('#8a8680', '#6a6660', p);
}

function pavilion(r: R): Def {
  const rad = u(r, 1.8, 2.4), c = pick(r, [RED, '#2a4aa8', '#d8b040', '#2a7a3a']), n = 8, p: ModelPart[] = [];
  for (let i = 0; i < n; i++) { const a = i * 360 / n; p.push(at(SHAPE.box, rad * 0.79, 2, 0.04, Math.sin(a * D2R) * rad * 0.92, 1, Math.cos(a * D2R) * rad * 0.92, i % 2 ? 'main' : 'second', { yaw: a + 90 })); }
  p.push(cone(rad + 0.15, rad * 0.9, 0, 2, 0, 'main'), cyl(0.05, rad * 0.9 + 0.8, 0, 2, 0, WOOD), box(0.6, 0.35, 0.02, 0.32, rad * 0.9 + 2.4, 0, 'second'), box(0.9, 1.6, 0.05, 0, 0, rad * 0.93, '#1a1410'));
  for (let i = 0; i < 4; i++) { const a = i * 90 + 45; p.push(limb(SHAPE.box, 0.01, rad * 0.9, Math.sin(a * D2R) * rad, 1.95, Math.cos(a * D2R) * rad, a, 130, '#c0b090')); }
  return def(c, '#f0e8d0', p);
}

// ================================================================================================================== City ====

function firetruck(r: R): Def {
  const L = u(r, 7, 8.5), p: ModelPart[] = [];
  p.push(bev(2.4, 1.6, L - 2, 0, 0.5, -1, 'main'), bev(2.4, 1.9, 2, 0, 0.5, L / 2 - 1, 'main'), box(2.2, 0.7, 0.06, 0, 1.4, L / 2 + 0.01, GLASS));
  for (const s of [-1, 1]) {
    for (const z of [L / 2 - 1.2, -L / 2 + 1.5, -L / 2 + 2.6]) p.push(wheel(0.5, 0.35, s * 1.12, 0.5, z, DARK));
    for (const z of spread(4, L - 3)) p.push(box(0.04, 0.9, 0.9, s * 1.21, 0.8, z - 1, '#d0d0d0'));
  }
  p.push(box(0.8, 0.2, L - 2.6, 0, 2.15, -1.2, '#c0c4c8'), box(0.9, 0.06, L - 2.4, 0, 2.35, -1.2, 'second'));
  for (const z of spread(8, L - 3)) p.push(box(0.9, 0.04, 0.05, 0, 2.38, z - 1.2, 'second'));
  p.push(box(1.6, 0.15, 0.3, 0, 2.42, L / 2 - 0.8, '#ff2020', { glow: true }), box(2.42, 0.15, L, 0, 0.9, 0, 'second'));
  return def(RED, '#e8e8e0', p);
}

function motorbike(r: R): Def {
  const p: ModelPart[] = [wheel(0.33, 0.12, 0, 0.33, 0.75, DARK), wheel(0.33, 0.16, 0, 0.33, -0.7, DARK)];
  p.push(bev(0.3, 0.3, 0.9, 0, 0.45, 0, STEEL), bev(0.35, 0.25, 0.5, 0, 0.75, 0.2, 'main'), bev(0.3, 0.12, 0.6, 0, 0.8, -0.35, '#202020'));
  p.push(limb(SHAPE.cylinder, 0.03, 0.75, 0, 0.33, 0.75, 180, 25, STEEL), xrod(0.02, 0.6, 0, 1.05, 0.45, DARK), at(SHAPE.cylinder, 0.18, 0.06, 0.18, 0, 0.85, 0.58, '#fff0b0', { pitch: 90, glow: true }));
  p.push(limb(SHAPE.cylinder, 0.04, 0.6, 0.15, 0.3, -0.1, 180, 100, '#c0c4c8'), blade(0.25, 0.03, 0.3, 0, 0.66, 0.85, 0, -10, 'main'));
  if (r() < 0.5) p.push(box(0.3, 0.25, 0.05, 0, 1, 0.55, GLASS, { pitch: -20 }));
  return def(pick(r, [RED, '#202020', '#2a5ad0', '#e0b020']), '#3a3a3e', p);
}

function bicycle(r: R): Def {
  const p: ModelPart[] = [];
  for (const z of [0.52, -0.52]) p.push(at(SHAPE.cylinder, 0.68, 0.03, 0.68, 0, 0.34, z, DARK, { roll: 90 }), at(SHAPE.cylinder, 0.6, 0.035, 0.6, 0, 0.34, z, '#c0c4c8', { roll: 90 }));
  p.push(limb(SHAPE.cylinder, 0.02, 0.62, 0, 0.34, -0.52, 0, 50, 'main'), limb(SHAPE.cylinder, 0.02, 0.6, 0, 0.34, -0.05, 180, 22, 'main'), at(SHAPE.cylinder, 0.04, 0.5, 0.04, 0, 0.75, 0.05, 'main', { pitch: 90 }));
  p.push(limb(SHAPE.cylinder, 0.02, 0.75, 0, 0.34, 0.52, 180, 18, 'main'), xrod(0.015, 0.5, 0, 1.05, 0.4, DARK), box(0.1, 0.04, 0.22, 0, 0.9, -0.3, '#202020'), xrod(0.05, 0.12, 0, 0.32, -0.05, DARK));
  if (r() < 0.5) p.push(box(0.3, 0.2, 0.25, 0, 0.92, 0.55, '#a07848'));
  return def(pick(r, [RED, '#2a5ad0', '#30a050', '#e0e0e0']), '#202020', p);
}

function parkingmeter(r: R): Def {
  const twin = r() < 0.4, p: ModelPart[] = [cyl(0.05, 1.1, 0, 0, 0, 'second')];
  for (const x of twin ? [-0.15, 0.15] : [0]) p.push(bev(0.22, 0.35, 0.18, x, 1.1, 0, 'main'), dome(0.11, 0.1, x, 1.45, 0, 'main'), box(0.14, 0.1, 0.02, x, 1.3, 0.09, GLASS), box(0.04, 0.04, 0.02, x, 1.18, 0.09, r() < 0.5 ? '#ff3020' : GLOWG, { glow: true }));
  return def(pick(r, ['#4a4e56', '#2a5a3a', '#a0a4a8']), '#3a3a3e', p);
}

export const LIBRARY_C: Readonly<Record<string, LibEntry>> = {
  jeep: { category: 'Military', label: 'Jeep', build: jeep },
  missiles: { category: 'Military', label: 'Missile launcher', build: missiles },
  submarine: { category: 'Military', label: 'Submarine', build: submarine },
  warship: { category: 'Military', label: 'Warship', build: warship },
  bomber: { category: 'Military', label: 'Bomber', build: bomber },
  hangar: { category: 'Military', label: 'Hangar', build: hangar },
  helipad: { category: 'Military', label: 'Helipad', build: helipad },
  barbedwire: { category: 'Military', label: 'Barbed wire', build: barbedwire },
  tanktrap: { category: 'Military', label: 'Tank trap', build: tanktrap },
  radio: { category: 'Military', label: 'Field radio', build: radio },
  asteroid: { category: 'Sci-fi', label: 'Asteroid', build: asteroid },
  planet: { category: 'Sci-fi', label: 'Planet', build: planet },
  rocket: { category: 'Sci-fi', label: 'Rocket', build: rocket },
  lander: { category: 'Sci-fi', label: 'Moon lander', build: lander },
  laserturret: { category: 'Sci-fi', label: 'Laser turret', build: laserturret },
  shieldgen: { category: 'Sci-fi', label: 'Shield generator', build: shieldgen },
  android: { category: 'Sci-fi', label: 'Android', build: android },
  holotable: { category: 'Sci-fi', label: 'Holo table', build: holotable },
  solarpanel: { category: 'Sci-fi', label: 'Solar panels', build: solarpanel },
  dropship: { category: 'Sci-fi', label: 'Dropship', build: dropship },
  fallenlog: { category: 'Nature', label: 'Fallen log', build: fallenlog },
  stump: { category: 'Nature', label: 'Tree stump', build: stump },
  rockarch: { category: 'Nature', label: 'Rock arch', build: rockarch },
  volcano: { category: 'Nature', label: 'Volcano', build: volcano },
  lilypads: { category: 'Nature', label: 'Pond', build: lilypads },
  beehive: { category: 'Nature', label: 'Beehive', build: beehive },
  haystack: { category: 'Nature', label: 'Haystack', build: haystack },
  cornrow: { category: 'Nature', label: 'Corn field', build: cornrow },
  vegpatch: { category: 'Nature', label: 'Vegetable patch', build: vegpatch },
  chickencoop: { category: 'Nature', label: 'Chicken coop', build: chickencoop },
  hoop: { category: 'Racing', label: 'Basketball hoop', build: hoop },
  swings: { category: 'Racing', label: 'Swing set', build: swings },
  slide: { category: 'Racing', label: 'Slide', build: slide },
  seesaw: { category: 'Racing', label: 'Seesaw', build: seesaw },
  tennisnet: { category: 'Racing', label: 'Tennis court', build: tennisnet },
  pooltable: { category: 'Racing', label: 'Pool table', build: pooltable },
  golfflag: { category: 'Racing', label: 'Golf hole', build: golfflag },
  bleachers: { category: 'Racing', label: 'Bleachers', build: bleachers },
  anvil: { category: 'RPG', label: 'Anvil', build: anvil },
  forge: { category: 'RPG', label: 'Forge', build: forge },
  throne: { category: 'RPG', label: 'Throne', build: throne },
  banner: { category: 'RPG', label: 'Banner', build: banner },
  ballista: { category: 'RPG', label: 'Ballista', build: ballista },
  torch: { category: 'RPG', label: 'Torch', build: torch },
  altar: { category: 'RPG', label: 'Altar', build: altar },
  pavilion: { category: 'RPG', label: 'Pavilion tent', build: pavilion },
  firetruck: { category: 'City', label: 'Fire truck', build: firetruck },
  motorbike: { category: 'City', label: 'Motorbike', build: motorbike },
  bicycle: { category: 'City', label: 'Bicycle', build: bicycle },
  parkingmeter: { category: 'City', label: 'Parking meter', build: parkingmeter },
};
