import { expect, test } from 'vitest';
import { autoOutline, colorText, isSpriteLook, parseSprite, presetDefaults, spriteSpec, SpriteError, writePreset, type PixelsSpec, type PresetSpec } from '../../src/sprite/recipe';
import { parseColor } from '../../src/sprite/colors';
import { PRESET_NAMES, PRESETS, presetOf } from '../../src/sprite/presets';

const preset = (text: string) => spriteSpec(text) as PresetSpec;
const pixels = (text: string) => spriteSpec(text) as PixelsSpec;

test('a sprite look starts with sprite: or pixels:', () => {
  expect(isSpriteLook('sprite:alien')).toBe(true);
  expect(isSpriteLook('  Pixels : rr')).toBe(true);
  expect(isSpriteLook('circle:16:red')).toBe(false);
  expect(isSpriteLook('🚀')).toBe(false);
  expect(parseSprite('alien').errors[0]).toMatch(/starts with "sprite:"/);
});

test('a preset alone is a recipe with the preset\'s colours and size', () => {
  const s = preset('sprite:alien');
  expect(s).toMatchObject({ kind: 'preset', preset: 'alien', size: PRESETS.alien.size, seed: 1, flip: '', speed: null });
  expect(s.color).toEqual(parseColor(PRESETS.alien.color));
  expect(s.outline).not.toBeNull();
  expect(preset('sprite:brick').outline).toBeNull();   // tiles have no outline
});

test('tweaks, other key names, units and separators are understood', () => {
  const s = preset('sprite: Knight : Colour=Dark Red, accent=#ff0; scale=4x : variant=7, flip=x, fps=12');
  expect(s).toMatchObject({ preset: 'knight', size: 4, seed: 7, flip: 'x', speed: 12 });
  expect(s.color).toEqual([139, 0, 0]);
  expect(s.color2).toEqual([255, 255, 0]);
  expect(preset('sprite:alien,color=green').color).toEqual([0, 128, 0]);   // a comma where the colon goes
  expect(preset('sprite:ship:size=3px').size).toBe(3);
  expect(preset('sprite:ship:color=255').color).toEqual([255, 0, 0]);      // a VB colour number (RGB(255, 0, 0))
  expect(preset('sprite:ship:outline=none').outline).toBeNull();
  expect(preset('sprite:ship:outline=white').outline).toEqual([255, 255, 255]);
});

test('plain words name presets', () => {
  expect(presetOf('Player')).toBe('hero');
  expect(presetOf('coins')).toBe('coin');
  expect(presetOf('space ship')).toBe('ship');
  expect(preset('sprite:enemy').preset).toBe('alien');
  expect(presetOf('nonsense')).toBe('');
});

test('an unknown preset, setting or colour names the closest valid one', () => {
  expect(parseSprite('sprite:allien').errors[0]).toMatch(/Unknown sprite preset "allien". Did you mean "alien"\?/);
  expect(parseSprite('sprite:dragonfire').errors[0]).toMatch(/Presets: hero, knight, /);
  expect(parseSprite('sprite:alien:colr=red').errors[0]).toMatch(/Unknown sprite setting "colr". Did you mean "color"\?/);
  expect(parseSprite('sprite:alien:color=greeen').errors[0]).toMatch(/"greeen" \(color\) is not a colour. Did you mean "green"\?/);
  expect(parseSprite('sprite:color=red').errors[0]).toMatch(/names its preset first/);
  expect(parseSprite('sprite:').errors[0]).toMatch(/has no preset/);
});

test('bad numbers explain the fix, and out-of-range numbers are clamped with a warning', () => {
  expect(parseSprite('sprite:alien:size=big').errors[0]).toMatch(/size needs a number.*such as size=3/);
  expect(parseSprite('sprite:alien:seed').errors[0]).toMatch(/needs a value/);
  expect(parseSprite('sprite:alien:flip=sideways').errors[0]).toMatch(/flip needs x, y or xy/);
  const r = parseSprite('sprite:alien:size=20');
  expect((r.spec as PresetSpec).size).toBe(8);
  expect(r.warnings[0]).toMatch(/size=20 is outside 1 to 8; 8 was used/);
});

test('every preset parses with its defaults', () => {
  for (const name of PRESET_NAMES) {
    const r = parseSprite(`sprite:${name}`);
    expect(r.errors, name).toEqual([]);
    expect(r.warnings, name).toEqual([]);
  }
});

test('a pixels look reads its rows, palette, built-in letters and tweaks', () => {
  const s = pixels('pixels:.rR.|rqqr:q=#00ff00,size=4,outline=black');
  expect([s.w, s.h, s.size, s.frames.length]).toEqual([4, 2, 4, 1]);
  expect(s.frames[0][0]).toEqual([null, parseColor('#e43b44'), parseColor('#a22633'), null]);
  expect(s.frames[0][1][1]).toEqual([0, 255, 0]);
  expect(s.outline).toEqual([0, 0, 0]);
  expect(pixels('pixels:rr|rr').outline).toBeNull();
  expect(pixels('pixels:rr|rr:outline=true').outline).toEqual([0, 0, 0]);
  expect(pixels('pixels: ..rr.. | .rrrr. ').w).toBe(6);   // spaces around the bars
  expect(pixels('pixels:r.|.r||.r|r.').frames.length).toBe(2);
});

test('pixels errors name the row and the fix', () => {
  expect(parseSprite('pixels:rq|qr').errors[0]).toMatch(/"q" in row 1 of the pixels is not in the palette. Add it \(such as q=red\)/);
  expect(parseSprite('pixels:rr:r=redd').errors[0]).toMatch(/"redd" \(the palette letter "r"\) is not a colour. Did you mean "red"\?/);
  expect(parseSprite('pixels:rr:color=red').errors[0]).toMatch(/takes its colours from the palette/);
  expect(parseSprite('pixels:rr:seed=3').errors[0]).toMatch(/seed is for sprite presets/);
  expect(parseSprite('pixels:' + 'r'.repeat(65)).errors[0]).toMatch(/at most 64 x 64/);
  expect(parseSprite('pixels:').errors[0]).toMatch(/empty/);
});

test('rows and frames of different sizes are padded with empty pixels, with a warning (a small model cannot count)', () => {
  const r = parseSprite('pixels:..rr..|.rrr.|..rr..');
  expect(r.errors).toEqual([]);
  expect(r.warnings).toEqual(['Row 2 of the pixels has 5 characters, the others 6: the shorter rows get empty pixels on the right. Give every row the same length.']);
  expect(pixels('pixels:..rr..|.rrr.|..rr..').frames[0][1].map(c => !!c)).toEqual([false, true, true, true, false, false]);
  const f = parseSprite('pixels:rr|rr||rrr|rrr');
  expect(f.warnings).toEqual(['Frame 2 of the pixels is 3 x 2, frame 1 is 2 x 2: the smaller frames get empty pixels on the right and at the bottom.']);
  const fs = f.spec as PixelsSpec;
  expect([fs.w, fs.frames[0][0].length]).toEqual([3, 3]);
  // the live qwen pig: one row a character long
  expect(parseSprite('pixels:.p....p.|.pp..pp.|.pppppp.|pppppppp.|pkppppkp.:p=pink,k=black').spec).not.toBeNull();
});

test('colour words a model writes for pixel art', () => {
  expect(parseColor('copper')).toEqual([0xb8, 0x73, 0x33]);
  expect(parseColor('Bronze')).not.toBeNull();
  expect(parseSprite('pixels:oo:o=copper').errors).toEqual([]);
});

test('spriteSpec throws a SpriteError with the first problem', () => {
  expect(() => spriteSpec('sprite:allien')).toThrow(SpriteError);
  expect(() => spriteSpec('sprite:allien')).toThrow(/Did you mean "alien"/);
});

test('writePreset writes only what differs from the preset, and reads back the same', () => {
  for (const name of PRESET_NAMES) expect(writePreset(presetDefaults(name))).toBe(`sprite:${name}`);
  const looks = ['sprite:alien:color=orange,seed=7', 'sprite:knight:color=navy,color2=gold,size=5', 'sprite:ship:outline=none,flip=x,speed=0',
    'sprite:slime:color=#12ab34,outline=white,shade=0.2,detail=0.9'];
  for (const look of looks) {
    const text = writePreset(preset(look));
    expect(preset(text)).toEqual(preset(look));
  }
  expect(writePreset(preset('sprite:alien:color=orange,seed=7'))).toBe('sprite:alien:color=orange,seed=7');
  // the automatic outline follows the colour; the old one is now a chosen outline
  const orange = parseColor('orange')!;
  expect(writePreset({ ...presetDefaults('alien'), color: orange, outline: autoOutline(orange) })).toBe('sprite:alien:color=orange');
  expect(writePreset({ ...presetDefaults('alien'), color: orange })).toMatch(/^sprite:alien:color=orange,outline=#/);
});

test('colorText: a CSS name when there is one, else #rrggbb', () => {
  expect(colorText([255, 0, 0])).toBe('red');
  expect(colorText([18, 171, 52])).toBe('#12ab34');
});

test('colours written as a last row are read as the colours (live qwen), with a warning', () => {
  const r = parseSprite('pixels:..rr..|.rrrr.|..oo..|color=r=red,o=orange');
  expect(r.errors).toEqual([]);
  expect(r.warnings).toEqual(['The colours go after a colon, not in a row: "pixels:.rr.|rrrr:r=red" (read as that).']);
  expect((r.spec as PixelsSpec).h).toBe(3);
  expect(parseSprite('pixels:rr|qq:colors=q=gold').errors).toEqual([]);
  expect(parseSprite('pixels:rr|qq|q=gold,size=4').spec).toMatchObject({ size: 4, h: 2 });
});

test('mirror=x: the rows are the left half, mirrored to the right; a short row is padded towards the edge', () => {
  const s = pixels('pixels:.r|rk|r:mirror=x');
  expect([s.w, s.h]).toEqual([4, 3]);
  const red = parseColor('#e43b44'), black = parseColor('#181425');
  expect(s.frames[0][1]).toEqual([red, black, black, red]);
  expect(s.frames[0][2]).toEqual([null, red, red, null]);
  expect(parseSprite('pixels:.r|rk|r:mirror=x').warnings[0]).toMatch(/empty pixels on the left/);
  expect(pixels("pixels:rk:mirror=y").frames[0]).toEqual([[red, black], [red, black]]);
  expect(pixels('pixels:rk:mirror=xy')).toMatchObject({ w: 4, h: 2 });
  expect(pixels('pixels:rk:mirror=true').w).toBe(4);
  expect(parseSprite(`pixels:${'r'.repeat(40)}:mirror=x`).errors[0]).toMatch(/mirrored pixels are 80 x 1/);
});

test('mirror on a preset flips it, as before; clean is for pixels looks only', () => {
  expect(preset('sprite:car:mirror=x').flip).toBe('x');
  expect(parseSprite('sprite:car:clean=true').errors[0]).toMatch(/clean is for pixels looks/);
});

test('a pixels look takes shade and clean', () => {
  expect(pixels('pixels:rr:shade=0.5,clean=true')).toMatchObject({ shade: 0.5, clean: true });
  expect(pixels('pixels:rr')).toMatchObject({ shade: 0, clean: false });
  expect(parseSprite('pixels:rr:clean=maybe').errors[0]).toMatch(/clean needs true or false/);
});
