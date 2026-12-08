// The project's named sounds and music (audio/library.ts), their commands and the project file.
import { expect, test } from 'vitest';
import { namedSound, projectEffects, projectMusic, soundNameProblem, soundRef, validSounds } from '../../src/audio/library';
import { setSoundCmd, setSoundsCmd } from '../../src/model/commands';
import { newProject } from '../../src/model/controls';
import { parseProject, serializeProject } from '../../src/model/serialize';
import { spriteNameProblem } from '../../src/sprite/library';

test('"@name" names a project sound, not case-sensitive', () => {
  expect(soundRef(' @boom ')).toBe('boom');
  expect(soundRef('boom')).toBeNull();
  expect(soundRef('@1x')).toBeNull();
  expect(namedSound({ Boom: 'explosion' }, 'boom')).toBe('explosion');
});

test('music and sound effects are told apart by their text', () => {
  const p = { sounds: { theme: 'song:rock', boom: 'explosion', tune: 'notes:CDE', coin: 'coin' } };
  expect(projectEffects(p).map(([n]) => n)).toEqual(['boom', 'coin']);
  expect(projectMusic(p).map(([n]) => n)).toEqual(['theme', 'tune']);
});

test('sounds and sprites share one name space', () => {
  const p = { sounds: { boom: 'explosion' }, sprites: { player: 'hero' } };
  expect(soundNameProblem(p, 'player')).toContain('sprite named @player');
  expect(soundNameProblem(p, 'Boom')).toContain('already has a sound');
  expect(soundNameProblem(p, 'boom', 'boom')).toBeNull();
  expect(soundNameProblem(p, '1up')).toContain('starts with a letter');
  expect(spriteNameProblem(p.sprites, 'boom', undefined, p.sounds)).toContain('sound named @boom');
});

test('setSoundCmd saves, renames and removes, and undoes', () => {
  const p = newProject();
  setSoundCmd('boom', 'explosion').do(p);
  expect(p.sounds).toEqual({ boom: 'explosion' });
  const rename = setSoundCmd('bang', 'explosion', 'BOOM');
  rename.do(p);
  expect(p.sounds).toEqual({ bang: 'explosion' });
  rename.undo(p);
  expect(p.sounds).toEqual({ boom: 'explosion' });
  setSoundCmd('boom', null).do(p);
  expect(p.sounds).toBeUndefined();
  const all = setSoundsCmd({ a: 'coin' });
  all.do(p); expect(p.sounds).toEqual({ a: 'coin' });
  all.undo(p); expect(p.sounds).toBeUndefined();
});

test('the project file keeps the well-formed sounds', () => {
  expect(validSounds({ boom: 'explosion', '1x': 'coin', empty: ' ', Boom: 'jump', n: 3 })).toEqual({ boom: 'explosion' });
  const p = newProject();
  p.sounds = { theme: 'song:calm' };
  expect(parseProject(serializeProject(p)).sounds).toEqual({ theme: 'song:calm' });
  delete p.sounds;
  expect(parseProject(serializeProject(p)).sounds).toBeUndefined();
});
