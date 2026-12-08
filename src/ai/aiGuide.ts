// Get Started with AI: a wizard that asks whether the user has local AI, none yet, or wants a cloud service, connects them, and
// ends with the AI Wizard ready on an example. One dialog whose page content is swapped; Back walks a history of pages.
// Spec: docs/superpowers/specs/2026-12-08-ai-first-run-guide-design.md
import type { Backend } from '../backend/backend';
import { createCombo } from '../ui98/combo';
import { messageBox98, showDialog98, vbYes } from '../ui98/dialogs';
import { h } from '../ui98/dom';
import { check, field } from '../ide/projectDialogs';
import { DEFAULT_PORTS, parseLanPorts } from './lanDialog';
import type { LanNetwork, LanServer } from './lanTypes';
import type { AiSettings } from './types';
import type { IdeOptions } from '../ide/ideState';
import { GUIDE_MODELS, recommendedModel } from './aiGuideModels';
import { findTwin, hostOf, isLanHost, twinPresets } from './aiGuideAway';
import { sameSetup, saveGuideSetup } from './aiGuideSave';
import { settingsFromTest, testServer, type ServerTest } from './connectionTest';
import { loadAiSettings } from './settings';
import './aiGuide.css';

export type GuideResult = 'tryIt' | 'done' | 'cancel';

/** The AI Wizard's description for "Try it now" (EXAMPLES has no Pong, so the spec's fixed text). */
export const TRY_IT_DESCRIPTION = 'A Pong game: two paddles and a ball; the left paddle moves with W and S, the right with the Up and Down arrows; '
  + 'the ball bounces off the paddles and the top and bottom; a point when it passes a paddle, and the score at the top.';

export const CLOUD_SERVICES: readonly { name: string; baseUrl: string }[] = [
  { name: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1' },
  { name: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1' },
  { name: 'OpenAI', baseUrl: 'https://api.openai.com/v1' },
  { name: 'Groq', baseUrl: 'https://api.groq.com/openai/v1' },
  { name: 'Other', baseUrl: '' },
];

/** Where the guide connects: a server's base URL and the key to send. */
export interface GuideTarget { baseUrl: string; apiKey: string }

/** What the page builders share (the local branch and the away page use it too). */
export interface GuideContext {
  doc: Document; backend: Backend;
  /** Whether the last page offers "Try it now" (not when the guide was opened in the middle of an AI request). */
  tryIt: boolean;
  /** Shows `page`; the page shown now goes on the Back history. */
  goTo(page: () => void): void;
  /** Shows `page` in place of the page shown now (a page that moves on by itself): Back skips that one. */
  forward(page: () => void): void;
  /** Fills the page: its title, its content, and what Back / Next do (Next hidden when undefined). */
  show(title: string, content: (Node | string)[], next?: { label?: string; run: () => void | Promise<void> }): void;
  /** Ends the guide with `result`. */
  close(result: GuideResult): void;
  /** Aborted when the page shown now is left (another page, Back, or the guide closes): stops its searches. */
  pageSignal(): AbortSignal;
  /** Whether the guide is still open. */
  alive(): boolean;
}

const para = (...kids: (Node | string)[]) => h('p', {}, ...kids);

/** A link that opens in the user's browser. */
const link = (ctx: GuideContext, url: string, text = url.replace(/^https:\/\//, '')) => h('a', {
  href: url, onclick: (e: Event) => { e.preventDefault(); void ctx.backend.openUrl(url).catch(() => {}); },
}, text);

function choicePage(ctx: GuideContext): void {
  // input then label (98.css draws the radio on the label)
  const radio = (value: string, text: string, on = false) => {
    const id = `aig-choice-${value}`;
    const input = h('input', { type: 'radio', id, name: 'aig-choice', value, checked: on });
    return { input, el: h('div', { class: 'aig-choice' }, input, h('label', { for: id }, text)) };
  };
  const local = radio('local', 'I have a local AI server (Ollama, LM Studio, vLLM ...) on this computer or my network', true);
  const none = radio('none', "I don't have local AI yet");
  const cloud = radio('cloud', 'I want to use a cloud AI service (API key)');
  ctx.show('Get Started with AI', [
    para('VibeBasic can write code and build whole programs with an AI. It works best with a model running on your own computer or network. Which fits you?'),
    local.el, none.el, cloud.el,
  ], { run: () => ctx.goTo(local.input.checked ? () => localPage(ctx) : none.input.checked ? () => noLocalPage(ctx) : () => cloudPage(ctx)) });
}

function noLocalPage(ctx: GuideContext): void {
  const table = h('table', { class: 'aig-models' },
    h('tr', {}, h('th', {}, 'Memory'), h('th', {}, 'Model')),
    ...GUIDE_MODELS.map(m => h('tr', {}, h('td', {}, m.memory), h('td', {}, h('div', {}, m.model), h('div', { class: 'aig-note' }, m.note)))));
  const cloud = h('button', { type: 'button', onclick: () => ctx.goTo(() => cloudPage(ctx)) }, 'Use cloud AI >');
  const notFound = h('a', { href: '#', onclick: (e: Event) => { e.preventDefault(); ctx.goTo(() => notFoundPage(ctx)); } }, 'My server is not found');
  ctx.show('No local AI yet', [
    para('To run AI on your own computer you need a local AI server. Two easy ones:'),
    h('ul', {},
      h('li', {}, 'LM Studio, an app with a model browser: ', link(ctx, 'https://lmstudio.ai')),
      h('li', {}, 'Ollama, which runs in the background: ', link(ctx, 'https://ollama.com'))),
    para('A good first model, by the memory of the computer that runs it (RAM, or the graphics card\'s memory):'), table,
    para('Want it on another computer? It must listen on the network: see ', notFound, '.'),
    para('Come back when it runs: Help > Get Started with AI.'),
    h('div', { class: 'aig-actions' }, cloud),
  ], { label: "It's running now >", run: () => ctx.goTo(() => localPage(ctx)) });
}

function cloudPage(ctx: GuideContext): void {
  const service = h('select', { class: 'aig-service' }, ...CLOUD_SERVICES.map(s => h('option', { value: s.name }, s.name)));
  const url = h('input', { type: 'text', class: 'aig-url', value: CLOUD_SERVICES[0].baseUrl });
  const key = h('input', { type: 'password', class: 'aig-key', autocomplete: 'off' });
  service.addEventListener('change', () => { url.value = CLOUD_SERVICES.find(s => s.name === service.value)?.baseUrl ?? ''; if (!url.value) url.focus(); });
  ctx.show('Cloud AI', [
    para('Choose the service and paste your API key from its website.'),
    field('Service:', service), field('Base URL:', url), field('API key:', key),
    para('Cloud services charge per token. Effort Thorough and Maximum send several requests per answer, so they cost more.'),
  ], { run: () => { if (url.value.trim()) ctx.goTo(() => connectPage(ctx, { baseUrl: url.value.trim(), apiKey: key.value.trim() })); else url.focus(); } });
}

export function notFoundPage(ctx: GuideContext): void {
  ctx.show('My server is not found', [
    para('A server on another computer must listen on the network, not only on that computer:'),
    h('ul', {},
      h('li', {}, 'Ollama listens on its own computer only. Set the environment variable OLLAMA_HOST to 0.0.0.0 and restart Ollama (', link(ctx, 'https://docs.ollama.com/faq', 'Ollama FAQ'), ').'),
      h('li', {}, 'LM Studio: in its Developer tab, open the server settings and turn on "Serve on Local Network".'),
      h('li', {}, 'vLLM and llama.cpp: start the server with --host 0.0.0.0.'),
      h('li', {}, 'The firewall of the server computer must let the port in (Ollama 11434, LM Studio 1234, vLLM 8000, llama.cpp 8080).'),
      h('li', {}, 'Tailscale: both computers must be signed in to the same tailnet and connected.')),
  ]);
}

const LOCAL_PORTS = parseLanPorts(DEFAULT_PORTS);

/**
 * The local branch: first this computer (the scan always checks localhost; nothing beyond it until Search), then the LAN and
 * Tailscale. The browser build cannot scan: it tries localhost's usual ports with a model listing, then asks for an address.
 */
export function localPage(ctx: GuideContext): void {
  const status = h('div', { class: 'aig-found', role: 'status' }, 'Looking for an AI server on this computer ...');
  ctx.show('Find your AI server', [status]);
  const signal = ctx.pageSignal();
  // forward, not goTo: Back from Connect must not land here, which would find the same server and come straight back
  const found = (s: { baseUrl: string }) => { if (!signal.aborted) ctx.forward(() => connectPage(ctx, { baseUrl: s.baseUrl, apiKey: '' })); };
  if (ctx.backend.kind !== 'tauri') {
    void Promise.any(LOCAL_PORTS.map(async port => {
      const baseUrl = `http://localhost:${port}/v1`;
      await ctx.backend.aiListModels(baseUrl, '');
      return { baseUrl };
    })).then(found, () => { if (!signal.aborted) addressPage(ctx); });
    return;
  }
  void ctx.backend.aiLanScan({ networks: [], ports: LOCAL_PORTS, linkLocal: false }, { signal }).then(servers => {
    if (signal.aborted) return;
    if (servers.length === 1) found(servers[0]);
    else searchPage(ctx, servers);
  }, () => { if (!signal.aborted) searchPage(ctx, []); });
}

/** LAN and Tailscale search, with what this computer had (`local`, when more than one) already listed. */
function searchPage(ctx: GuideContext, local: LanServer[]): void {
  const lan = check('This network (LAN)', true);
  const tailscale = check('Tailscale devices', false);
  tailscale.input.disabled = true;
  const useKey = check('Use my API key', false);
  useKey.input.disabled = true;
  const tsNote = h('div', { class: 'aig-note' });
  const status = h('div', { class: 'aig-found', role: 'status' },
    local.length ? 'Found on this computer: choose one and press Next.' : 'No AI server answers on this computer. Search your network?');
  const results = h('div', { class: 'aig-results', role: 'listbox', 'aria-label': 'Servers found' });
  const search = h('button', { type: 'button' }, 'Search');
  const advanced = h('button', { type: 'button' }, 'Advanced...');
  const address = h('button', { type: 'button' }, 'Enter address...');
  const notFound = h('button', { type: 'button', hidden: true }, 'My server is not found');
  let lanNets: LanNetwork[] = [], peers: LanNetwork[] = [], selected: LanServer | undefined, key = '', searching = false;
  let signal = ctx.pageSignal();   // this page's own, once it is shown below
  let networksRead: Promise<void> = Promise.resolve();
  const list = (servers: LanServer[]) => {
    selected = undefined;
    results.replaceChildren(...servers.map(s => {
      const row = h('button', { type: 'button', class: 'aig-result', role: 'option', 'aria-selected': 'false' },
        h('span', {}, `${s.host}:${s.port}`), h('span', {}, s.kind), h('span', {}, s.models.slice(0, 3).join(', ') || '(no models listed)'));
      row.addEventListener('click', () => { selected = s; for (const r of results.children) r.setAttribute('aria-selected', String(r === row)); });
      row.addEventListener('dblclick', () => { selected = s; next(); });
      return row;
    }));
  };
  const next = () => {
    if (!selected || searching) return;
    ctx.goTo(() => connectPage(ctx, { baseUrl: selected!.baseUrl, apiKey: useKey.input.checked ? key : '' }));
  };
  search.addEventListener('click', () => { void (async () => {
    if (searching) return;
    searching = true; search.disabled = true;
    status.textContent = 'Reading your networks ...';
    await networksRead;   // Search pressed at once: the networks and Tailscale devices first
    searching = false; search.disabled = false;
    if (signal.aborted) return;
    const networks = [...(lan.input.checked ? lanNets : []), ...(tailscale.input.checked ? peers : [])].map(n => n.network);
    if (!networks.length) { status.textContent = 'Tick the LAN, Tailscale devices or both.'; return; }
    searching = true; search.disabled = true; notFound.hidden = true;
    status.textContent = 'Searching ...';
    try {
      const servers = await ctx.backend.aiLanScan({
        networks, ports: LOCAL_PORTS, linkLocal: false,
        ...(tailscale.input.checked && peers.length ? { tailscale: true } : {}), ...(useKey.input.checked && key ? { apiKey: key } : {}),
      }, { signal, onProgress: p => { if (!signal.aborted) status.textContent = `Searching ... ${p.completed} of ${p.total} checked, ${p.found} found.`; } });
      if (signal.aborted) return;
      list(servers);
      status.textContent = servers.length ? `${servers.length} ${servers.length === 1 ? 'server' : 'servers'} found: choose one and press Next.` : 'No AI server found.';
      notFound.hidden = servers.length > 0;
    } catch (e) {
      if (!signal.aborted) { status.textContent = `Search failed: ${e instanceof Error ? e.message : String(e)}`; notFound.hidden = false; }
    } finally { searching = false; search.disabled = false; }
  })(); });
  advanced.addEventListener('click', () => { void (async () => {
    const { searchLanDialog } = await import('./lanDialog');
    const s = await searchLanDialog(ctx.doc, ctx.backend, key);
    if (s && !signal.aborted) ctx.goTo(() => connectPage(ctx, { baseUrl: s.baseUrl, apiKey: '' }));
  })(); });
  address.addEventListener('click', () => ctx.goTo(() => addressPage(ctx)));
  notFound.addEventListener('click', () => ctx.goTo(() => notFoundPage(ctx)));
  list(local);
  ctx.show('Find your AI server', [
    para('Search for AI servers (Ollama, LM Studio, vLLM, llama.cpp) on the usual ports:'),
    lan.el, tailscale.el, tsNote, useKey.el,
    h('div', { class: 'aig-actions' }, search, advanced, address), status, results, h('div', { class: 'aig-actions' }, notFound),
  ], { run: next });
  signal = ctx.pageSignal();
  // what may be searched: this computer's private networks and, when Tailscale runs, its devices (reading them sends nothing)
  networksRead = ctx.backend.aiLanNetworks(false, true).then(all => all, async e => {
    tsNote.textContent = `Tailscale: ${e instanceof Error ? e.message : String(e)}`;
    tailscale.el.title = tsNote.textContent;
    return ctx.backend.aiLanNetworks(false, false);
  }).then(all => {
    if (signal.aborted) return;
    peers = all.filter(n => n.interface.startsWith('Tailscale'));
    lanNets = all.filter(n => !peers.includes(n));
    tailscale.input.disabled = !peers.length;
    tailscale.input.checked = peers.length > 0;
    lan.input.disabled = !lanNets.length;
    if (!peers.length && !tsNote.textContent) tsNote.textContent = 'Tailscale: no other devices in your tailnet.';
  }, e => { if (!signal.aborted) status.textContent = `Could not list your networks: ${e instanceof Error ? e.message : String(e)}`; });
  void loadAiSettings(ctx.backend).then(s => { key = s.apiKey.trim(); useKey.input.disabled = !key; }, () => {});
}

/** A typed base URL, then Connect. */
export function addressPage(ctx: GuideContext, title = 'Find your AI server'): void {
  const url = h('input', { type: 'text', class: 'aig-url', placeholder: 'http://192.168.1.10:11434/v1' });
  ctx.show(title, [
    para('Type the address of your AI server, such as http://<computer>:11434/v1 for Ollama or http://<computer>:8000/v1 for vLLM.'),
    field('Base URL:', url),
  ], { run: () => { if (url.value.trim()) ctx.goTo(() => connectPage(ctx, { baseUrl: url.value.trim(), apiKey: '' })); else url.focus(); } });
}

/** After Connect saved: Away from home for a server on the home network while Tailscale has devices, else You're ready. */
async function afterConnect(ctx: GuideContext, target: GuideTarget, signal: AbortSignal): Promise<void> {
  if (ctx.backend.kind !== 'tauri' || !isLanHost(hostOf(target.baseUrl))) { ctx.goTo(() => readyPage(ctx)); return; }
  const peers = await ctx.backend.aiLanNetworks(false, true).then(all => all.filter(n => n.interface.startsWith('Tailscale')), () => []);
  if (!signal.aborted) ctx.goTo(peers.length ? () => awayPage(ctx, target, peers) : () => readyPage(ctx));
}

/** The same server over Tailscale: one scan of the Tailscale devices on its port, then the home and Tailscale presets. */
function awayPage(ctx: GuideContext, target: GuideTarget, peers: LanNetwork[]): void {
  const status = h('div', { class: 'aig-found', role: 'status' });
  const find = h('button', { type: 'button' }, 'Find it on Tailscale');
  let signal = ctx.pageSignal();
  find.addEventListener('click', () => { void (async () => {
    find.disabled = true;
    status.textContent = 'Searching your Tailscale devices ...';
    try {
      const s = await loadAiSettings(ctx.backend);
      const port = Number(new URL(target.baseUrl).port || 80);
      const servers = await ctx.backend.aiLanScan({ networks: peers.map(p => p.network), ports: [port], linkLocal: false, tailscale: true,
        ...(target.apiKey ? { apiKey: target.apiKey } : {}) }, { signal });
      if (signal.aborted) return;
      const twin = findTwin(servers, port, s.model);
      if (!twin) { status.textContent = `No Tailscale device serves ${s.model} on port ${port}. See "My server is not found", or save a preset later in AI Settings > Save As Preset.`; return; }
      const presets = twinPresets(s, twin.baseUrl);
      await saveGuideSetup(ctx.backend, s, presets);
      status.textContent = `Saved: "${presets[0].name}" and "${presets[1].name}". Away from home, VibeBasic uses ${twin.host} by itself.`;
    } catch (e) {
      if (!signal.aborted) status.textContent = `Search failed: ${e instanceof Error ? e.message : String(e)}`;
    } finally { if (!signal.aborted) find.disabled = false; }
  })(); });
  ctx.show('Away from home', [
    para('Your AI server is on your home network, so it cannot be reached when you are away.'),
    para('If it also runs Tailscale, VibeBasic can use it over Tailscale then, by itself. It looks for the same model on your Tailscale devices.'),
    h('div', { class: 'aig-actions' }, find), status,
  ], { run: () => ctx.goTo(() => readyPage(ctx)) });
  signal = ctx.pageSignal();
}

export function connectPage(ctx: GuideContext, target: GuideTarget): void {
  const found = h('div', { class: 'aig-found', role: 'status' }, `Connecting to ${target.baseUrl} ...`);
  const model = createCombo({ items: [], value: '', editable: true });
  const modelInput = model.el.querySelector('input')!;
  model.el.classList.add('aig-model');
  let test: ServerTest | undefined, testing = true;
  const save = async () => {
    const chosen = modelInput.value.trim();
    if (testing) return;
    if (!chosen) { modelInput.focus(); return; }
    const cur = await loadAiSettings(ctx.backend);
    if (cur.model.trim() && !sameSetup(cur, { baseUrl: target.baseUrl, apiKey: target.apiKey, model: chosen })
      && await messageBox98(ctx.doc, { prompt: 'Replace your current AI setup? It is kept as a preset.', title: 'Get Started with AI', buttons: 4 + 32 }) !== vbYes) return;
    const t: ServerTest = test && chosen.toLowerCase() === test.model.toLowerCase() ? test : { models: test?.models ?? [], model: chosen };
    await saveGuideSetup(ctx.backend, settingsFromTest(t, cur, target.baseUrl, target.apiKey));
    // awaited, so Next stays busy (no second save, no Back) until the next page is shown; a page left meanwhile is not followed
    if (!signal.aborted) await afterConnect(ctx, target, signal);
  };
  ctx.show('Connect', [found, field('Model:', model.el)], { run: save });
  const signal = ctx.pageSignal();
  void testServer(ctx.backend, target.baseUrl, target.apiKey, ids => recommendedModel(ids), {
    // the picture probe can take a while (a large model loading): say so, and the model can already be changed
    onListed: (models, m) => { if (!signal.aborted && models.length && m) found.textContent = `Connected. Checking whether ${m} can see pictures ...`; },
  }).then(t => {
    if (signal.aborted) return;
    test = t;
    model.setItems(t.models.map(m => m.id));
    model.setValue(t.model);
    const n = t.models.length;
    found.textContent = `Connected. ${n} ${n === 1 ? 'model' : 'models'} found.${t.vision === undefined ? '' : ` ${t.model} ${t.vision ? 'can' : 'cannot'} see pictures.`}`
      + (n ? '' : ' Type the model name below.');
  }, e => {
    if (signal.aborted) return;
    found.textContent = `Could not list the models: ${e instanceof Error ? e.message : String(e)} You can type the model name below and go on, or go Back.`;
  }).finally(() => { testing = false; });
}

export function readyPage(ctx: GuideContext): void {
  const tryIt = h('button', { type: 'button', class: 'aig-try', hidden: !ctx.tryIt, onclick: () => ctx.close('tryIt') }, 'Try it now: make a Pong game');
  ctx.show("You're ready", [
    para('Your AI is set up. Here is what it can do:'),
    h('ul', {},
      h('li', {}, h('b', {}, 'AI Wizard'), ' (AI > New Project with AI Wizard): describe a program, and the AI builds it.'),
      h('li', {}, h('b', {}, 'Ask AI'), ' (Ctrl+I): change the code or form you are working on, or ask about an error.'),
      h('li', {}, h('b', {}, 'Test and Fix'), ' and ', h('b', {}, 'Improve the Program'), ' (AI menu): the AI runs and improves your program.'),
      h('li', {}, h('b', {}, 'Describe with AI'), ' in the Sprite and Sound designers: sprites and sounds from a sentence.'),
      h('li', {}, h('b', {}, 'AI Settings'), ' and ', h('b', {}, 'Switch AI Model'), ' (AI menu): change the server or model later.')),
    ...(ctx.tryIt ? [para('See it work: the AI Wizard opens with a Pong game described. Press Create, and the AI builds it.')]
      : [para('Press Finish to go on with what you were doing.')]),
    h('div', { class: 'aig-actions' }, tryIt),
  ], { label: 'Finish', run: () => ctx.close('done') });
}

/** Whether the guide opens by itself at start: no AI model set up, and it has not opened by itself before. */
export const shouldOpenAiGuide = (o: Pick<IdeOptions, 'aiGuideShown'>, s: Pick<AiSettings, 'model'>): boolean => !o.aiGuideShown && !s.model.trim();

/** Shows the guide; resolves with how it ended. */
export async function runAiGuide(doc: Document, backend: Backend, o: { tryIt?: boolean } = {}): Promise<GuideResult> {
  let result: GuideResult = 'cancel', open = true, current: (() => void) | undefined, nextRun: (() => void | Promise<void>) | undefined, busy = false;
  const history: (() => void)[] = [];
  const titleEl = h('div', { class: 'aig-title' });
  const body = h('div', { class: 'aig-body' });
  const content = h('div', { class: 'aig' }, titleEl, body);
  let backBtn: HTMLButtonElement | undefined, nextBtn: HTMLButtonElement | undefined;
  const runNext = async () => {
    if (busy || !nextRun) return;
    busy = true;
    try { await nextRun(); } finally { busy = false; }
  };
  let page = new AbortController();
  const ctx: GuideContext = {
    doc, backend, tryIt: o.tryIt !== false,
    alive: () => open,
    pageSignal: () => page.signal,
    goTo(next) { if (current) history.push(current); current = next; next(); },
    forward(next) { current = next; next(); },
    show(title, kids, next) {
      page.abort(); page = new AbortController();
      titleEl.textContent = title;
      body.replaceChildren(...kids);
      nextRun = next?.run;
      if (nextBtn) { nextBtn.hidden = !next; nextBtn.textContent = next?.label ?? 'Next >'; }
      if (backBtn) backBtn.hidden = history.length === 0;
      (body.querySelector<HTMLElement>('input:not([type=radio]), select') ?? nextBtn)?.focus?.();
    },
    close(r) { result = r; open = false; content.closest('.dlg98-overlay')?.dispatchEvent(new Event('dlg98-abort')); },
  };
  const dialog = showDialog98(doc, {
    title: 'Get Started with AI', content, placeKey: 'aiGuide', buttons: [
      { label: '< Back', value: 'back', action: () => { if (busy) return; const prev = history.pop(); if (prev) { current = prev; prev(); } } },
      { label: 'Next >', value: 'next', default: true, action: () => { void runNext(); } },
      { label: 'Cancel', value: 'cancel', cancel: true },
    ],
  });
  const row = content.parentElement?.querySelector('.dlg98-buttons');
  [backBtn, nextBtn] = [...(row?.querySelectorAll('button') ?? [])] as HTMLButtonElement[];
  ctx.goTo(() => choicePage(ctx));
  await dialog;
  open = false;
  page.abort();
  return result;
}
