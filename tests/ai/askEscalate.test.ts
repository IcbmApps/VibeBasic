// @vitest-environment jsdom
// A request asked a third time goes out at Effort Thorough and with Options' "Model for hard problems".
import { afterEach, expect, test, vi } from 'vitest';
import { aiLogEntries, clearAiLog } from '../../src/ai/aiLog';
import { askAi } from '../../src/ai/askDialog';
import { rememberAnswer } from '../../src/ai/askMemory';
import { buildAiTab } from '../../src/ai/optionsTab';
import { lastPower, showRequestDialog } from '../../src/ai/requestDialog';
import { loadAiSettings, saveAiSettings } from '../../src/ai/settings';
import type { Backend } from '../../src/backend/backend';
import { IdeState } from '../../src/ide/ideState';
import { newProject } from '../../src/model/controls';
import type { AiNote } from '../../src/model/types';

afterEach(() => { document.body.innerHTML = ''; lastPower.effort = 'normal'; lastPower.thinking = ''; lastPower.maxTokens = ''; clearAiLog(); });

const note = (request: string): AiNote => ({ time: '2026-12-06T08:00:00.000Z', itemId: 'f1', request, changed: ['PickWorldX'] });
const TWO = [note('unit selection is broken'), note('unit selection still broken')];
const effortSel = () => document.querySelector('.ai-effort') as HTMLSelectElement;
const label = (text: string) => [...document.querySelectorAll('label')].find(l => l.textContent === text);
const checkbox = (text: string) => document.getElementById(label(text)!.htmlFor) as HTMLInputElement;
const ask = () => [...document.querySelectorAll<HTMLButtonElement>('.dlg98 button')].find(b => b.textContent === 'Ask AI')!.click();
const type = (text: string) => {
  const box = document.querySelector('.ai-prompt') as HTMLTextAreaElement;
  box.value = text; box.dispatchEvent(new Event('input'));
};
const dialog = (o: { hardModel?: string; earlier?: (t: string) => AiNote[] } = {}) => showRequestDialog(document, {
  itemName: 'Form1', form: newProject().forms[0], codeMode: true, model: 'deepseek-flash', hardModel: o.hardModel, vision: true,
  formPictureDefault: false, backend: {} as any, renderFormPicture: async () => null,
  earlierFor: o.earlier ?? (t => (/unit/.test(t) ? TWO : /once/.test(t) ? TWO.slice(0, 1) : [])),
});

test('asked twice before: Thorough and the hard model, for this request only', async () => {
  const p = dialog({ hardModel: 'deepseek-pro' });
  const hard = checkbox('Use deepseek-pro (model for hard problems)');
  expect(hard.checked).toBe(false);
  expect(effortSel().value).toBe('normal');
  type('asked once');
  expect(effortSel().value).toBe('normal');
  expect(hard.checked).toBe(false);
  type('unit selection does not work');
  expect(effortSel().value).toBe('thorough');
  expect(hard.checked).toBe(true);
  expect(document.querySelector('.ai-escalate-note')!.textContent).toBe('Asked 2 times before, so this request uses Effort Thorough and deepseek-pro.');
  // typing something else takes it back
  type('add a menu');
  expect(effortSel().value).toBe('normal');
  expect(hard.checked).toBe(false);
  type('unit selection does not work');
  ask();
  expect(await p).toMatchObject({ effort: 'thorough', model: 'deepseek-pro' });
  expect(lastPower.effort).toBe('normal');
});

test('what the user picks wins', async () => {
  const p = dialog({ hardModel: 'deepseek-pro' });
  type('unit selection does not work');
  const hard = checkbox('Use deepseek-pro (model for hard problems)');
  hard.checked = false; hard.dispatchEvent(new Event('change'));
  effortSel().value = 'quick'; effortSel().dispatchEvent(new Event('change'));
  expect(document.querySelector('.ai-escalate-note')!.textContent).toBe('Asked 2 times before. A higher Effort or a stronger model may help.');
  type('unit selection still does not work');
  expect(effortSel().value).toBe('quick');
  expect(hard.checked).toBe(false);
  ask();
  const r = await p;
  expect(r?.effort).toBe('quick');
  expect(r?.model).toBeUndefined();
  expect(lastPower.effort).toBe('quick');
});

test('without a hard model only the Effort goes up; Maximum stays; the same model is not offered', async () => {
  let p = dialog();
  expect(label('Use  (model for hard problems)')!.parentElement!.style.display).toBe('none');
  type('unit selection');
  expect(effortSel().value).toBe('thorough');
  expect(document.querySelector('.ai-escalate-note')!.textContent).toBe('Asked 2 times before, so this request uses Effort Thorough.');
  ask();
  expect((await p)?.model).toBeUndefined();

  lastPower.effort = 'max';
  p = dialog({ hardModel: 'DeepSeek-Flash' });
  type('unit selection');
  expect(effortSel().value).toBe('max');
  ask();
  expect((await p)?.model).toBeUndefined();
});

test('the model for hard problems is kept in the settings and set in Options', async () => {
  const store = new Map<string, unknown>();
  const b = { loadSettings: async <T>(k: string) => (store.get(k) as T) ?? null, saveSettings: async (k: string, v: unknown) => { store.set(k, v); },
    aiListModels: async () => [{ id: 'deepseek-flash' }, { id: 'deepseek-pro' }] };
  await saveAiSettings(b, { ...(await loadAiSettings(b)), hardModel: '  deepseek-pro ' });
  expect((store.get('ai') as any).hardModel).toBe('deepseek-pro');
  expect((await loadAiSettings(b)).hardModel).toBe('deepseek-pro');
  store.set('ai', { ...(store.get('ai') as object), hardModel: '  ' });
  expect('hardModel' in await loadAiSettings(b)).toBe(false);

  const tab = buildAiTab(b, document); document.body.append(tab.content);
  await new Promise(r => setTimeout(r, 0));
  expect(tab.content.textContent).toContain('Model for hard problems:');
  tab.controls.hardModel.setValue('deepseek-pro');
  await tab.apply();
  expect((store.get('ai') as any).hardModel).toBe('deepseek-pro');
  tab.controls.hardModel.setValue('');
  await tab.apply();
  expect('hardModel' in (store.get('ai') as object)).toBe(false);
});

test('Ask AI sends the request to the hard model and logs its Effort', async () => {
  const s = new IdeState(newProject());
  const f = s.project.forms[0];
  f.code = 'Private Sub Form_Click()\nEnd Sub';
  s.setActiveView({ kind: 'code', itemId: f.id });
  rememberAnswer(s.project, f.id, 'clicking the form does not beep', ['Form_Click']);
  rememberAnswer(s.project, f.id, 'clicking the form still does not beep', ['Form_Click']);
  const w = { src: f.code, getSource: () => w.src, getCursorLine: () => 1, applyChange: vi.fn() };
  const b = {
    loadSettings: async () => ({ baseUrl: 'http://x/v1', apiKey: '', model: 'small', hardModel: 'big', contextTokens: 8192, vision: false }),
    saveSettings: async () => {}, aiListModels: async () => [],
    aiChat: vi.fn(async () => '```vb\nPrivate Sub Form_Click()\n    Beep\nEnd Sub\n```'),
  } as unknown as Backend & { aiChat: ReturnType<typeof vi.fn> };
  const p = askAi(s, b, { codeWindowFor: () => w as any });
  await vi.waitFor(() => expect(document.querySelector('.ai-prompt')).toBeTruthy());
  type('the form does not beep when clicked');
  expect(effortSel().value).toBe('thorough');
  ask();
  await vi.waitFor(() => expect(b.aiChat).toHaveBeenCalled());
  const cancel = () => [...document.querySelectorAll<HTMLButtonElement>('.dlg98 button')].find(x => x.textContent === 'Cancel');
  await vi.waitFor(() => expect(cancel()).toBeTruthy());
  cancel()!.click();
  await p;
  expect(b.aiChat.mock.calls[0][2]).toBe('big');
  expect(aiLogEntries().at(-1)).toMatchObject({ model: 'big', effort: 'thorough' });
  expect(aiLogEntries().at(-1)!.sent).toContain('Effort: thorough');
});
