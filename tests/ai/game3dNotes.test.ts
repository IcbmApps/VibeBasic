import { expect, test } from 'vitest';
import { asks3dGame, buildFormRequest, GAME3D_NOTES } from '../../src/ai/context';
import { SPRITE_NOTES } from '../../src/ai/spriteNotes';
import { buildPlanRequest } from '../../src/ai/wizardPlan';
import { newControl, newProject } from '../../src/model/controls';

test('a request for a 3D game is told from other requests', () => {
  for (const t of ['Create a FPS game from the 3d game engine, medal of honor style', 'a first-person shooter', 'Create a game using the Game3DView',
    'Et 3D-spill der du kjører bil', 'A 3D racing game', '- Game3D1 (Game3DView): the world']) expect(asks3dGame(t), t).toBe(true);
  for (const t of ['A space shooter in pixel art', 'Draw a 3D chart of the sales', 'a snake game', 'Add a Save button']) expect(asks3dGame(t), t).toBe(false);
});

test('a 3D game request carries the Game3DView notes before the form has one, and sprites bring only the sprite notes', () => {
  const p = newProject();
  const id = p.forms[0].id;
  expect(buildFormRequest(p, id, 'x')[1].content).not.toContain('Game3DView notes:');
  const r = buildFormRequest(p, id, 'x', { game3d: true, game: true })[1].content;
  expect(r).toContain(`Game3DView notes:\n${GAME3D_NOTES}`);
  expect(r).toContain(`Sprite notes:\n${SPRITE_NOTES}`);
  expect(r).not.toContain('GameView notes:');
  // a 2D game with sprites still gets the GameView notes
  expect(buildFormRequest(p, id, 'x', { game: true })[1].content).toContain('GameView notes:');
  // a form that has a Game3DView gets its notes once, asked or not
  p.forms[0].controls.push(newControl(p.forms[0], 'Game3DView', { left: 0, top: 0, width: 4800, height: 3600 }, null));
  expect(buildFormRequest(p, id, 'x', { game3d: true })[1].content.split('Game3DView notes:')).toHaveLength(2);
});

test('the wizard plans a Game3DView for a 3D game', () => {
  const system = buildPlanRequest('A first-person shooter')[0].content as string;
  expect(system).toContain('gets one Game3DView, type "Game3DView", named Game3D1');
});

test('an output limit learnt from a server is kept for later sessions, the lowest one winning', async () => {
  const { learnOutputLimit, learnedOutputLimit, outputLimits, resetOutputLimits } = await import('../../src/ai/outputLimit');
  resetOutputLimits();
  learnOutputLimit('https://api.deepseek.com/v1|deepseek-flash', 393216);
  learnOutputLimit('https://api.deepseek.com/v1|deepseek-flash', 400000);
  expect(learnedOutputLimit('https://api.deepseek.com/v1|deepseek-flash')).toBe(393216);
  expect(outputLimits()).toEqual({ 'https://api.deepseek.com/v1|deepseek-flash': 393216 });
  resetOutputLimits();
});

test('the Game3DView notes tell of generated models, vary= and the new shapes', () => {
  for (const t of ['"gen:tree"', 'seed=', 'vary=', '"wedge:', '"capsule:', 'kind=pine/oak']) expect(GAME3D_NOTES).toContain(t);
});

test('the Game3DView notes list the model library by group, and the AI is told to use it', async () => {
  const { LIBRARY_NAMES } = await import('../../src/model/library3d');
  const { MODEL_INSTRUCTION } = await import('../../src/ai/modelNotes');
  for (const t of ['A library of 200 more models', 'FPS: pistol', 'Animals: dog', '"gen:turret"']) expect(GAME3D_NOTES).toContain(t);
  for (const n of LIBRARY_NAMES) expect(GAME3D_NOTES).toMatch(new RegExp(`[:,] ${n}[,;.]`));
  expect(MODEL_INSTRUCTION).toContain('"model:turret"');
});
