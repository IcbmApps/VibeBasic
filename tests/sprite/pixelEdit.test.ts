import { expect, test } from 'vitest';
import {
  addColor, addFrame, blankModel, colorOf, fillCells, height, modelFromSheet, readPixels, removeFrame, resize, setCell, width, writePixels,
} from '../../src/sprite/pixelEdit';
import { generateSprite } from '../../src/sprite/generate';

test('a pixels look reads into a model and writes back the same', () => {
  const look = 'pixels:.rr.|rrrr||.qq.|qqqq:q=#123456,size=4,outline=white,flip=x,speed=6';
  const m = readPixels(look)!;
  expect(m.frames).toEqual([['.rr.', 'rrrr'], ['.qq.', 'qqqq']]);
  expect(m.palette).toEqual([['q', '#123456']]);
  expect([m.size, m.outline, m.flip, m.speed]).toEqual([4, 'white', 'x', 6]);
  expect(writePixels(m)).toBe(look);
  expect(readPixels('pixels:r:outline=true')!.outline).toBe('black');
  expect(writePixels(readPixels('pixels:rr|rr')!)).toBe('pixels:rr|rr');
  expect(readPixels('sprite:alien')).toBeNull();
  expect(readPixels('pixels:rr|r')!.frames).toEqual([['rr', 'r.']]);   // padded as drawn
  expect(readPixels('pixels:rr|r||r')!.frames).toEqual([['rr', 'r.'], ['r.', '..']]);
  expect(readPixels('pixels:rq')).toBeNull();
});

test('colorOf: the palette first, then the built-in letters', () => {
  const m = readPixels('pixels:rq:q=gold,r=navy')!;
  expect([colorOf(m, 'r'), colorOf(m, 'q'), colorOf(m, 'g'), colorOf(m, '.'), colorOf(m, 'Z')]).toEqual(['navy', 'gold', expect.any(String), null, null]);
});

test('pencil, mirror and fill change one frame', () => {
  let m = blankModel(4, 3);
  expect([width(m), height(m), writePixels(m)]).toEqual([4, 3, 'pixels:....|....|....:size=4']);
  m = setCell(m, 0, 0, 0, 'r', true);
  expect(m.frames[0][0]).toBe('r..r');
  m = setCell(m, 0, 9, 9, 'r');   // outside: no change
  m = fillCells(m, 0, 1, 1, 'b');
  expect(m.frames[0]).toEqual(['rbbr', 'bbbb', 'bbbb']);
  m = addFrame(m, 0);
  m = setCell(m, 1, 0, 2, 'g');
  expect(m.frames.map(f => f[2])).toEqual(['bbbb', 'gbbb']);
  expect(removeFrame(m, 0).frames).toEqual([m.frames[1]]);
  expect(removeFrame(removeFrame(m, 0), 0).frames).toHaveLength(1);   // the last frame stays
});

test('resize crops and pads, within the limits', () => {
  const m = readPixels('pixels:rr|rr')!;
  expect(resize(m, 3, 1).frames[0]).toEqual(['rr.']);
  expect(width(resize(m, 500, 0))).toBe(64);
  expect(height(resize(m, 500, 0))).toBe(1);
});

test('addColor reuses a colour and picks a free letter', () => {
  const m = readPixels('pixels:ra:a=gold')!;
  expect(addColor(m, 'Gold')[1]).toBe('a');
  const [next, ch] = addColor(m, '#ff8800');
  expect(ch).toBe('d');
  expect(next.palette).toEqual([['a', 'gold'], ['d', '#ff8800']]);
});

test('Convert to pixels: the grid draws the same pixels as the generated sprite', () => {
  for (const look of ['sprite:alien:color=orange,seed=3', 'sprite:coin', 'sprite:explosion']) {
    const sheet = generateSprite(look);
    const m = modelFromSheet(sheet);
    expect(m.frames).toHaveLength(sheet.frames);
    const again = generateSprite(writePixels(m));
    expect([again.w, again.h, again.frames, again.size]).toEqual([sheet.w, sheet.h, sheet.frames, sheet.size]);
    expect(again.rgba.every((v, i) => v === sheet.rgba[i]), look).toBe(true);
  }
});

test('a look with the colours in a row reads into a model, and writes back clean', () => {
  const m = readPixels('pixels:.r|oo|color=r=red,o=orange')!;
  expect(m.frames).toEqual([['.r', 'oo']]);
  expect(writePixels(m)).toBe('pixels:.r|oo:r=red,o=orange');
});

test('a mirrored look reads as the full grid; shade and clean are kept', () => {
  const m = readPixels('pixels:.r|rk|r:mirror=x,shade=0.4,clean=true')!;
  expect(m.frames).toEqual([['.rr.', 'rkkr', '.rr.']]);
  expect([m.shade, m.clean]).toEqual([0.4, true]);
  expect(writePixels(m)).toBe('pixels:.rr.|rkkr|.rr.:shade=0.4,clean=true');
});
