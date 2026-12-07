// @vitest-environment jsdom
// Terrain: a heightmap ground both sides build from the same key; objects rest on it, GroundAt reads it, the window draws it.
import { expect, test } from 'vitest';
import { VBRuntimeError } from '../../src/lang/errors';
import type { VBValue } from '../../src/lang/values';
import { decodeFrame3d, SHAPE, type Game3DFrame } from '../../src/model/game3d';
import type { PropValue } from '../../src/model/types';
import { heightAt, heightmap, parseTerrain, TERRAIN_KINDS, type TerrainSpec } from '../../src/model/terrain3d';
import { terrainMesh } from '../../src/controls/raster3d';
import { Game3DControl, Object3D } from '../../src/run/objects/game3dControl';

function engine() {
  let clock = 1000;
  const raised: [string, VBValue[]][] = [];
  const sent: Record<string, PropValue>[] = [];
  const handlers: Record<string, (args: VBValue[]) => void | Promise<void>> = {};
  const p: Record<string, PropValue> = { Running: true, FrameRate: 60, ScreenWidth: 320, ScreenHeight: 240, FieldOfView: 60, ViewDistance: 100,
    FogStart: 40, Ambient: 40, Dither: true, Wobble: true, BackColor: 0 };
  const g = new Game3DControl({
    props: p, name: 'Game3D1',
    raise: async (event, args) => { const v = args.map(a => a.value); raised.push([event, v]); await handlers[event]?.(v); },
    send: x => { sent.push(x); },
    openMedia: () => Promise.reject(new VBRuntimeError(53)),
    loadPicture: async () => { throw new VBRuntimeError(53); },
    resolveAsset: () => null,
    imageSize: async () => [64, 32],
    sizePx: () => ({ w: 480, h: 360 }),
    now: () => clock,
    schedule: () => () => {},
  });
  const call = (name: string, ...args: VBValue[]) => g.call(name.toLowerCase(), args) as VBValue | Promise<VBValue>;
  const add = async (...args: (VBValue | undefined)[]) => (await call('AddObject', ...(args as VBValue[]))) as Object3D;
  const step = async (ms = 1000 / 60) => { clock += ms; await g.tick(); };
  const lastFrame = (): Game3DFrame => decodeFrame3d([...sent].reverse().find(x => 'GameFrame' in x)?.GameFrame)!;
  g.start();
  return { g, call, add, step, raised, handlers, lastFrame };
}
const get = (o: Object3D, name: string) => o.getMember(name, []);
const set = (o: Object3D, name: string, v: VBValue) => o.setMember(name, [], v);

test('terrain looks: settings, defaults, the same heights from the same seed, errors that name the right words', () => {
  const a = parseTerrain('terrain:80x60:kind=island,height=12,seed=4') as TerrainSpec;
  expect(a).toMatchObject({ kind: 'island', w: 80, d: 60, height: 12, seed: 4 });
  expect(a.water).toBeGreaterThan(0);   // an island has sea around it
  expect((parseTerrain('terrain', () => 0.1) as TerrainSpec).key).not.toBe((parseTerrain('terrain', () => 0.9) as TerrainSpec).key);
  expect((parseTerrain('terrain:kind=hills,water=5,height=10') as TerrainSpec).water).toBe(0.5);
  for (const kind of TERRAIN_KINDS) {
    const k = (parseTerrain(`terrain:100:kind=${kind},seed=7`) as TerrainSpec).key;
    const m = heightmap(k);
    expect(Math.min(...m.h), kind).toBe(0);
    expect(Math.max(...m.h), kind).toBe(1);
    expect(heightmap(k.replace(',7,', ',8,')).h, kind).not.toEqual(m.h);
    expect(terrainMesh(k, 0.1).tri.length, kind).toBeGreaterThanOrEqual(m.cells * m.cells * 6);
  }
  expect(parseTerrain('terrain:kind=lava')).toMatch(/hills, mountains, island, valley, dunes, canyon/);
  expect(parseTerrain('terrain:kind=hills,bumps=3')).toMatch(/no setting "bumps"/);
  expect(parseTerrain('terrain:big')).toMatch(/W x D/);
});

test('in a run: a falling object lands on the terrain, GroundAt reads it, the frame carries the key, no Collision with it', async () => {
  const { call, add, step, raised, lastFrame } = engine();
  const land = await add('land', 'terrain:40x40:kind=mountains,height=10,seed=3', 0, 0, 0);
  const box = await add('box', 'cube:1:red', 5, 30, -3);
  box.setMember('AY', [], -20);
  for (let i = 0; i < 180; i++) await step();
  const g = (await call('GroundAt', 5, -3)) as number;
  expect(g).toBeGreaterThan(0);
  expect(g).toBeLessThanOrEqual(10);
  expect(box.getMember('Bottom', [])).toBeCloseTo(g, 1);
  expect(box.getMember('OnGround', [])).toBe(true);
  expect(await call('GroundAt', 500, 0)).toBe(0);
  expect(land.getMember('Top', [])).toBe(10);
  const f: Game3DFrame = lastFrame();
  const o = f.o.find(x => x[1] === SHAPE.terrain)!;
  expect(o[17]).toBe((parseTerrain('terrain:40x40:kind=mountains,height=10,seed=3') as TerrainSpec).key);
  const m = heightmap(o[17]!);
  expect(g).toBeCloseTo(heightAt(m, 5 / 40 + 0.5, -3 / 40 + 0.5) * 10, 5);
  expect(raised.filter(([e]) => e === 'Collision')).toEqual([]);
  await expect(add('bad', 'terrain:kind=lava')).rejects.toThrow(/terrain kind "lava"/);
});
