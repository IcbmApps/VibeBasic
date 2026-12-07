// The low-poly shapes added for more varied models: wedge, dome, capsule and bevel (raster3d.ts meshes, game3d.ts looks, model parts).
import { expect, test } from 'vitest';
import { meshOf } from '../../src/controls/raster3d';
import { parseShape, SHAPE } from '../../src/model/game3d';
import { parseModelParts } from '../../src/model/models3d';

/** Triangles, and whether every one faces away from the middle (all four shapes are convex). */
function check(kind: number, w = 1, h = 1, d = 1) {
  const m = meshOf(kind, w, h, d)!;
  expect(m).toBeTruthy();
  for (const v of m.pos) expect(Math.abs(v)).toBeLessThanOrEqual(0.5 + 1e-6);
  let outward = true;
  for (let t = 0; t < m.tri.length; t += 3) {
    const [a, b, c] = [m.tri[t], m.tri[t + 1], m.tri[t + 2]].map(i => [m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]]);
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const mid = [0, 1, 2].map(i => (a[i] + b[i] + c[i]) / 3);
    // the centre of a wedge's volume is not the box middle: measure from a point inside it
    const inside = kind === SHAPE.wedge ? [0, -0.25, -0.25] : [0, 0, 0];
    if (n[0] * (mid[0] - inside[0]) + n[1] * (mid[1] - inside[1]) + n[2] * (mid[2] - inside[2]) <= 0) outward = false;
  }
  return { triangles: m.tri.length / 3, outward };
}

test('the new meshes are closed low-poly shapes facing out', () => {
  expect(check(SHAPE.wedge)).toEqual({ triangles: 8, outward: true });
  expect(check(SHAPE.bevel, 2, 1, 2)).toEqual({ triangles: 44, outward: true });
  const dome = check(SHAPE.dome, 2, 1, 2);
  expect(dome.outward).toBe(true);
  expect(dome.triangles).toBeLessThanOrEqual(12 * 3 * 2 + 12);
  const capsule = check(SHAPE.capsule, 0.6, 2, 0.6);
  expect(capsule.outward).toBe(true);
  expect(capsule.triangles).toBeLessThanOrEqual(96);
});

test('looks and model parts name the new shapes', () => {
  expect(parseShape('wedge:2x1x3:gray')).toMatchObject({ kind: SHAPE.wedge, w: 2, h: 1, d: 3 });
  expect(parseShape('dome:1:white')).toMatchObject({ kind: SHAPE.dome, w: 2, h: 1, d: 2 });
  expect(parseShape('capsule:0.3x1.6:tan')).toMatchObject({ kind: SHAPE.capsule, w: 0.6, h: 1.6, d: 0.6 });
  expect(parseShape('bevel:2x1x2')).toMatchObject({ kind: SHAPE.bevel, w: 2, h: 1, d: 2 });
  const def = parseModelParts(['dome 2 1 2 0 0 0 main', 'capsule 0.4 1.2 0.4 0 1 0', 'wedge 1 1 1 0 0 0', 'bevel 1 1 1 0 2 0']);
  expect(typeof def === 'string' ? def : def.parts.map(p => p.kind)).toEqual([SHAPE.dome, SHAPE.capsule, SHAPE.wedge, SHAPE.bevel]);
});
