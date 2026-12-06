// @vitest-environment jsdom
import { afterEach, expect, test } from 'vitest';
import { newProblems, playComplaint, playGame, playKeys } from '../../src/ai/gamePlay';
import type { Backend } from '../../src/backend/backend';
import { newControl, newForm, newProject } from '../../src/model/controls';
import type { Project } from '../../src/model/types';

afterEach(() => { document.body.innerHTML = ''; });

const game = (code: string[]): Project => {
  const p = newProject();
  p.forms = [newForm('Form1', ['Option Explicit', ...code].join('\n'))];
  p.startupForm = 'Form1';
  const g = newControl(p.forms[0], 'GameView', { left: 0, top: 0, width: 9600, height: 7200 }, null);
  g.name = 'Game1';
  p.forms[0].controls.push(g);
  return p;
};
const backend = {} as Backend;
const fast = { formName: 'Form1', warmupMs: 200, holdMs: 250 };
const ARROWS = 'Move the rocket left and right with the arrow keys.';

const steering = (tick: string[]) => game([
  'Dim player As Sprite',
  'Private Sub Form_Load()',
  '    Game1.ScreenWidth = 800: Game1.ScreenHeight = 600',
  '    Set player = Game1.AddSprite("player", "box:32:white", 400, 560)',
  '    Game1.AddSprite "rock", "circle:12:gray", 100, 50',
  'End Sub',
  'Private Sub Game1_Tick(ByVal DeltaTime As Single)',
  ...tick,
  'End Sub',
]);

test('the keys come from the request: the directions it names, arrows or WASD, none without keys', () => {
  expect(playKeys(ARROWS).map(k => `${k.dir}:${k.key}`)).toEqual(['right:Right', 'left:Left']);
  expect(playKeys('Use the arrow keys to steer').map(k => k.dir)).toEqual(['right', 'left']);
  expect(playKeys('move with WASD').map(k => k.key)).toEqual(['D', 'A']);
  expect(playKeys('the up and down arrow keys move the paddle').map(k => k.dir)).toEqual(['up', 'down']);
  expect(playKeys('flytt med piltastene venstre og høyre').map(k => k.dir)).toEqual(['right', 'left']);
  expect(playKeys('make the rocks red')).toEqual([]);
});

test('a game whose arrow keys move the player passes, and says what moved', async () => {
  const r = await playGame(steering([
    '    player.VX = 0',
    '    If Game1.KeyDown(vbKeyLeft) Then player.VX = -250',
    '    If Game1.KeyDown(vbKeyRight) Then player.VX = 250',
  ]), backend, document, ARROWS, fast);
  expect(r!.problems).toEqual([]);
  expect(r!.lines[0]).toMatch(/^After 0.2 s: 2 sprites: player at 400, 560; rock at 100, 50\.$/);
  expect(r!.lines[1]).toMatch(/^Held Right for 0.25 s: player at [\d.]+, 560 moved right\.$/);
  expect(r!.lines[2]).toMatch(/moved left\.$/);
}, 15000);

test('keys that move nothing are a problem, with the way to read them', async () => {
  const r = await playGame(steering(["    ' TODO keys"]), backend, document, ARROWS, fast);
  expect(r!.problems.map(p => p.key)).toEqual(['key|right', 'key|left']);
  expect(r!.problems[0].text).toContain('If Game1.KeyDown(vbKeyRight) Then player.VX = 250');
  expect(r!.problems[1].text).toContain('player.VX = -250');
  const text = playComplaint(r!, r!.problems);
  expect(text).toContain('When VibeBasic ran a copy of the game with your change (Form1.Game1):');
  expect(text).toContain('- Held Right for 0.25 s: no sprite moved right');
}, 15000);

test('steering in Form_KeyDown counts too', async () => {
  const p = steering([]);
  p.forms[0].code += '\nPrivate Sub Form_KeyDown(KeyCode As Integer, Shift As Integer)\n    If KeyCode = vbKeyRight Then player.X = player.X + 40\n    If KeyCode = vbKeyLeft Then player.X = player.X - 40\nEnd Sub';
  const r = await playGame(p, backend, document, ARROWS, fast);
  expect(r!.problems).toEqual([]);
}, 15000);

test('a sprite never Set stops the game with error 91, and an empty game is a problem', async () => {
  const broken = game([
    'Dim player As Sprite',
    'Private Sub Game1_Tick(ByVal DeltaTime As Single)',
    '    player.VX = 0',
    'End Sub',
  ]);
  const r = await playGame(broken, backend, document, ARROWS, fast);
  expect(r!.problems).toHaveLength(1);
  expect(r!.problems[0].text).toMatch(/run-time error 91 .* in Game1_Tick, line 4\./);

  const empty = await playGame(game(['Private Sub Game1_Tick(ByVal DeltaTime As Single)', 'End Sub']), backend, document, ARROWS, fast);
  expect(empty!.problems.map(p => p.key)).toEqual(['empty']);
  // no keys asked and nothing added in Form_Load: a game that waits for a click may well start empty
  const clicks = await playGame(game(['Private Sub Game1_Tick(ByVal DeltaTime As Single)', 'End Sub']), backend, document, 'put a star where I click', fast);
  expect(clicks!.problems).toEqual([]);
}, 15000);

test('a run-time error the game already had is left out unless the request is about an error; keys always count', () => {
  const r = { game: 'Form1.Game1', lines: [], problems: [{ key: 'error|9|game1_tick', text: 'a' }, { key: 'key|left', text: 'b' }] };
  const before = { ...r };
  expect(newProblems(r, before, 'make the rocks red').map(p => p.key)).toEqual(['key|left']);
  expect(newProblems(r, before, 'fix the error in the Tick')).toHaveLength(2);
  expect(newProblems(r, null, 'make the rocks red')).toHaveLength(2);
});
