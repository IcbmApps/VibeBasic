import { describe, expect, test } from 'vitest';
import { wallGrid } from '../../src/run/objects/game3dControl';

type B = { x: number; y: number; z: number; hx: number; hy: number; hz: number; ball: boolean };
const box = (x: number, z: number, hx: number, hz: number): B => ({ x, y: 0, z, hx, hy: 1, hz, ball: false });
const overlapsXZ = (a: B, b: B) => Math.abs(a.x - b.x) < a.hx + b.hx && Math.abs(a.z - b.z) < a.hz + b.hz;

describe('wallGrid', () => {
  test('finds every wall whose X and Z range overlaps, in ascending order', () => {
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const walls = Array.from({ length: 300 }, () => box(rnd() * 200 - 100, rnd() * 200 - 100, 0.2 + rnd() * 6, 0.2 + rnd() * 6));
    walls.push(box(0, 0, 500, 500));   // a big floor: checked against everything
    const near = wallGrid(walls);
    for (let n = 0; n < 500; n++) {
      const b = box(rnd() * 220 - 110, rnd() * 220 - 110, rnd() * 3, rnd() * 3);
      const got = near(b);
      expect(got).toEqual([...got].sort((p, q) => p - q));
      for (let i = 0; i < walls.length; i++) if (overlapsXZ(b, walls[i])) expect(got).toContain(i);
      expect(got).toContain(walls.length - 1);
    }
  });

  test('a box on a cell edge still finds the wall across it', () => {
    const near = wallGrid([box(8.5, 0, 0.5, 0.5)]);
    expect(near(box(7.9, 0, 0.2, 0.2))).toEqual([0]);
  });
});
