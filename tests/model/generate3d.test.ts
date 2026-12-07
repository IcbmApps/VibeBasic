// Generated models ("gen:tree" ...) and vary=: varied low-poly models from one short look.
import { expect, test } from 'vitest';
import { generate, GEN_KINDS, GEN_NAMES } from '../../src/model/generate3d';
import { MAX_MODEL_PARTS, parseModel, parseModelParts, type Def, type Model } from '../../src/model/models3d';

const def = (kind: string, settings: Record<string, string>, seed: number): Def => {
  const d = generate(kind, settings, seed);
  if (typeof d === 'string') throw new Error(d);
  return d;
};
const model = (spec: string, r?: () => number): Model => {
  const m = parseModel(spec, undefined, r);
  if (typeof m === 'string') throw new Error(m);
  return m;
};

test('every generator and kind makes a valid model for many seeds', () => {
  for (const name of GEN_NAMES) {
    for (const kind of GEN_KINDS[name].kinds ?? ['']) {
      for (let seed = 1; seed <= 40; seed++) {
        const d = def(name, kind ? { kind } : {}, seed);
        expect(d.parts.length, `${name} ${kind} ${seed}`).toBeGreaterThan(0);
        expect(d.parts.length, `${name} ${kind} ${seed}`).toBeLessThanOrEqual(MAX_MODEL_PARTS);
        for (const p of d.parts) for (const v of [p.w, p.h, p.d]) expect(v, `${name} ${kind}`).toBeGreaterThan(0);
        for (const p of d.parts) for (const v of [p.x, p.y, p.z, p.yaw, p.pitch, p.roll]) expect(Number.isFinite(v)).toBe(true);
      }
    }
  }
  for (const legs of ['0', '2', '4', '6']) expect(def('creature', { legs }, 7).parts.length).toBeGreaterThan(2);
  for (const roof of ['gable', 'flat', 'hip', 'dome']) expect(def('house', { roof, floors: '5' }, 3).parts.length).toBeLessThanOrEqual(MAX_MODEL_PARTS);
});

test('the same seed gives the same model, another seed another one; without seed= each look differs', () => {
  expect(def('tree', { kind: 'oak' }, 5)).toEqual(def('tree', { kind: 'oak' }, 5));
  expect(def('tree', { kind: 'oak' }, 5)).not.toEqual(def('tree', { kind: 'oak' }, 6));
  expect(model('gen:tree:seed=3')).toEqual(model('gen:tree:seed=3'));
  expect(model('gen:tree', () => 0.1)).not.toEqual(model('gen:tree', () => 0.9));
});

test('wrong generators, kinds and settings are named; numbers out of range are clamped', () => {
  expect(parseModel('gen:unicorn')).toMatch(/"gen:tree", "gen:rock"/);
  expect(generate('tree', { kind: 'cedar' }, 1)).toMatch(/kind=pine, kind=oak/);
  expect(generate('house', { roof: 'tin' }, 1)).toMatch(/roof=gable/);
  expect(generate('tree', { colour: 'x' }, 1)).toMatch(/takes kind=, height=/);
  expect(typeof generate('tree', { height: '0' }, 1)).toBe('object');
  const tall = def('tree', { kind: 'pine', height: '1000' }, 1);
  expect(Math.max(...tall.parts.map(p => p.y + p.h / 2))).toBeLessThan(40);
  expect(model('gen:house:floors=3,roof=gable,seed=1').h).toBeGreaterThan(7.5);
});

test('vary= varies a ready-made model by up to its amount; without it the model is the same every time', () => {
  expect(model('model:house', () => 0.1)).toEqual(model('model:house', () => 0.9));
  const a = model('model:house:vary=0.3', () => 0.1), b = model('model:house:vary=0.3', () => 0.9);
  expect(a).not.toEqual(b);
  for (const m of [a, b]) {
    expect(m.scale).toBeGreaterThanOrEqual(0.7);
    expect(m.scale).toBeLessThanOrEqual(1.3);
    for (const c of [m.main, m.second, ...m.parts.map(p => p.color)]) { expect(c).toBeGreaterThanOrEqual(0); expect(c).toBeLessThanOrEqual(0xffffff); }
  }
  expect(model('model:house:vary=0.3,seed=4')).toEqual(model('model:house:vary=0.3,seed=4'));
  expect(parseModel('model:house:vary=2')).toMatch(/vary= needs a number from 0 to 1/);
});

test('settings may be split by colons as well as commas', () => {
  expect(parseModel('gen:tree:kind=palm:vary=0.3:seed=4')).toEqual(parseModel('gen:tree:kind=palm,vary=0.3,seed=4'));
  expect(parseModel('model:barrel:red:size=2')).toMatchObject({ scale: 2, main: 0xff0000 });
});

test('an Object member name is not a model, generator or part shape (no crash)', () => {
  for (const s of ['model:constructor', 'model:__proto__', 'gen:constructor', 'gen:__proto__']) expect(typeof parseModel(s)).toBe('string');
  expect(typeof generate('constructor', {}, 1)).toBe('string');
  expect(typeof parseModelParts(['constructor 1 1 1 0 0 0'])).toBe('string');
});
