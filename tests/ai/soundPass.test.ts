import { expect, test, vi } from 'vitest';
import { buildDesignPassRequest, mergeDesigned } from '../../src/ai/soundPrompt';
import { designSoundsPass, soundsSnapshot, soundsToDesign } from '../../src/ai/soundPass';
import { IdeState } from '../../src/ide/ideState';
import { addControlsCmd, setPropertyCmd } from '../../src/model/commands';
import { newControl } from '../../src/model/controls';

function withSfx(lines: string[]) {
  const ide = new IdeState();
  const form = ide.project.forms[0];
  const sfx = newControl(form, 'SoundFX', { left: 0, top: 0 }, null);
  sfx.props.Sounds = lines;
  ide.stack.execute(addControlsCmd(form.id, [sfx]));
  return { ide, form, sfx };
}

test('only the new or changed sounds are designed, music kept apart', () => {
  const { ide, form, sfx } = withSfx(['coin|coin']);
  const before = soundsSnapshot(ide.project);
  ide.stack.execute(setPropertyCmd(form.id, sfx.id, 'Sounds', ['coin|coin', 'jump|jump', 'theme|song:arcade']));
  const t = soundsToDesign(before, ide.project);
  expect(t).toHaveLength(1);
  expect(t[0].sounds).toEqual([{ name: 'jump', recipe: 'jump', music: false }, { name: 'theme', recipe: 'song:arcade', music: true }]);
  const req = buildDesignPassRequest('A platform game', t[0].sounds);
  expect(req[0].content).toMatch(/SOUND EFFECTS[\s\S]*MUSIC/);
  expect(req[1].content).toMatch(/- theme \(music\), now: song:arcade/);
});

test('mergeDesigned keeps names and kinds', () => {
  const m = mergeDesigned(['Jump|jump', 'theme|song:calm', 'hit|hit'], [
    { name: 'jump', recipe: 'jump:pitch=1.4', warnings: [] }, { name: 'theme', recipe: 'notes:T100 CDEC', warnings: [] },
    { name: 'hit', recipe: 'notes:T100 C', warnings: [] }]);   // music for an effect: left out
  expect(m.lines).toEqual(['Jump|jump:pitch=1.4', 'theme|notes:T100 CDEC', 'hit|hit']);
  expect(m.changed).toEqual(['Jump', 'theme']);
});

test('designSoundsPass asks in the window and applies one undo step', async () => {
  const { ide, form, sfx } = withSfx([]);
  const before = soundsSnapshot(ide.project);
  ide.stack.execute(setPropertyCmd(form.id, sfx.id, 'Sounds', ['jump|jump', 'theme|song:arcade']));
  const aiChat = vi.fn(async () => '[{"name":"jump","recipe":"jump:pitch=1.3"},{"name":"theme","notes":"T120 L8 CEGE"}]');
  const win = { wait: async (_m: string, start: (o: object, ui: object) => Promise<string>) => ({ kind: 'reply', text: await start({ signal: new AbortController().signal }, { setLabel() {} }) }) };
  const said = await designSoundsPass(ide, { aiChat } as never, { model: 'm', baseUrl: 'u', apiKey: '', thinking: 'medium', maxTokens: 65536 } as never, win as never, before, 'A game');
  expect(said).toBe('The Sound Designer designed 2 sounds: jump, theme.');
  expect(form.controls.find(c => c.id === sfx.id)!.props.Sounds).toEqual(['jump|jump:pitch=1.3', 'theme|notes:T120 L8 CEGE']);
  ide.stack.undo();
  expect(form.controls.find(c => c.id === sfx.id)!.props.Sounds).toEqual(['jump|jump', 'theme|song:arcade']);
});

test('soundLogLines: music with its voices, length and warnings; effects with their recipe; what was left out', async () => {
  const { soundLogLines } = await import('../../src/ai/soundPrompt');
  expect(soundLogLines([{ name: 'theme', recipe: 'notes:T120 L8 CDEF & O2 C', warnings: [] }, { name: 'hit', recipe: 'hit', warnings: [] }], ['"x": bad'])).toEqual([
    '  theme (2 voices, 1.0 s, 5 notes) [warnings: Voice 2 is 0.50 s shorter than the longest; make every voice the same number of bars so the music loops well.]: notes:T120 L8 CDEF & O2 C',
    '  hit: hit', '  left out: "x": bad']);
});
