// @vitest-environment jsdom
// Ask AI's Debug mode: the dialog's Mode choice (preselected for a bug report), the request's find-the-cause-first block,
// the earlier attempts for any bug report, and the game probe whatever words the request uses.
import { afterEach, beforeAll, expect, test, vi } from 'vitest';
import { askAi } from '../../src/ai/askDialog';
import { earlierAttempts } from '../../src/ai/askMemory';
import { debugText, isBugReport, MAX_STEPS_CHARS } from '../../src/ai/debugMode';
import { registerAiOptionsTab } from '../../src/ai/optionsTab';
import { lastPower, showRequestDialog } from '../../src/ai/requestDialog';
import type { Backend } from '../../src/backend/backend';
import { IdeState } from '../../src/ide/ideState';
import { newControl, newForm, newProject } from '../../src/model/controls';
import type { AiNote } from '../../src/model/types';

beforeAll(() => registerAiOptionsTab({ loadSettings: async () => null, saveSettings: async () => {}, aiListModels: async () => [] } as any));
afterEach(() => { document.body.innerHTML = ''; lastPower.effort = 'normal'; lastPower.mode = 'change'; vi.restoreAllMocks(); });

const btn = (label: string) => [...document.querySelectorAll<HTMLButtonElement>('.dlg98 button')].find(b => b.textContent === label);
const box = () => document.querySelector('.ai-prompt') as HTMLTextAreaElement;
const mode = () => document.querySelector('.ai-mode') as HTMLSelectElement;
const debugBox = () => document.querySelector('.ai-debug') as HTMLFieldSetElement;
const type = (text: string) => { box().value = text; box().dispatchEvent(new Event('input')); };
const pick = (value: string) => { mode().value = value; mode().dispatchEvent(new Event('change')); };

function withGame(code = 'Option Explicit') {
  const p = newProject();
  p.forms = [newForm('Form1', code)];
  p.startupForm = 'Form1';
  const g = newControl(p.forms[0], 'GameView', { left: 0, top: 0, width: 9600, height: 7200 }, null);
  g.name = 'Game1';
  p.forms[0].controls.push(g);
  return p;
}
const dialog = (o: { form?: ReturnType<typeof withGame>['forms'][number] | null; earlierFor?: (t: string, d?: boolean) => AiNote[] } = {}) => showRequestDialog(document, {
  itemName: 'Form1', form: o.form ?? null, codeMode: true, procName: 'Form_Load', vision: false, formPictureDefault: false,
  backend: {} as any, renderFormPicture: async () => null, earlierFor: o.earlierFor });

test('isBugReport knows bug words in English and Norwegian, not a plain change', () => {
  for (const t of ['The total is wrong', 'clicking does not work', 'Programmet krasjer', 'valg av enheter fungerer ikke', 'it still selects nothing'])
    expect(isBugReport(t), t).toBe(true);
  for (const t of ['Add a Save button', 'Lag et nytt menyvalg for utskrift', 'Make the form blue']) expect(isBugReport(t), t).toBe(false);
});

test('debugText asks for the cause first, names the report only when there is one, and cuts long steps', () => {
  const t = debugText();
  expect(t).toMatch(/^This is a bug report\. Before you change any code:/);
  expect(t).toContain('at most three short lines');
  expect(t).toContain('Comments in the code may be wrong');
  expect(t).not.toContain('ran the program');
  expect(t).not.toContain('steps to reproduce');
  expect(debugText({ report: true })).toContain('what happened when VibeBasic ran the program');
  expect(debugText({ steps: '  click Add\r\nclick Add  ' })).toContain("The user's steps to reproduce it:\nclick Add\nclick Add");
  const long = debugText({ steps: 'x'.repeat(MAX_STEPS_CHARS * 2) });
  expect(long.split('\n').pop()!.length).toBe(MAX_STEPS_CHARS);
});

test('Debug mode is preselected while the request reads as a bug report, until the user picks a mode', async () => {
  const p = dialog();
  expect(mode().value).toBe('change');
  expect(debugBox().hidden).toBe(true);
  type('the total is wrong after two clicks');
  expect(mode().value).toBe('debug');
  expect(debugBox().hidden).toBe(false);
  type('add a Save button');
  expect(mode().value).toBe('change');
  pick('debug');
  type('add a Save button');
  expect(mode().value).toBe('debug');   // picked by the user: typing no longer changes it
  (document.querySelector('.ai-debug-steps') as HTMLTextAreaElement).value = 'click Add twice';
  (document.querySelector('.ai-debug-watch') as HTMLTextAreaElement).value = '  gTotal  ';
  btn('Ask AI')!.click();
  expect((await p)?.debug).toEqual({ run: true, steps: 'click Add twice', watch: 'gTotal', probeRounds: 2 });
  expect(lastPower.mode).toBe('debug');
});

test('a preselected Debug mode is for that request only; a Change request has no debug field', async () => {
  const p = dialog();
  type('it crashes on start');
  btn('Ask AI')!.click();
  expect((await p)?.debug).toEqual({ run: true, probeRounds: 2 });
  expect(lastPower.mode).toBe('change');
  const q = dialog();
  type('add a Save button');
  btn('Ask AI')!.click();
  expect((await q)?.debug).toBeUndefined();
});

test('the run choice is on by default and can be turned off', async () => {
  const form = withGame().forms[0];
  const p = dialog({ form });
  type('selection is broken');
  const run = debugBox().querySelector('input[type=checkbox]') as HTMLInputElement;
  expect((run.closest('label') ?? run.parentElement as HTMLElement).style.display).not.toBe('none');
  expect(run.checked).toBe(true);
  run.click();
  btn('Ask AI')!.click();
  expect((await p)?.debug).toEqual({ run: false, probeRounds: 2 });
});

test('Debug mode asks for the earlier attempts as a bug report', async () => {
  const earlierFor = vi.fn((_t: string, _d?: boolean) => [] as AiNote[]);
  const p = dialog({ earlierFor });
  type('add a button');
  expect(earlierFor).toHaveBeenLastCalledWith('add a button', false);
  pick('debug');
  expect(earlierFor).toHaveBeenLastCalledWith('add a button', true);
  btn('Cancel')!.click(); await p;
});

test('earlierAttempts: a bug report counts the latest note about the item, as "still" does', () => {
  const notes: AiNote[] = [{ time: '2026-12-01T00:00:00Z', itemId: 'f', request: 'make the units move faster', changed: ['Tick'] }];
  expect(earlierAttempts({ aiNotes: notes }, 'f', 'the score resets')).toEqual([]);
  expect(earlierAttempts({ aiNotes: notes }, 'f', 'the score resets', null, true)).toEqual(notes);
  expect(earlierAttempts({ aiNotes: notes }, 'other', 'the score resets', null, true)).toEqual([]);
});

// the whole flow: a request without mouse words still runs the game in Debug mode, and carries the block and the steps
const backend = () => ({
  loadSettings: async () => ({ baseUrl: 'http://x/v1', model: 'm', apiKey: '' }),
  saveSettings: async () => {}, aiListModels: async () => [],
  aiChat: vi.fn(async () => 'The score is never reset.\n```vb\nPrivate Sub Form_Load()\n    gScore = 0\nEnd Sub\n```'),
}) as unknown as Backend & { aiChat: ReturnType<typeof vi.fn> };
const sent = (b: { aiChat: ReturnType<typeof vi.fn> }) => (b.aiChat.mock.calls[0][3] as { content: string }[]);

function ide(p: ReturnType<typeof withGame>) {
  const s = new IdeState(p);
  const f = p.forms[0];
  s.setActiveView({ kind: 'code', itemId: f.id });
  const w = { getSource: () => f.code, getCursorLine: () => 3, applyChange: vi.fn((a: number, b: number, t: string) => { f.code = f.code.slice(0, a) + t + f.code.slice(b); }) };
  return { s, w };
}
const code = ['Option Explicit', 'Private gScore As Long', 'Private Sub Form_Load()', '    gScore = 5', 'End Sub'].join('\n');

test('a Debug request runs the game without mouse words and sends the find-the-cause block, not in the system prompt', async () => {
  const { s, w } = ide(withGame(code));
  const b = backend();
  const p = askAi(s, b, { codeWindowFor: () => w as any });
  await vi.waitFor(() => expect(btn('Ask AI')).toBeTruthy());
  type('the score is wrong at the start');
  (document.querySelector('.ai-debug-steps') as HTMLTextAreaElement).value = 'start the game';
  btn('Ask AI')!.click();
  await vi.waitFor(() => expect(b.aiChat).toHaveBeenCalled(), { timeout: 8000 });
  const msgs = sent(b);
  const user = msgs[msgs.length - 1].content;
  expect(user).toContain('This is a bug report. Before you change any code:');
  expect(user).toContain("The user's steps to reproduce it:\nstart the game");
  expect(user).toContain('its report is in this message');
  expect(user).toContain('What happened when VibeBasic ran a copy of the game');
  expect(msgs[0].content).not.toContain('bug report');
  // the cause before the code block is shown in the preview
  await vi.waitFor(() => expect(document.body.textContent).toContain('The score is never reset.'), { timeout: 8000 });
  btn('Cancel')?.click();
  await p;
}, 15000);

test('the same request in Change mode, without mouse words, sends no block and runs nothing', async () => {
  const { s, w } = ide(withGame(code));
  const b = backend();
  const p = askAi(s, b, { codeWindowFor: () => w as any });
  await vi.waitFor(() => expect(btn('Ask AI')).toBeTruthy());
  type('the score is wrong at the start');
  pick('change');
  btn('Ask AI')!.click();
  await vi.waitFor(() => expect(b.aiChat).toHaveBeenCalled(), { timeout: 8000 });
  const user = sent(b).at(-1)!.content;
  expect(user).not.toContain('This is a bug report');
  expect(user).not.toContain('What happened when VibeBasic ran');
  // the answer is checked in a copy of the game first (gamePlay.ts): Cancel on the preview
  await vi.waitFor(() => expect(document.body.textContent).toContain('AI Suggestion'), { timeout: 8000 });
  btn('Cancel')!.click();
  await p;
}, 15000);

test('"Let the AI look first" follows the Effort until picked, is code mode only, and goes with the request', async () => {
  const p = dialog();
  type('the total is wrong');
  const probes = document.querySelector('.ai-probes') as HTMLSelectElement;
  const effort = document.querySelector('.ai-effort') as HTMLSelectElement;
  expect(probes.value).toBe('2');
  effort.value = 'thorough'; effort.dispatchEvent(new Event('change'));
  expect(probes.value).toBe('4');
  probes.value = '1'; probes.dispatchEvent(new Event('change'));
  effort.value = 'max'; effort.dispatchEvent(new Event('change'));
  expect(probes.value).toBe('1');
  btn('Ask AI')!.click();
  expect((await p)?.debug).toEqual({ run: true, probeRounds: 1 });

  const q = showRequestDialog(document, { itemName: 'Form1', form: null, codeMode: false, vision: false, formPictureDefault: false,
    backend: {} as any, renderFormPicture: async () => null });
  type('the total is wrong');
  expect((document.querySelector('.ai-probes-row') as HTMLElement).style.display).toBe('none');
  btn('Ask AI')!.click();
  expect((await q)?.debug).toEqual({ run: true });
});
