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
  label.parentElement!.querySelector<HTMLInputElement>('input')!.click();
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

test('Connect asks before replacing a setup whose only change is a new API key', async () => {
  const { b } = backend([{ id: 'deepseek-chat' }], { baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat', apiKey: 'old-key', thinking: 'medium' });
  const done = runAiGuide(document, b);
  await choose(/cloud AI service/);
  await press('Next >');
  type('.aig-service', 'DeepSeek');
  type('.aig-key', 'new-key');
  await press('Next >');
  await press('Next >');
  expect(document.body.textContent).toMatch(/Replace your current AI setup\?/);
  await press('Yes');
  const s = await loadAiSettings(b);
  expect(s.apiKey).toBe('new-key');
  expect(s.presets?.map(p => [p.name, p.apiKey])).toEqual([['deepseek-chat (previous)', 'old-key']]);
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
  const { b } = backend(new Error('Failed to fetch'));   // nothing on this computer: the address page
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

// ---- The local branch: this computer, the LAN and Tailscale (desktop), an address (browser) ----

const LAN = { interface: 'en0', address: '192.168.1.20', network: '192.168.1.0/24', prefix: 24, hostCount: 254, note: '' };
const PEER = { interface: 'Tailscale: r9700', address: '100.106.183.31', network: '100.106.183.31/32', prefix: 32, hostCount: 1, note: 'known peer' };
const server = (host: string, port = 11434, models = ['qwen4:35b-a3b']) =>
  ({ host, port, baseUrl: `http://${host}:${port}/v1`, kind: 'Ollama', models, latencyMs: 3, requiresKey: false });

function desktop(o: { local?: ReturnType<typeof server>[]; search?: ReturnType<typeof server>[]; tailscale?: boolean } = {}) {
  const t = backend([{ id: 'qwen4:35b-a3b' }]);
  Object.defineProperty(t.b, 'kind', { value: 'tauri' });
  const networks = vi.spyOn(t.b, 'aiLanNetworks').mockImplementation(async (_l, ts) => {
    if (ts && o.tailscale === false) throw new Error('Could not read Tailscale status. Open Tailscale and connect, then try again.');
    return ts ? [LAN, PEER] : [LAN];
  });
  const scan = vi.spyOn(t.b, 'aiLanScan').mockImplementation(async r => (r.networks.length ? o.search ?? [] : o.local ?? []));
  return { ...t, networks, scan };
}
const startLocal = async (b: BrowserBackend) => {
  const done = runAiGuide(document, b);
  await choose(/I have a local AI server/);
  await press('Next >');
  await flush();
  return { done };   // wrapped: an async function returning the promise would wait for it
};

test('local branch connects to a server on this computer', async () => {
  const { b, scan } = desktop({ local: [server('127.0.0.1')] });
  const { done } = await startLocal(b);
  expect(scan.mock.calls[0][0]).toMatchObject({ networks: [], ports: [11434, 1234, 8000, 8080], linkLocal: false });
  expect(title()).toMatch(/Connect/);
  expect(document.querySelector<HTMLInputElement>('.aig-model input')!.value).toBe('qwen4:35b-a3b');
  await press('Cancel');
  await done;
});

test('Search sends one scan with the LAN networks and Tailscale peers', async () => {
  const { b, scan } = desktop({ search: [server('192.168.1.184', 8000)] });
  const { done } = await startLocal(b);
  expect(title()).toMatch(/Find your AI server/);
  await press('Search');
  const request = scan.mock.calls[1][0];
  expect(request).toMatchObject({ networks: ['192.168.1.0/24', '100.106.183.31/32'], ports: [11434, 1234, 8000, 8080], tailscale: true });
  expect(request.apiKey).toBeUndefined();
  document.querySelector<HTMLButtonElement>('.aig-result')!.click();
  await press('Next >');
  expect(title()).toMatch(/Connect/);
  expect(document.querySelector('.aig-found')?.textContent).toMatch(/Connected/);
  await press('Cancel');
  await done;
});

test('Tailscale tick is disabled when Tailscale is not running', async () => {
  const { b, scan } = desktop({ tailscale: false });
  const { done } = await startLocal(b);
  const ts = [...document.querySelectorAll('.aig label')].find(l => /Tailscale devices/.test(l.textContent ?? ''))!.parentElement!.querySelector('input')!;
  expect(ts.disabled).toBe(true);
  expect(document.querySelector('.aig')?.textContent).toMatch(/Open Tailscale and connect/);
  await press('Search');
  expect(scan.mock.calls[1][0]).toMatchObject({ networks: ['192.168.1.0/24'] });
  expect(scan.mock.calls[1][0].tailscale).toBeFalsy();
  await press('Cancel');
  await done;
});

test('the browser build shows only the address field', async () => {
  const { b } = backend(new Error('Failed to fetch'));
  const { done } = await startLocal(b);
  expect(title()).toMatch(/Find your AI server/);
  expect(document.querySelector('.aig-url')).not.toBeNull();
  expect(buttons().some(x => x.textContent === 'Search')).toBe(false);
  await press('Cancel');
  await done;
});

test('a LAN server leads to Away and saves both presets', async () => {
  const { b, scan } = desktop({ search: [server('192.168.1.184', 8000)] });
  const done = (await startLocal(b)).done;
  await press('Search');
  document.querySelector<HTMLButtonElement>('.aig-result')!.click();
  await press('Next >');
  await press('Next >');
  expect(title()).toMatch(/Away from home/);
  scan.mockResolvedValueOnce([server('100.106.183.31', 8000)]);
  await press('Find it on Tailscale');
  expect(scan.mock.lastCall![0]).toMatchObject({ networks: ['100.106.183.31/32'], ports: [8000], tailscale: true });
  const s = await loadAiSettings(b);
  expect(s.baseUrl).toBe('http://192.168.1.184:8000/v1');
  expect(s.presets?.map(p => [p.name, p.baseUrl])).toEqual([
    ['qwen4:35b-a3b (home)', 'http://192.168.1.184:8000/v1'], ['qwen4:35b-a3b (Tailscale)', 'http://100.106.183.31:8000/v1']]);
  await press('Next >');
  expect(title()).toMatch(/ready/i);
  await press('Finish');
  await done;
});

test('a Tailscale server skips Away', async () => {
  const { b } = desktop({ search: [server('100.106.183.31', 8000)] });
  const { done } = await startLocal(b);
  await press('Search');
  document.querySelector<HTMLButtonElement>('.aig-result')!.click();
  await press('Next >');
  await press('Next >');
  expect(title()).toMatch(/ready/i);
  await press('Finish');
  await done;
});

test('one Back from Connect after finding this computer\'s server lands on the choice page', async () => {
  const { b } = desktop({ local: [server('127.0.0.1')] });
  const { done } = await startLocal(b);
  expect(title()).toMatch(/Connect/);
  await press('< Back');
  expect(title()).toBe('Get Started with AI');
  await press('Cancel');
  await done;
});

test('Next pressed twice while Connect saves goes on once; Back from Away lands on Connect', async () => {
  const { b, networks } = desktop({ search: [server('192.168.1.184', 8000)] });
  const { done } = await startLocal(b);
  await press('Search');
  document.querySelector<HTMLButtonElement>('.aig-result')!.click();
  await press('Next >');
  let release!: () => void;
  networks.mockImplementationOnce(() => new Promise(r => { release = () => r([LAN, PEER]); }));
  const next = buttons().find(x => x.textContent === 'Next >')!;
  next.click(); await flush(); next.click(); await flush();
  release(); await flush();
  expect(title()).toMatch(/Away from home/);
  await press('< Back');
  expect(title()).toMatch(/Connect/);
  await press('Cancel');
  await done;
});

test('Connect says it is checking pictures while the probe runs', async () => {
  const { b } = backend([{ id: 'm' }]);
  vi.spyOn(b, 'aiChat').mockImplementation(() => new Promise(() => {}));
  const done = runAiGuide(document, b);
  await choose(/cloud AI service/);
  await press('Next >');
  type('.aig-service', 'Other');
  type('.aig-url', 'http://box:8000/v1');
  await press('Next >');
  expect(document.querySelector('.aig-found')?.textContent).toMatch(/Checking whether m can see pictures/);
  await press('Cancel');
  await done;
});

test('Search pressed before the networks are read waits for them', async () => {
  const { b, networks, scan } = desktop();
  let release!: () => void;
  networks.mockImplementationOnce(() => new Promise(r => { release = () => r([LAN, PEER]); }));
  const { done } = await startLocal(b);
  await press('Search');
  expect(document.querySelector('.aig')?.textContent).not.toMatch(/Tick the LAN/);
  release(); await flush();
  expect(scan.mock.calls[1][0]).toMatchObject({ networks: ['192.168.1.0/24', '100.106.183.31/32'] });
  await press('Cancel');
  await done;
});

test('nothing found offers the not-found page', async () => {
  const { b } = desktop();
  const { done } = await startLocal(b);
  await press('Search');
  await press('My server is not found');
  expect(title()).toMatch(/not found/);
  expect(document.querySelector('.aig')?.textContent).toMatch(/OLLAMA_HOST/);
  await press('Cancel');
  await done;
});
