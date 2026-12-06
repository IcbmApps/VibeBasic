// @vitest-environment jsdom
// Ask AI about a GameView game's mouse: the request carries what a probe run saw, and after an applied answer the game is run again.
import { afterEach, beforeAll, expect, test, vi } from 'vitest';
import { askAi } from '../../src/ai/askDialog';
import { registerAiOptionsTab } from '../../src/ai/optionsTab';
import { lastPower } from '../../src/ai/requestDialog';
import type { Backend } from '../../src/backend/backend';
import { IdeState } from '../../src/ide/ideState';
import { newControl, newForm, newProject } from '../../src/model/controls';

beforeAll(() => registerAiOptionsTab({ loadSettings: async () => null, saveSettings: async () => {}, aiListModels: async () => [] } as any));
afterEach(() => { document.body.innerHTML = ''; lastPower.effort = 'normal'; });

const mouseUp = (tag: string, extra = '') => [
  'Private Sub Game1_MouseUp(Button As Integer, Shift As Integer, X As Single, Y As Single)',
  ...(extra ? [`    ${extra}`] : []),
  '    Dim s As Sprite',
  `    Set s = Game1.SpriteAt(X, Y, "${tag}")`,
  '    If s Is Nothing Then gMsg = "No unit there." Else gMsg = s.Name & " selected."',
  'End Sub',
].join('\n');

/** A game whose click looks for the wrong tag ("units"), so no unit is ever selected. */
function game() {
  const p = newProject();
  p.forms = [newForm('Form1', [
    'Option Explicit',
    'Private gMsg As String',
    'Private Sub Form_Load()',
    '    Dim u As Sprite',
    '    Set u = Game1.AddSprite("tank1", "box:16:green", 300, 240): u.Tag = "unit"',
    'End Sub',
    mouseUp('units'),
  ].join('\n'))];
  p.startupForm = 'Form1';
  const g = newControl(p.forms[0], 'GameView', { left: 0, top: 0, width: 9600, height: 7200 }, null);
  g.name = 'Game1';
  p.forms[0].controls.push(g);
  const s = new IdeState(p);
  const f = p.forms[0];
  s.setActiveView({ kind: 'code', itemId: f.id });
  // as the real code window: an applied change is the form's code at once
  const w = { getSource: () => f.code, getCursorLine: () => 8, applyChange: vi.fn((a: number, b: number, t: string) => { f.code = f.code.slice(0, a) + t + f.code.slice(b); }) };
  return { s, f, w };
}
/** `gate`: the answer comes once it resolves (to look at the waiting dialog meanwhile). */
const backend = (answer: string, gate?: Promise<void>) => ({
  loadSettings: async () => ({ baseUrl: 'http://x/v1', model: 'm', apiKey: '' }),
  saveSettings: async () => {}, aiListModels: async () => [],
  aiChat: vi.fn(async () => { await gate; return `\`\`\`vb\n${answer}\n\`\`\``; }),
}) as unknown as Backend & { aiChat: ReturnType<typeof vi.fn> };

const btn = (label: string) => [...document.querySelectorAll<HTMLButtonElement>('.dlg98 button')].find(b => b.textContent === label);
const text = () => [...document.querySelectorAll('.dlg98')].map(d => d.textContent).join('|');
const wait = { timeout: 8000 };
async function ask(prompt: string) {
  await vi.waitFor(() => expect(btn('Ask AI')).toBeTruthy());
  (document.querySelector('.ai-prompt') as HTMLTextAreaElement).value = prompt;
  btn('Ask AI')!.click();
}
const sent = (b: { aiChat: ReturnType<typeof vi.fn> }) => (b.aiChat.mock.calls[0][3] as { content: string }[]).map(m => m.content).join('\n');

test('the request says what a click did; a fix that changes nothing is reported after it is applied', async () => {
  const { s, f, w } = game();
  let release!: () => void;
  const b = backend(mouseUp('units', "' select the unit under the mouse"), new Promise<void>(r => { release = r; }));
  const p = askAi(s, b, { codeWindowFor: () => w as any });
  await ask('clicking a unit does not select it');
  // the probe runs in the AI's waiting dialog: the report is in its text box, then the request goes out
  await vi.waitFor(() => expect(b.aiChat).toHaveBeenCalled(), wait);
  await vi.waitFor(() => expect(document.querySelector('.ai-stream')!.textContent).toContain('Left click at screen (300, 240) on sprite "tank1"'));
  expect(document.querySelector('.ai-wait-label')!.textContent).toBe('Waiting for m...');
  expect(document.querySelectorAll('.dlg98').length).toBe(1);   // the Connecting dialog went when the waiting dialog came
  release();
  await vi.waitFor(() => expect(text()).toContain('AI Suggestion'), wait);
  const req = sent(b);
  expect(req).toContain('What happened when VibeBasic ran a copy of the game for a moment and used the mouse itself (Form1.Game1):');
  expect(req).toMatch(/Left click at screen \(300, 240\) on sprite "tank1" \(tag unit\) at world 300, 240:/);
  expect(req).toContain('gMsg "" -> "No unit there."');
  btn('OK')!.click();
  await vi.waitFor(() => expect(text()).toContain('the mouse did the same as before'), wait);
  await vi.waitFor(() => expect(text()).toContain('gMsg "" -> "No unit there."'));
  btn('OK')!.click();
  await p;
  expect(f.code).toContain("' select the unit under the mouse");
  expect(s.project.aiNotes?.at(-1)).toMatchObject({ request: 'clicking a unit does not select it', stillSame: true });
}, 20000);

test('Ask AI Again on that message opens Ask AI with the same request, listing the try that did not work', async () => {
  const { s, w } = game();
  const b = backend(mouseUp('units', "' select the unit under the mouse"));
  const p = askAi(s, b, { codeWindowFor: () => w as any });
  await ask('clicking a unit does not select it');
  await vi.waitFor(() => expect(text()).toContain('AI Suggestion'), wait);
  btn('OK')!.click();
  await vi.waitFor(() => expect(btn('Ask AI Again')).toBeTruthy(), wait);
  // the check and its result are in the AI's window, after the steps of the answer
  expect(document.querySelectorAll('.dlg98').length).toBe(1);
  expect(document.querySelector('.ai-wait .ai-wait-message')).toBeTruthy();
  await vi.waitFor(() => expect(document.querySelector('.ai-wait .ai-stream')!.textContent).toContain('Running the game again did the same as before:'));
  expect(btn('Cancel')!.hidden).toBe(true);
  const steps = [...document.querySelectorAll('.ai-wait .ai-step')].map(e => e.textContent);
  expect(steps.slice(0, 2)).toEqual(['✓Run the program first', '✓Write the answer']);
  expect(steps.at(-1)).toBe('✗Run the game again to check the fix – the mouse did the same as before');
  expect(text()).toContain('the mouse did the same as before (in the box below)');
  btn('Ask AI Again')!.click();
  await vi.waitFor(() => expect(btn('Ask AI')).toBeTruthy(), wait);
  expect((document.querySelector('.ai-prompt') as HTMLTextAreaElement).value).toBe('clicking a unit does not select it');
  const earlier = document.querySelector<HTMLElement>('.ai-earlier')!;
  expect(earlier.hidden).toBe(false);
  expect(earlier.textContent).toContain('clicking a unit does not select it');
  btn('Cancel')!.click();
  await p;
  expect(s.busy).toBe(false);
}, 20000);

test('a fix that works: no message; Quick and requests not about the mouse get no probe', async () => {
  let { s, f, w } = game();
  let b = backend(mouseUp('unit'));
  let p = askAi(s, b, { codeWindowFor: () => w as any });
  await ask('clicking a unit does not select it');
  await vi.waitFor(() => expect(text()).toContain('AI Suggestion'), wait);
  btn('OK')!.click();
  await p;
  expect(f.code).toContain('"unit")');
  expect(text()).not.toContain('the mouse did the same');
  expect(s.project.aiNotes?.at(-1)?.stillSame).toBeUndefined();

  ({ s, w } = game());
  b = backend(mouseUp('units'));
  p = askAi(s, b, { codeWindowFor: () => w as any });
  await ask('rename gMsg to gStatus');
  await vi.waitFor(() => expect(b.aiChat).toHaveBeenCalled(), wait);
  expect(sent(b)).not.toContain('What happened when VibeBasic ran');
  await vi.waitFor(() => expect(text()).toContain('AI Suggestion'), wait);
  btn('Cancel')!.click();
  await p;

  lastPower.effort = 'quick';
  ({ s, w } = game());
  b = backend(mouseUp('units'));
  p = askAi(s, b, { codeWindowFor: () => w as any });
  await ask('clicking a unit does not select it');
  await vi.waitFor(() => expect(b.aiChat).toHaveBeenCalled(), wait);
  expect(sent(b)).not.toContain('What happened when VibeBasic ran');
  await vi.waitFor(() => expect(text()).toContain('AI Suggestion'), wait);
  btn('Cancel')!.click();
  await p;
}, 20000);
