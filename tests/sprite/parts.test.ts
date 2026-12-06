import { expect, test } from 'vitest';
import { parseSprite, partsAccent, spriteSpec, writePreset, type PresetSpec } from '../../src/sprite/recipe';
import { generateSprite } from '../../src/sprite/generate';
import { ANIMAL_PARTS, PERSON_PARTS } from '../../src/sprite/parts';
import { parseColor } from '../../src/sprite/colors';

const preset = (text: string) => spriteSpec(text) as PresetSpec;

test('an animal or person names its parts; the rest take their defaults', () => {
  const s = preset('sprite:animal:ears=floppy,color=sienna');
  expect(s.parts).toEqual({ ...Object.fromEntries(Object.entries(ANIMAL_PARTS).map(([k, w]) => [k, w[0]])), ears: 'floppy' });
  expect(preset('sprite:person').parts.hat).toBe('none');
  expect(preset('sprite:alien').parts).toEqual({});
});

test('parts are read the way a small model writes them', () => {
  expect(preset('sprite:animal:Ear=Pointy,wing=true,HORNS=1,legs=four,pattern=spotted,tail=curled').parts)
    .toMatchObject({ ears: 'pointy', wings: 'yes', horns: 'yes', legs: '4', markings: 'spots', tail: 'curly' });
  // a word of a part as the key, with yes
  expect(preset('sprite:person:robe=yes,staff=yes,crown=true').parts).toMatchObject({ clothes: 'robe', item: 'staff', hat: 'crown' });
  expect(preset('sprite:person:hat=wizard,weapon=sword,hair=bald').parts).toMatchObject({ hat: 'pointy', item: 'sword', hair: 'none' });
  expect(preset('sprite:animal:ears=no,tail=none').parts).toMatchObject({ ears: 'none', tail: 'none' });
});

test('a wrong part word or part names the words', () => {
  expect(parseSprite('sprite:animal:ears=spikey').errors[0]).toBe('ears=spikey is not a ears word: pointy, round, long, floppy, none.');
  expect(parseSprite('sprite:person:hat=pointyy').errors[0]).toMatch(/Did you mean "pointy"\?/);
  expect(parseSprite('sprite:animal:fins=yes').errors[0]).toMatch(/Unknown sprite setting "fins".*Parts: body \(round\|long\|small\|tall\)/);
  expect(parseSprite('sprite:alien:ears=pointy').errors[0]).toMatch(/Unknown sprite setting "ears"/);
});

test('the accent of a parts preset is its colour, lighter, until it is set', () => {
  expect(preset('sprite:animal:color=pink').color2).toEqual(partsAccent(parseColor('pink')!));
  expect(preset('sprite:animal:color=pink,color2=black').color2).toEqual([0, 0, 0]);
});

test('writePreset keeps the parts that differ from the defaults', () => {
  for (const look of ['sprite:animal:ears=floppy,tail=long,color=sienna', 'sprite:person:hat=pointy,beard=yes,clothes=robe,item=staff,color=purple', 'sprite:animal']) {
    expect(writePreset(preset(look))).toBe(look);
  }
  expect(writePreset(preset('sprite:animal:color=pink,color2=black'))).toBe('sprite:animal:color=pink,color2=black');
});

test('every part word draws a sprite inside 64 x 64, with walk frames of the same size', () => {
  for (const [name, defs] of [['animal', ANIMAL_PARTS], ['person', PERSON_PARTS]] as const) {
    for (const [part, words] of Object.entries(defs)) for (const w of words) {
      const s = generateSprite(`sprite:${name}:${part}=${w}`);
      expect(s.frames, `${name} ${part}=${w}`).toBe(4);
      expect(s.w * s.h, `${name} ${part}=${w}`).toBeGreaterThan(0);
      expect(Math.max(s.w, s.h)).toBeLessThanOrEqual(64);
      expect(s.anims.walk).toBeDefined();
    }
  }
  // parts change the pixels
  const px = (look: string) => Array.from(generateSprite(look).rgba).join(',');
  expect(px('sprite:animal:wings=yes')).not.toBe(px('sprite:animal'));
  expect(px('sprite:person:item=staff')).not.toBe(px('sprite:person'));
});
