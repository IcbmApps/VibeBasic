// @vitest-environment jsdom
// Ask AI on a GameView form: the answer is run in a copy of the game, with the request's keys held, before it is shown; what does
// not work goes back to the model.
import { afterEach, beforeAll, expect, test, vi } from 'vitest';
import { askAi } from '../../src/ai/askDialog';
import { registerAiOptionsTab } from '../../src/ai/optionsTab';
import { lastPower } from '../../src/ai/requestDialog';
import type { Backend } from '../../src/backend/backend';
import { IdeState } from '../../src/ide/ideState';
import { newControl, newForm, newProject } from '../../src/model/controls';

beforeAll(() => registerAiOptionsTab({ loadSettings: async () => null, saveSettings: async () => {}, aiListModels: async () => [] } as any));
afterEach(() => { document.body.innerHTML = ''; lastPower.effort = 'normal'; });

const code = (tick: string[]) => [
  'Option Explicit',
  'Dim player As Sprite',
  'Private Sub Form_Load()',
  '    Set player = Game1.AddSprite("player", "box:32:white", 400, 560)',
  'End Sub',
  'Private Sub Game1_Tick(ByVal DeltaTime As Single)',
  ...tick,
  'End Sub',
].join('\n');
const STILL = code(['    player.VX = 0']);
const STEERS = code(['    player.VX = 0', '    If Game1.KeyDown(vbKeyRight) Then player.VX = 250', '    If Game1.KeyDown(vbKeyLeft) Then player.VX = -250']);

function setup() {
  const p = newProject();
  p.forms = [newForm('Form1', STILL)];
  p.startupForm = 'Form1';
  const g = newControl(p.forms[0], 'GameView', { left: 0, top: 0, width: 9600, height: 7200 }, null);
  g.name = 'Game1';
  p.forms[0].controls.push(g);
  const s = new IdeState(p);
  const f = p.forms[0];
  s.setActiveView({ kind: 'code', itemId: f.id });
  const w = { getSource: () => f.code, getCursorLine: () => 7, applyChange: vi.fn((a: number, b: number, t: string) => { f.code = f.code.slice(0, a) + t + f.code.slice(b); }) };
  return { s, f, w };
}
const backend = (...answers: string[]) => {
  let i = 0;
  return {
    loadSettings: async () => ({ baseUrl: 'http://x/v1', model: 'm', apiKey: '' }),
    saveSettings: async () => {}, aiListModels: async () => [],
    aiChat: vi.fn(async () => `\`\`\`vb\n${answers[Math.min(i++, answers.length - 1)]}\n\`\`\``),
  } as unknown as Backend & { aiChat: ReturnType<typeof vi.fn> };
};
const btn = (label: string) => [...document.querySelectorAll<HTMLButtonElement>('.dlg98 button')].find(b => b.textContent === label);
const text = () => [...document.querySelectorAll('.dlg98')].map(d => d.textContent).join('|');
const wait = { timeout: 10000 };
async function ask(prompt: string) {
  await vi.waitFor(() => expect(btn('Ask AI')).toBeTruthy());
  (document.querySelector('.ai-prompt') as HTMLTextAreaElement).value = prompt;
  btn('Ask AI')!.click();
}
const request = (b: { aiChat: ReturnType<typeof vi.fn> }, n: number) => (b.aiChat.mock.calls[n][3] as { content: string }[]).map(m => m.content).join('\n');

test('an answer whose arrow keys move nothing goes back to the model; the fixed one is shown with what the game did', async () => {
  const { s, f, w } = setup();
  const b = backend(code(['    player.VX = 0', "    ' keys come later"]), STEERS);
  const p = askAi(s, b, { codeWindowFor: () => w as any });
  await ask('Move the player left and right with the arrow keys.');
  await vi.waitFor(() => expect(text()).toContain('AI Suggestion'), wait);
  expect(b.aiChat).toHaveBeenCalledTimes(2);
  const again = request(b, 1);
  expect(again).toContain('When VibeBasic ran a copy of the game with your change (Form1.Game1):');
  expect(again).toContain('Holding Right for 0.6 s moved no sprite right.');
  expect(text()).toContain('VibeBasic ran the game with this change:');
  expect(text()).toMatch(/player at [\d.]+, 560 moved right/);
  btn('OK')!.click();
  await p;
  expect(f.code).toContain('vbKeyRight');
}, 30000);

test('a run-time error the game had before the answer is not held against it; Quick runs no check', async () => {
  const ERRS = code(['    Dim a(2) As Long', '    a(5) = 1']);
  let { s, f, w } = setup();
  f.code = ERRS;
  let b = backend(ERRS.replace('a(5) = 1', "a(5) = 1 ' a note"));
  let p = askAi(s, b, { codeWindowFor: () => w as any });
  await ask('Add a comment to the Tick');
  await vi.waitFor(() => expect(text()).toContain('AI Suggestion'), wait);
  expect(b.aiChat).toHaveBeenCalledTimes(1);
  btn('Cancel')!.click();
  await p;

  lastPower.effort = 'quick';
  ({ s, w } = setup());
  b = backend(STILL);
  p = askAi(s, b, { codeWindowFor: () => w as any });
  await ask('Move the player with the arrow keys.');
  await vi.waitFor(() => expect(text()).toContain('AI Suggestion'), wait);
  expect(b.aiChat).toHaveBeenCalledTimes(1);
  expect(text()).not.toContain('VibeBasic ran the game');
  btn('Cancel')!.click();
  await p;
}, 30000);
