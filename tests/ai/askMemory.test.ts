// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { askAi } from '../../src/ai/askDialog';
import { earlierAttempts, earlierAttemptsText, MAX_AI_NOTES, rememberAnswer, rewriteText, topicWords } from '../../src/ai/askMemory';
import { CODE_SYSTEM_PROMPT } from '../../src/ai/prompts';
import { showRequestDialog } from '../../src/ai/requestDialog';
import type { Backend } from '../../src/backend/backend';
import { IdeState } from '../../src/ide/ideState';
import { newProject } from '../../src/model/controls';
import { parseProject, serializeProject } from '../../src/model/serialize';
import type { Project } from '../../src/model/types';

afterEach(() => { document.body.innerHTML = ''; });

const T0 = new Date('2026-12-06T08:00:00Z');
function rts(): Project {
  const p = newProject();
  rememberAnswer(p, 'f1', 'Unit selection does not work, clicking a unit says No unit there', ['PickWorldX', 'GameView1_MouseUp'], T0);
  rememberAnswer(p, 'f1', 'Make the tanks faster', ['UpdateUnits'], T0);
  rememberAnswer(p, 'm1', 'unit selection in the module', ['Pick'], T0);
  return p;
}

test('an applied answer leaves a short note; the project keeps the last ones', () => {
  const p = newProject();
  rememberAnswer(p, 'f1', `  fix   the\nselection ${'x'.repeat(400)}`, ['A', 'A', 'B'], T0);
  expect(p.aiNotes![0]).toMatchObject({ time: T0.toISOString(), itemId: 'f1', changed: ['A', 'B'] });
  expect(p.aiNotes![0].request).toMatch(/^fix the selection x+\.\.\.$/);
  expect(p.aiNotes![0].request.length).toBe(300);
  rememberAnswer(p, 'f1', '   ', []);
  for (let i = 0; i < MAX_AI_NOTES + 5; i++) rememberAnswer(p, 'f1', `request ${i}`, []);
  expect(p.aiNotes).toHaveLength(MAX_AI_NOTES);
  expect(p.aiNotes!.at(-1)!.request).toBe(`request ${MAX_AI_NOTES + 4}`);
});

test('topic words leave out small words, in English and Norwegian', () => {
  expect([...topicWords('Why does the unit selection still not work?')]).toEqual(['unit', 'select']);
  expect([...topicWords('kan du fikse at enhetene ikke kan velges')]).toEqual(['enhetene', 'velg']);
  expect([...topicWords('the units and tanks, selecting and selected')]).toEqual(['unit', 'tank', 'select']);
});

test('a request about the same thing finds the earlier attempts on the same form', () => {
  const p = rts();
  expect(earlierAttempts(p, 'f1', 'unit selection is still broken').map(n => n.request)).toEqual([
    'Unit selection does not work, clicking a unit says No unit there',
    'Make the tanks faster',   // "still" with nothing else alike: the latest answer on the form
  ]);
  expect(earlierAttempts(p, 'f1', 'selecting a unit with a click: no unit there').map(n => n.changed)).toEqual([['PickWorldX', 'GameView1_MouseUp']]);
  // "still" in the procedure an earlier answer changed
  expect(earlierAttempts(p, 'f1', 'it still does nothing', 'GameView1_MouseUp').map(n => n.changed[0])).toEqual(['PickWorldX', 'UpdateUnits']);
  // another request, another form, no notes, an empty request: nothing
  expect(earlierAttempts(p, 'f1', 'Add a minimap in the corner')).toEqual([]);
  expect(earlierAttempts(p, 'f2', 'unit selection does not work')).toEqual([]);
  expect(earlierAttempts(newProject(), 'f1', 'unit selection still broken')).toEqual([]);
  expect(earlierAttempts(p, 'f1', '  ')).toEqual([]);
});

test('Norwegian "fortsatt" and "ikke lenger" count as asking again', () => {
  const p = rts();
  expect(earlierAttempts(p, 'f1', 'det fungerer ikke lenger')).toHaveLength(1);
  expect(earlierAttempts(p, 'f1', 'fortsatt samme feil')).toHaveLength(1);
  expect(earlierAttempts(p, 'f1', 'legg til en meny')).toEqual([]);
});

test('at most three earlier attempts, the latest', () => {
  const p = newProject();
  for (let i = 1; i <= 5; i++) rememberAnswer(p, 'f1', `unit selection attempt ${i}`, [`P${i}`]);
  expect(earlierAttempts(p, 'f1', 'unit selection').map(n => n.changed[0])).toEqual(['P3', 'P4', 'P5']);
});

test('what the request says about earlier attempts and a rewrite', () => {
  const [n] = rts().aiNotes!;
  expect(earlierAttemptsText([])).toBe('');
  expect(earlierAttemptsText([n])).toBe([
    'Earlier requests about this. Their answers were applied, and the user is asking again, so they did not fix the problem:',
    '1. "Unit selection does not work, clicking a unit says No unit there" (changed PickWorldX, GameView1_MouseUp)',
    'Do not repeat those fixes. Find the assumption they were based on and check it against the code and the notes you are given; it is probably wrong. Remove or correct comments from those fixes that turn out to be wrong.',
  ].join('\n'));
  expect(rewriteText([n])).toMatch(/^Rewrite the code for this cleanly instead of patching it \(PickWorldX, GameView1_MouseUp and what they call\): /);
});

test('the code prompt says comments may be wrong', () => {
  expect(CODE_SYSTEM_PROMPT).toContain('5. Comments in the code may be wrong, especially notes left by earlier fixes.');
});

test('the notes are saved with the project, bad ones are dropped, and a made app has none', () => {
  const p = rts();
  const back = parseProject(serializeProject(p));
  expect(back.aiNotes).toEqual(p.aiNotes);
  const raw = JSON.parse(serializeProject(p));
  raw.aiNotes = [{ time: 1 }, ...raw.aiNotes.slice(0, 1), 'x'];
  expect(parseProject(JSON.stringify(raw)).aiNotes).toHaveLength(1);
  raw.aiNotes = [{ time: 1 }];
  expect('aiNotes' in parseProject(JSON.stringify(raw))).toBe(false);
  expect(serializeProject({ ...p, aiNotes: undefined })).not.toContain('aiNotes');
});

const notes = rts().aiNotes!;
const dialog = (earlierFor = vi.fn((t: string) => (/select/i.test(t) ? notes.slice(0, 1) : [])), text = '') => {
  const p = showRequestDialog(document, { itemName: 'Form1', form: newProject().forms[0], codeMode: true, procName: 'GameView1_MouseUp',
    vision: true, formPictureDefault: false, backend: {} as any, renderFormPicture: async () => null, earlierFor });
  const box = document.querySelector('.ai-prompt') as HTMLTextAreaElement;
  if (text) { box.value = text; box.dispatchEvent(new Event('input')); }
  return { p, box };
};
const ask = () => [...document.querySelectorAll<HTMLButtonElement>('.dlg98 button')].find(b => b.textContent === 'Ask AI')!.click();
const checkbox = (label: string) => document.getElementById([...document.querySelectorAll('label')].find(l => l.textContent === label)!.htmlFor) as HTMLInputElement;

test('the Ask AI dialog shows the earlier attempts as the request is typed, and sends them unless unticked', async () => {
  const { p, box } = dialog();
  const section = document.querySelector('.ai-earlier') as HTMLFieldSetElement;
  expect(section.hidden).toBe(true);
  box.value = 'unit selection still broken'; box.dispatchEvent(new Event('input'));
  expect(section.hidden).toBe(false);
  expect(section.querySelector('li')!.textContent).toContain('Unit selection does not work, clicking a unit says No unit there');
  expect(section.querySelector('li')!.title).toBe('Changed PickWorldX, GameView1_MouseUp');
  expect(checkbox('Tell the AI that these did not work').checked).toBe(true);
  expect(checkbox('Rewrite this cleanly instead of patching it').checked).toBe(false);
  checkbox('Rewrite this cleanly instead of patching it').checked = true;
  ask();
  expect(await p).toMatchObject({ earlier: notes.slice(0, 1), rewrite: true });

  const again = dialog(undefined, 'selection again');
  checkbox('Tell the AI that these did not work').checked = false;
  ask();
  const r = await again.p;
  expect(r?.earlier).toBeUndefined();
  expect(r?.rewrite).toBeUndefined();

  const other = dialog(undefined, 'add a menu');
  expect((document.querySelector('.ai-earlier') as HTMLFieldSetElement).hidden).toBe(true);
  ask();
  expect((await other.p)?.earlier).toBeUndefined();
});

test('Ask AI tells the model what was tried, and remembers the answer it applies', async () => {
  const s = new IdeState(newProject());
  const f = s.project.forms[0];
  f.code = 'Private Sub Form_Click()\nEnd Sub';
  s.setActiveView({ kind: 'code', itemId: f.id });
  rememberAnswer(s.project, f.id, 'clicking the form does not beep', ['Form_Click'], T0);
  const w = { src: f.code, getSource: () => w.src, getCursorLine: () => 1, applyChange: vi.fn((a: number, b: number, t: string) => { w.src = w.src.slice(0, a) + t + w.src.slice(b); }) };
  const b = {
    loadSettings: async () => ({ baseUrl: 'http://x/v1', apiKey: '', model: 'm' }), saveSettings: async () => {}, aiListModels: async () => [],
    aiChat: vi.fn(async () => '```vb\nPrivate Sub Form_Click()\n    Beep\nEnd Sub\n```'),
  } as unknown as Backend & { aiChat: ReturnType<typeof vi.fn> };
  const p = askAi(s, b, { codeWindowFor: () => w as any });
  await vi.waitFor(() => expect(document.querySelector('.ai-prompt')).toBeTruthy());
  const box = document.querySelector('.ai-prompt') as HTMLTextAreaElement;
  box.value = 'the form still does not beep when clicked'; box.dispatchEvent(new Event('input'));
  checkbox('Rewrite this cleanly instead of patching it').checked = true;
  ask();
  const btn = (l: string) => [...document.querySelectorAll<HTMLButtonElement>('.dlg98 button')].find(x => x.textContent === l);
  await vi.waitFor(() => expect(btn('Apply') ?? btn('OK')).toBeTruthy(), { timeout: 5000 });
  (btn('Apply') ?? btn('OK'))!.click();
  await p;
  const sent = b.aiChat.mock.calls[0][3].at(-1).content as string;
  expect(sent).toContain('Earlier requests about this.');
  expect(sent).toContain('1. "clicking the form does not beep" (changed Form_Click)');
  expect(sent).toContain('Rewrite the code for this cleanly instead of patching it (Form_Click and what they call)');
  expect(w.src).toContain('Beep');
  expect(s.project.aiNotes!.map(n => [n.request, n.changed])).toEqual([
    ['clicking the form does not beep', ['Form_Click']],
    ['the form still does not beep when clicked', ['Form_Click']],
  ]);
});
