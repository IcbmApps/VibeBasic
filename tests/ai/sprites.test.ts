import { expect, test } from 'vitest';
import { buildCodeRequest, buildFormRequest, GAME_EXAMPLE, GAME_NOTES } from '../../src/ai/context';
import { requestInstructions, type AskRequest } from '../../src/ai/requestDialog';
import { SPRITE_INSTRUCTION, SPRITE_NOTES } from '../../src/ai/spriteNotes';
import { defaultChoices, WIZARD_OPTIONS, wizardPrompt } from '../../src/ai/wizardDialog';
import { newControl, newProject } from '../../src/model/controls';
import { PRESET_NAMES } from '../../src/sprite/presets';
import { KEYS, parseSprite } from '../../src/sprite/recipe';

const looks = (text: string) => [...text.matchAll(/"((?:sprite|pixels):[^"]+)"/g)].map(m => m[1]);

test('the sprite notes name every preset and setting, every example look is valid, and they fit a small context', () => {
  for (const n of PRESET_NAMES) expect(SPRITE_NOTES).toContain(`${n} (`);
  for (const k of KEYS.filter(k => !k.onlyPixels && !['shade', 'detail'].includes(k.key))) expect(SPRITE_NOTES).toContain(`${k.key} (`);   // shade and detail: fine-tuning, left out for the budget
  const all = [...looks(SPRITE_NOTES), ...looks(SPRITE_INSTRUCTION), ...looks(GAME_NOTES)];
  expect(all.length).toBeGreaterThan(8);
  for (const look of all) expect(parseSprite(look).errors, look).toEqual([]);
  expect(SPRITE_NOTES).toContain('hero, knight, robot, ghost, slime, alien, bat, fish, animal, person also have s.Animate "walk"');
  expect(SPRITE_NOTES.length / 3.5).toBeLessThan(1100);   // 900 before the parts and the mirrored grid
});

test('the GameView notes hold the sprite notes, and the example game uses sprite looks', () => {
  expect(GAME_NOTES).toContain(SPRITE_NOTES);
  expect(looks(GAME_EXAMPLE)).toEqual(['sprite:hero', 'sprite:coin', 'sprite:spark']);
  expect(GAME_EXAMPLE).toContain('player.Animate "walk"');
});

test('the notes go with a GameView project, or a request that asks for pixel-art sprites; the system prompt does not grow', () => {
  const plain = newProject();
  const id = plain.forms[0].id;
  const plainRequest = buildFormRequest(plain, id, 'x');
  expect(plainRequest[1].content).not.toContain('GameView notes:');
  expect(plainRequest[1].content).not.toContain('sprite:');
  expect(plainRequest[0].content).not.toContain('sprite:');
  expect(buildCodeRequest(plain, id, 1, 'x')[0].content).not.toContain('sprite:');
  expect(buildFormRequest(plain, id, 'x', { game: true })[1].content).toContain(`GameView notes:\n${GAME_NOTES}`);
  expect(buildCodeRequest(plain, id, 1, 'x', { game: true })[1].content).toContain('GameView notes:');
  const f = plain.forms[0];
  f.controls.push(newControl(f, 'GameView', { left: 0, top: 0 }, null));
  expect(buildFormRequest(plain, id, 'x')[1].content.split('GameView notes:')).toHaveLength(2);
  expect(buildFormRequest(plain, id, 'x', { game: true })[1].content.split('GameView notes:')).toHaveLength(2);   // once
});

test('Ask AI\'s sprites box and the wizard option add the instruction', () => {
  const r: AskRequest = { prompt: 'x', scope: 'form', formPicture: null, references: [], minimal: false, preserveLayout: false, explain: false, effort: 'normal' };
  expect(requestInstructions(r)).not.toContain(SPRITE_INSTRUCTION);
  expect(requestInstructions({ ...r, sprites: true })).toContain(SPRITE_INSTRUCTION);
  expect(WIZARD_OPTIONS.find(o => o.id === 'sprites')).toMatchObject({ label: 'Pixel-art sprites', on: false, instruction: SPRITE_INSTRUCTION });
  const c = { ...defaultChoices(), description: 'A snake game' };
  expect(wizardPrompt(c)).not.toContain(SPRITE_INSTRUCTION);
  expect(wizardPrompt({ ...c, checked: new Set([...c.checked, 'sprites']) })).toContain(SPRITE_INSTRUCTION);
});
