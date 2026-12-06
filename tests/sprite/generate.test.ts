import { expect, test } from 'vitest';
import { cleanPixels, generateSprite, scaleRgba, type SpriteSheet } from '../../src/sprite/generate';
import { PRESET_NAMES, PRESETS } from '../../src/sprite/presets';
import { parseColor } from '../../src/sprite/colors';
import { spriteSpec, type PixelsSpec } from '../../src/sprite/recipe';

const spriteFrames = (look: string) => (spriteSpec(look) as PixelsSpec).frames[0];

/** The alpha of each pixel of frame `f`, as rows of 0 / 1. */
function mask(s: SpriteSheet, f: number): number[][] {
  const rows: number[][] = [];
  for (let y = 0; y < s.h; y++) {
    const row: number[] = [];
    for (let x = 0; x < s.w; x++) row.push(s.rgba[(y * s.w * s.frames + f * s.w + x) * 4 + 3] ? 1 : 0);
    rows.push(row);
  }
  return rows;
}
const filled = (s: SpriteSheet, f: number) => mask(s, f).flat().filter(Boolean).length;

test('every preset template has rows of one length, and its frames the same size', () => {
  for (const name of PRESET_NAMES) {
    const p = PRESETS[name];
    const rows = [p.template, ...(p.frames ?? []).map(f => f.template ?? [])].filter(r => r.length);
    for (const r of rows) expect(new Set(r.map(x => x.length)).size, name).toBe(1);
    for (const f of p.frames ?? []) {
      if (f.template) expect([f.template.length, f.template[0].length], name).toEqual([p.template.length, p.template[0].length]);
      for (const [i, r] of Object.entries(f.rows ?? {})) expect(r.length, `${name} row ${i}`).toBe(p.template[0].length);
    }
    for (const a of Object.values(p.anims)) for (const i of a.frames) expect(i, name).toBeLessThanOrEqual((p.frames?.length ?? 0) + (p.make ? 5 : 0) + (p.build ? 3 : 0));
  }
});

test('every preset makes a sheet: no empty frame, not one solid block, inside 64 x 64', () => {
  for (const name of PRESET_NAMES) {
    for (const seed of [1, 2, 3, 7, 12345]) {
      const s = generateSprite(`sprite:${name}:seed=${seed}`);
      expect(s.w, name).toBeLessThanOrEqual(64);
      expect(s.h, name).toBeLessThanOrEqual(64);
      expect(s.rgba.length).toBe(s.w * s.h * s.frames * 4);
      for (let f = 0; f < s.frames; f++) {
        const n = filled(s, f);
        expect(n, `${name} seed ${seed} frame ${f}`).toBeGreaterThan(name === 'spark' ? 0 : 6);
        if (!PRESETS[name].tile) expect(n, `${name} frame ${f}`).toBeLessThan(s.w * s.h);
      }
      if (s.idle) expect(s.anims[s.idle], name).toBeDefined();
    }
  }
});

test('an outlined sprite is closed: only outline pixels touch the edge of the frame', () => {
  for (const name of PRESET_NAMES) {
    const s = generateSprite(`sprite:${name}:outline=#010203`);
    if (PRESETS[name].outline === false) continue;
    const W = s.w * s.frames;
    for (let y = 0; y < s.h; y++) for (let x = 0; x < W; x++) {
      const fx = x % s.w;
      if (y > 0 && y < s.h - 1 && fx > 0 && fx < s.w - 1) continue;
      const at = (y * W + x) * 4;
      if (s.rgba[at + 3]) expect(Array.from(s.rgba.subarray(at, at + 3)), `${name} at ${x},${y}`).toEqual([1, 2, 3]);
    }
  }
});

test('the same recipe gives the same pixels; seed changes the shape, colour only the colours', () => {
  expect(generateSprite('sprite:alien:seed=4').rgba).toEqual(generateSprite('sprite:alien:seed=4').rgba);
  const shapes = new Set([1, 2, 3, 4, 5, 6].map(seed => JSON.stringify(mask(generateSprite(`sprite:alien:seed=${seed}`), 0))));
  expect(shapes.size).toBeGreaterThanOrEqual(5);
  for (const name of ['ship', 'tree', 'rock']) {
    expect(mask(generateSprite(`sprite:${name}:seed=1`), 0), name).not.toEqual(mask(generateSprite(`sprite:${name}:seed=2`), 0));
  }
  const green = generateSprite('sprite:alien:seed=4,color=green'), red = generateSprite('sprite:alien:seed=4,color=red');
  expect(mask(green, 0)).toEqual(mask(red, 0));
  expect(green.rgba).not.toEqual(red.rgba);
});

test('presets carry their animations; speed sets or stops the one that runs by itself', () => {
  const hero = generateSprite('sprite:hero');
  expect(hero.frames).toBe(4);
  expect(hero.idle).toBe('idle');
  expect(hero.anims.walk.frames).toEqual([2, 0, 3, 0]);
  expect(mask(hero, 2)).not.toEqual(mask(hero, 0));   // a leg lifted
  expect(generateSprite('sprite:hero:speed=5').anims.idle.fps).toBe(5);
  expect(generateSprite('sprite:hero:speed=0').idle).toBeNull();
  expect(generateSprite('sprite:explosion').anims.play).toMatchObject({ frames: [0, 1, 2, 3, 4, 5], loop: false });
  expect(generateSprite('sprite:tree').idle).toBeNull();
  // the coin spins: its frames get narrower
  const coin = generateSprite('sprite:coin');
  const width = (f: number) => mask(coin, f).reduce((w, r) => Math.max(w, r.lastIndexOf(1) - r.indexOf(1) + 1), 0);
  expect(width(2)).toBeLessThan(width(1));
  expect(width(1)).toBeLessThan(width(0));
});

test('flip mirrors every frame', () => {
  const fish = generateSprite('sprite:fish'), left = generateSprite('sprite:fish:flip=x');
  expect(mask(left, 0)).toEqual(mask(fish, 0).map(r => [...r].reverse()));
  expect(mask(generateSprite('sprite:fish:flip=y'), 0)).toEqual([...mask(fish, 0)].reverse());
});

test('a pixels look keeps its pixels; frames make an animation that plays by itself', () => {
  const s = generateSprite('pixels:.r.|rrr:size=4');
  expect([s.w, s.h, s.frames, s.size, s.idle]).toEqual([3, 2, 1, 4, null]);
  expect(mask(s, 0)).toEqual([[0, 1, 0], [1, 1, 1]]);
  expect(Array.from(s.rgba.subarray(4, 8))).toEqual([0xe4, 0x3b, 0x44, 255]);
  const outlined = generateSprite('pixels:r:outline=black');
  expect([outlined.w, outlined.h]).toEqual([3, 3]);
  expect(mask(outlined, 0)).toEqual([[0, 1, 0], [1, 1, 1], [0, 1, 0]]);
  const two = generateSprite('pixels:r.|.r||.r|r.');
  expect([two.frames, two.idle, two.anims.play.frames]).toEqual([2, 'play', [0, 1]]);
  expect(generateSprite('pixels:r.|.r||.r|r.:speed=0').idle).toBeNull();
});

test('scaleRgba makes every pixel k x k', () => {
  const rgba = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]);
  const big = scaleRgba(rgba, 2, 1, 2);
  expect(Array.from(big)).toEqual([1, 2, 3, 4, 1, 2, 3, 4, 5, 6, 7, 8, 5, 6, 7, 8, 1, 2, 3, 4, 1, 2, 3, 4, 5, 6, 7, 8, 5, 6, 7, 8]);
  expect(scaleRgba(rgba, 2, 1, 1)).toBe(rgba);
});

test('a bad recipe throws with the fix', () => {
  expect(() => generateSprite('sprite:allien')).toThrow(/Did you mean "alien"/);
});

test('clean fills a one-pixel hole and drops a lone pixel', () => {
  const c = cleanPixels(spriteFrames('pixels:rrr..|r.r..|rrr..|.....|....r:clean=true'));
  const red = parseColor('#e43b44');
  expect(c[1][1]).toEqual(red);
  expect(c[4][4]).toBeNull();
  // a sprite of a few pixels keeps them
  expect(cleanPixels(spriteFrames('pixels:r.r'))[0]).toEqual([red, null, red]);
});

test('shade makes the top of a colour area lighter and the bottom darker', () => {
  const s = generateSprite('pixels:r|r|r:shade=1');
  const px = (y: number) => [...s.rgba.subarray(y * 4, y * 4 + 3)];
  expect(px(0)[0]).toBeGreaterThan(px(1)[0]);
  expect(px(2)[0]).toBeLessThan(px(1)[0]);
  expect(px(1)).toEqual([0xe4, 0x3b, 0x44]);
});
