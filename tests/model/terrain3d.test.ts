import { expect, test } from 'vitest';
import { parseTerrain } from '../../src/model/terrain3d';

test('kind=flat is the flattest hills (a height given still counts)', () => {
  const t = parseTerrain('terrain:200x200:kind=flat,seed=42');
  expect(typeof t === 'object' && [t.kind, t.height]).toEqual(['hills', 0.5]);
  const u = parseTerrain('terrain:200x200:kind=plains,height=2,seed=1');
  expect(typeof u === 'object' && [u.kind, u.height]).toEqual(['hills', 2]);
});

test('texture aliases: road is asphalt, brick is bricks; unknown words stay unknown', async () => {
  const { isTextureName, makeTexture } = await import('../../src/model/textures3d');
  expect(isTextureName('road') && isTextureName('Brick:gray') && !isTextureName('banana')).toBe(true);
  expect(makeTexture('road')!.rgba).toEqual(makeTexture('asphalt')!.rgba);
});
