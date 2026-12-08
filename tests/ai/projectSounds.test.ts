// What the AI is told about the project's sounds and music, and how its answers are checked against them.
import { expect, test } from 'vitest';
import { buildFormRequest, soundsText } from '../../src/ai/context';
import { soundProblems } from '../../src/ai/soundCheck';
import { SOUND_INSTRUCTION, SOUND_NOTES } from '../../src/ai/soundNotes';
import { SPRITE_INSTRUCTION } from '../../src/ai/spriteNotes';
import { newControl, newProject } from '../../src/model/controls';

const all = (m: { content: string }[]) => m.map(x => x.content).join('\n');

test('the project\'s sounds and music are listed with how to play them; music without its notes', () => {
  const p = newProject();
  expect(soundsText(p)).toBe('');
  p.sounds = { boom: 'explosion:length=1', theme: 'notes:T120 Ipiano CDEF & Idrums K4 S4 K4 S4', menu: 'song:calm' };
  const t = soundsText(p);
  expect(t).toContain('- @boom: explosion:length=1');
  expect(t).toContain('- @theme: music, 2 voices, 2.0 s (piano, drums)');
  expect(t).toContain('- @menu: the ready-made song calm');
  expect(t).toContain('Sfx1.PlayNotes "@name", 40, True');
  expect(t).toContain('before making new sounds');
  expect(t).not.toContain('CDEF');
});

test('a project with sounds gets them and the SoundFX notes, even before a form has a SoundFX', () => {
  const p = newProject();
  expect(all(buildFormRequest(p, p.forms[0].id, 'a game'))).not.toContain('SoundFX notes:');
  p.sounds = { boom: 'explosion' };
  const req = all(buildFormRequest(p, p.forms[0].id, 'a game'));
  expect(req).toContain('Project sounds:\n- @boom: explosion');
  expect(req).toContain('SoundFX notes:');
});

test('a SoundFX\'s Sounds are shown one quoted line each', () => {
  const p = newProject();
  const c = newControl(p.forms[0], 'SoundFX', { left: 0, top: 0 }, null);
  c.props.Sounds = ['coin|coin', 'boom|explosion:length=1'];
  p.forms[0].controls.push(c);
  expect(all(buildFormRequest(p, p.forms[0].id, 'x'))).toContain('Sounds=["coin|coin", "boom|explosion:length=1"]');
});

test('the notes and instructions teach "@name" and to use what the project has first', () => {
  expect(SOUND_NOTES).toContain('Sfx1.Play "@boom"');
  expect(SOUND_INSTRUCTION).toContain('come first where they fit');
  expect(SPRITE_INSTRUCTION).toContain('come first where they fit');
});

test('an unknown "@name" in an answer is a problem that names the nearest project sound', () => {
  const p = newProject();
  const f = p.forms[0];
  const c = newControl(f, 'SoundFX', { left: 0, top: 0 }, null);
  c.props.Sounds = ['hit|@boom', 'miss|@bom'];
  f.controls.push(c);
  const sounds = { boom: 'explosion', theme: 'song:rock' };
  const code = 'Sfx1.Play "@boom"\nSfx1.Play "@boon"\nSfx1.PlayNotes "@theme", 40, True\nSfx1.PlayNotes "@them"\nSfx1.Define "z", "@boom"';
  const problems = soundProblems(f, code, code, sounds);
  expect(problems).toHaveLength(3);
  expect(problems[0]).toMatch(/^Sfx1\.Sounds line "miss\|@bom": There is no sound named @bom.*Did you mean "@boom"/);
  expect(problems.some(x => x.startsWith('Sfx1.Play "@boon"') && x.includes('"@boom"'))).toBe(true);
  expect(problems.some(x => x.startsWith('Sfx1.PlayNotes "@them"') && x.includes('"@theme"'))).toBe(true);
  expect(soundProblems(f, 'Sfx1.Play "@" & n', undefined, sounds).filter(x => x.includes('Play'))).toEqual([]);   // named at run time
});
