// @vitest-environment jsdom
import { afterEach, expect, test } from 'vitest';
import type { Backend } from '../../src/backend/backend';
import { newControl, newForm, newProject } from '../../src/model/controls';
import { asksAboutFlicker, flickerHints, readObjects3d, readScene3d, zFightPairs, zFightText, type Obj3 } from '../../src/ai/zFight';

afterEach(() => { document.body.innerHTML = ''; });

const o = (name: string, shape: string, x: number, z: number, bottom: number, top: number, w: number, d: number, yaw = 0): Obj3 =>
  ({ name, shape, x, z, bottom, top, w, d, yaw, pitch: 0, roll: 0 });

test('planes at the same height that overlap fight; apart, side by side or stacked boxes do not', () => {
  const land = o('land', 'plane', 0, 0, 0, 0, 100, 100);
  expect(zFightPairs([land, o('road1', 'plane', 0, 0, 0, 0, 4, 100)]).map(p => [p.a, p.b])).toEqual([['land', 'road1']]);
  expect(zFightPairs([land, o('road1', 'plane', 0, 0, 0.02, 0.02, 4, 100)])).toEqual([]);
  expect(zFightPairs([o('a', 'plane', 0, 0, 0, 0, 2, 2), o('b', 'plane', 2, 0, 0, 0, 2, 2)])).toEqual([]);   // edge to edge
  expect(zFightPairs([o('lower', 'box', 0, 0, 0, 1, 2, 2), o('upper', 'box', 0, 0, 1, 2, 2, 2)])).toEqual([]);   // faces face each other
  expect(zFightPairs([o('a', 'box', 0, 0, 0, 1, 2, 2), o('b', 'box', 0, 0, 0, 1, 2, 2, 45)])[0].text).toMatch(/top at the same height/);
  expect(zFightPairs([o('w1', 'box', 0, 0, 0, 3, 2, 1), o('w2', 'box', 0.5, 0, 0, 2, 1, 1)])[0].text).toMatch(/side in the same place \(X 1\)/);
  expect(zFightText(zFightPairs([land, o('road1', 'plane', 0, 0, 0, 0, 4, 100)]))).toMatch(/road1\.Y = 0\.02/);
});

test('readObjects3d runs the game and reads the shown objects of the 3D view', async () => {
  const p = newProject();
  p.forms = [newForm('Form1', ['Private Sub Form_Load()', '  Game3D1.AddObject "land", "plane:40x40:green", 0, 0, 0',
    '  Game3D1.AddObject "road", "plane:4x40:gray", 0, 0, 0', '  Game3D1.AddObject "car", "box:2x1x4:red", 0, 0.5, 0', 'End Sub'].join('\n'))];
  p.startupForm = 'Form1';
  const g = newControl(p.forms[0], 'Game3DView', { left: 0, top: 0, width: 4800, height: 3600 }, null);
  g.name = 'Game3D1';
  p.forms[0].controls.push(g);
  const objs = await readObjects3d(p, {} as Backend, document, 'Form1', { warmupMs: 200 });
  expect(objs!.map(x => [x.name, x.shape, x.top])).toEqual([['land', 'plane', 0], ['road', 'plane', 0], ['car', 'box', 1]]);
  expect(zFightPairs(objs!).map(x => [x.a, x.b])).toEqual([['land', 'road']]);
  const scene = await readScene3d(p, {} as Backend, document, 'Form1', { warmupMs: 200 });
  expect(scene!.view).toMatchObject({ wobble: true, dither: true });
  expect(scene!.viewName).toBe('Game3D1');
});

test('the other causes of flicker: Wobble, Dither, pop-in at the horizon, thin markings', () => {
  const hints = flickerHints([o('land', 'plane', 0, 0, 0, 0, 40, 40), o('dash1', 'plane', 0, 0, 0.04, 0.04, 3, 0.3)],
    { wobble: true, dither: true, viewDistance: 100, fogStart: 95 });
  expect(hints.join('\n')).toMatch(/Wobble = False[\s\S]*Dither = False[\s\S]*FogStart to about 50[\s\S]*"dash1" 3 x 0.3/);
  expect(flickerHints([o('land', 'plane', 0, 0, 0, 0, 40, 40)], { wobble: false, dither: false, viewDistance: 100, fogStart: 40 })).toEqual([]);
  expect(asksAboutFlicker('fix graphics flickering')).toBe(true);
  expect(asksAboutFlicker('add a jump')).toBe(false);
});
