// @vitest-environment jsdom
// Get Started with AI at the first start: once, without an AI model; then the New Project dialog, or the AI Wizard on Pong.
import { afterEach, expect, test, vi } from 'vitest';
import { shouldOpenAiGuide, TRY_IT_DESCRIPTION } from '../../src/ai/aiGuide';
import { BrowserBackend } from '../../src/backend/browserBackend';
import { startIde } from '../../src/ide/main';

afterEach(() => { document.body.innerHTML = ''; vi.restoreAllMocks(); });

const titles = () => [...document.querySelectorAll('.dlg98 .title-bar-text')].map(t => t.textContent);
const press = (label: string | RegExp) => {
  const b = [...document.querySelectorAll<HTMLButtonElement>('.dlg98 button')].filter(x => !x.hidden)
    .find(x => (typeof label === 'string' ? x.textContent === label : label.test(x.textContent ?? '')));
  if (!b) throw new Error(`no button ${label}`);
  b.click();
};

function start(settings: Record<string, unknown> = {}) {
  const be = new BrowserBackend();
  const store = new Map<string, unknown>(Object.entries(settings));
  vi.spyOn(be, 'loadSettings').mockImplementation(async k => (store.get(k) ?? null) as never);
  vi.spyOn(be, 'saveSettings').mockImplementation(async (k, v) => { store.set(k, v); });
  vi.spyOn(be, 'aiListModels').mockResolvedValue([{ id: 'm' }]);
  vi.spyOn(be, 'aiChat').mockResolvedValue('OK' as never);
  const root = document.createElement('div');
  document.body.appendChild(root);
  const ide = startIde(be, root, { prompt: true });
  return { ide, store };
}

test('shouldOpenAiGuide is true only without a model and before the guide was shown', () => {
  expect(shouldOpenAiGuide({ aiGuideShown: false }, { model: '' })).toBe(true);
  expect(shouldOpenAiGuide({ aiGuideShown: true }, { model: '' })).toBe(false);
  expect(shouldOpenAiGuide({ aiGuideShown: false }, { model: 'qwen4:35b-a3b' })).toBe(false);
});

test('cancelling the first-run guide saves the flag and still shows the New Project dialog', async () => {
  const { store } = start();
  await vi.waitFor(() => expect(titles()).toContain('Get Started with AI'));
  expect(store.get('ide')).toMatchObject({ aiGuideShown: true });
  press('Cancel');
  await vi.waitFor(() => expect(titles()).toContain('New Project'));
});

test('a set-up AI skips the guide', async () => {
  start({ ai: { baseUrl: 'http://x/v1', model: 'm', apiKey: '', thinking: 'medium' } });
  await vi.waitFor(() => expect(titles()).toContain('New Project'));
  expect(titles()).not.toContain('Get Started with AI');
});

test('Try it now opens the AI Wizard with the Pong description', async () => {
  start();
  await vi.waitFor(() => expect(titles()).toContain('Get Started with AI'));
  [...document.querySelectorAll<HTMLInputElement>('.aig input[type=radio]')][2].click();   // cloud
  press('Next >');
  await vi.waitFor(() => expect(document.querySelector('.aig-service')).not.toBeNull());
  const service = document.querySelector<HTMLSelectElement>('.aig-service')!;
  service.value = 'Other'; service.dispatchEvent(new Event('change'));
  document.querySelector<HTMLInputElement>('.aig-url')!.value = 'http://box:8000/v1';
  press('Next >');
  await vi.waitFor(() => expect(document.querySelector('.aig-found')?.textContent).toMatch(/Connected/));
  press('Next >');
  await vi.waitFor(() => expect(document.querySelector('.aig-title')?.textContent).toMatch(/ready/));
  press(/Try it now/);
  await vi.waitFor(() => expect(document.querySelector<HTMLTextAreaElement>('.aiw-desc')?.value).toBe(TRY_IT_DESCRIPTION));
  expect(titles()).not.toContain('New Project');
  // the AI Wizard cancelled: the New Project dialog the start would have shown
  press('Cancel');
  await vi.waitFor(() => expect(titles()).toContain('New Project'));
});
