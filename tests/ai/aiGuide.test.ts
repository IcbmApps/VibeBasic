// @vitest-environment jsdom
// Get Started with AI: the pages a user walks through, and what each branch saves.
import { afterEach, expect, test, vi } from 'vitest';
import { runAiGuide, TRY_IT_DESCRIPTION } from '../../src/ai/aiGuide';
import { loadAiSettings } from '../../src/ai/settings';
import { BrowserBackend } from '../../src/backend/browserBackend';
import type { AiModel } from '../../src/ai/types';

afterEach(() => { document.body.replaceChildren(); vi.restoreAllMocks(); });

const flush = async (n = 6) => { for (let i = 0; i < n; i++) await new Promise(r => setTimeout(r, 0)); };
const buttons = () => [...document.querySelectorAll<HTMLButtonElement>('.dlg98 button')].filter(b => !b.hidden);
const press = async (label: string | RegExp) => {
  const b = buttons().find(x => (typeof label === 'string' ? x.textContent === label : label.test(x.textContent ?? '')));
  if (!b) throw new Error(`no button ${label}; have: ${buttons().map(x => x.textContent).join(' | ')}`);
  b.click();
  await flush();
};
const title = () => document.querySelector('.aig-title')?.textContent ?? '';
const choose = async (text: RegExp) => {
  const label = [...document.querySelectorAll('.aig label')].find(l => text.test(l.textContent ?? ''))!;
  label.querySelector<HTMLInputElement>('input')!.click();
};
const type = (selector: string, value: string) => {
  const el = document.querySelector<HTMLInputElement | HTMLSelectElement>(selector)!;
  el.value = value;
  el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
};

function backend(models: AiModel[] | Error = [], initial?: unknown) {
  const b = new BrowserBackend();
  const store = new Map<string, unknown>(initial ? [['ai', initial]] : []);
  vi.spyOn(b, 'loadSettings').mockImplementation(async k => (store.get(k) ?? null) as never);
  vi.spyOn(b, 'saveSettings').mockImplementation(async (k, v) => { store.set(k, v); });
  vi.spyOn(b, 'aiListModels').mockImplementation(async () => { if (models instanceof Error) throw models; return models; });
  vi.spyOn(b, 'aiChat').mockResolvedValue('OK' as never);
  const open = vi.spyOn(b, 'openUrl').mockResolvedValue();
  return { b, open };
}

test('cloud branch saves the service URL, key and listed model', async () => {
  const { b } = backend([{ id: 'deepseek-chat' }]);
  const done = runAiGuide(document, b);
  await choose(/cloud AI service/);
  await press('Next >');
  type('.aig-service', 'DeepSeek');
  type('.aig-key', 'sk-test');
  await press('Next >');
  expect(title()).toMatch(/Connect/);
  expect(document.querySelector('.aig-found')?.textContent).toMatch(/1 model/);
  await press('Next >');
  expect(title()).toMatch(/ready/i);
  expect(await loadAiSettings(b)).toMatchObject({ baseUrl: 'https://api.deepseek.com/v1', apiKey: 'sk-test', model: 'deepseek-chat' });
  await press('Finish');
  expect(await done).toBe('done');
});

test('cloud branch saves a typed model when /models fails', async () => {
  const { b } = backend(new Error('HTTP 404'));
  const done = runAiGuide(document, b);
  await choose(/cloud AI service/);
  await press('Next >');
  type('.aig-service', 'Groq');
  type('.aig-key', 'gsk');
  await press('Next >');
  expect(document.querySelector('.aig-found')?.textContent).toMatch(/HTTP 404/);
  type('.aig-model input', 'llama-3.3-70b');
  await press('Next >');
  expect(await loadAiSettings(b)).toMatchObject({ baseUrl: 'https://api.groq.com/openai/v1', model: 'llama-3.3-70b' });
  await press('Finish');
  await done;
});

test('Connect preselects a Qwen 4 model', async () => {
  const { b } = backend([{ id: 'llama3' }, { id: 'qwen4:35b-a3b' }]);
  const done = runAiGuide(document, b);
  await choose(/cloud AI service/);
  await press('Next >');
  type('.aig-service', 'Other');
  type('.aig-url', 'http://box:11434/v1');
  await press('Next >');
  expect(document.querySelector<HTMLInputElement>('.aig-model input')!.value).toBe('qwen4:35b-a3b');
  await press('Cancel');
  expect(await done).toBe('cancel');
});

test('Connect asks before replacing a working setup', async () => {
  const { b } = backend([{ id: 'new' }], { baseUrl: 'http://old/v1', model: 'old', apiKey: '', thinking: 'medium' });
  const done = runAiGuide(document, b);
  await choose(/cloud AI service/);
  await press('Next >');
  type('.aig-service', 'Other');
  type('.aig-url', 'http://box:8000/v1');
  await press('Next >');
  await press('Next >');
  expect(document.body.textContent).toMatch(/Replace your current AI setup\? It is kept as a preset\./);
  await press('Yes');
  const s = await loadAiSettings(b);
  expect(s.model).toBe('new');
  expect(s.presets?.map(p => p.name)).toEqual(['old (previous)']);
  await press('Finish');
  await done;
});

test('no-local page opens the download links in the browser', async () => {
  const { b, open } = backend();
  const done = runAiGuide(document, b);
  await choose(/don't have local AI/);
  await press('Next >');
  [...document.querySelectorAll<HTMLAnchorElement>('.aig a')].find(a => /ollama\.com/.test(a.textContent ?? ''))!.click();
  expect(open).toHaveBeenCalledWith('https://ollama.com');
  expect(document.querySelector('.aig')?.textContent).toMatch(/Qwen 4/);
  await press('Cancel');
  await done;
});

test("It's running now leads to the local branch", async () => {
  const { b } = backend();
  const done = runAiGuide(document, b);
  await choose(/don't have local AI/);
  await press('Next >');
  await press(/It's running now/);
  expect(title()).toMatch(/Find your AI server/);
  await press('Cancel');
  await done;
});

test('Try it now resolves tryIt, and the Pong description is ready', async () => {
  const { b } = backend([{ id: 'm' }]);
  const done = runAiGuide(document, b);
  await choose(/cloud AI service/);
  await press('Next >');
  type('.aig-service', 'Other');
  type('.aig-url', 'http://box:8000/v1');
  await press('Next >');
  await press('Next >');
  await press(/Try it now/);
  expect(await done).toBe('tryIt');
  expect(TRY_IT_DESCRIPTION).toMatch(/^A Pong game/);
});
