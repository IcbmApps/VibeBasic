// Get Started with AI: a wizard that asks whether the user has local AI, none yet, or wants a cloud service, connects them, and
// ends with the AI Wizard ready on an example. One dialog whose page content is swapped; Back walks a history of pages.
// Spec: docs/superpowers/specs/2026-12-08-ai-first-run-guide-design.md
import type { Backend } from '../backend/backend';
import { createCombo } from '../ui98/combo';
import { messageBox98, showDialog98, vbYes } from '../ui98/dialogs';
import { h } from '../ui98/dom';
import { field } from '../ide/projectDialogs';
import { GUIDE_MODELS, recommendedModel } from './aiGuideModels';
import { saveGuideSetup } from './aiGuideSave';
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
  /** Shows `page`; the page shown now goes on the Back history. */
  goTo(page: () => void): void;
  /** Fills the page: its title, its content, and what Back / Next do (Next hidden when undefined). */
  show(title: string, content: (Node | string)[], next?: { label?: string; run: () => void | Promise<void> }): void;
  /** Ends the guide with `result`. */
  close(result: GuideResult): void;
  /** Whether the guide is still open. */
  alive(): boolean;
}

const para = (...kids: (Node | string)[]) => h('p', {}, ...kids);

/** A link that opens in the user's browser. */
const link = (ctx: GuideContext, url: string, text = url.replace(/^https:\/\//, '')) => h('a', {
  href: url, onclick: (e: Event) => { e.preventDefault(); void ctx.backend.openUrl(url).catch(() => {}); },
}, text);

function choicePage(ctx: GuideContext): void {
  const radio = (value: string, text: string, on = false) => {
    const input = h('input', { type: 'radio', name: 'aig-choice', value, checked: on });
    return { input, el: h('label', { class: 'aig-choice' }, input, ` ${text}`) };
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
    h('tr', {}, h('th', {}, 'Memory'), h('th', {}, 'Model'), h('th', {}, '')),
    ...GUIDE_MODELS.map(m => h('tr', {}, h('td', {}, m.memory), h('td', {}, m.model), h('td', {}, m.note))));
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

/** The local branch's first page. Task 5 adds this computer, the LAN and Tailscale; until then, an address. */
export function localPage(ctx: GuideContext): void {
  addressPage(ctx);
}

/** A typed base URL, then Connect. */
export function addressPage(ctx: GuideContext, title = 'Find your AI server'): void {
  const url = h('input', { type: 'text', class: 'aig-url', placeholder: 'http://192.168.1.10:11434/v1' });
  ctx.show(title, [
    para('Type the address of your AI server, such as http://<computer>:11434/v1 for Ollama or http://<computer>:8000/v1 for vLLM.'),
    field('Base URL:', url),
  ], { run: () => { if (url.value.trim()) ctx.goTo(() => connectPage(ctx, { baseUrl: url.value.trim(), apiKey: '' })); else url.focus(); } });
}

/** Runs after Connect saved: the page to go to next (Task 6 puts the away page in between for a LAN server). */
export let afterConnect = (ctx: GuideContext, _target: GuideTarget): void => readyPage(ctx);
/** For Task 6 (and tests): replaces what follows Connect. */
export const setAfterConnect = (f: typeof afterConnect): void => { afterConnect = f; };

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
    if (cur.model.trim() && (cur.model !== chosen || cur.baseUrl !== target.baseUrl)
      && await messageBox98(ctx.doc, { prompt: 'Replace your current AI setup? It is kept as a preset.', title: 'Get Started with AI', buttons: 4 + 32 }) !== vbYes) return;
    const t: ServerTest = test && chosen.toLowerCase() === test.model.toLowerCase() ? test : { models: test?.models ?? [], model: chosen };
    await saveGuideSetup(ctx.backend, settingsFromTest(t, cur, target.baseUrl, target.apiKey));
    if (ctx.alive()) afterConnect(ctx, target);
  };
  ctx.show('Connect', [found, field('Model:', model.el)], { run: save });
  void testServer(ctx.backend, target.baseUrl, target.apiKey, ids => recommendedModel(ids)).then(t => {
    test = t;
    model.setItems(t.models.map(m => m.id));
    model.setValue(t.model);
    const n = t.models.length;
    found.textContent = `Connected. ${n} ${n === 1 ? 'model' : 'models'} found.${t.vision === undefined ? '' : ` ${t.model} ${t.vision ? 'can' : 'cannot'} see pictures.`}`
      + (n ? '' : ' Type the model name below.');
  }, e => {
    found.textContent = `Could not list the models: ${e instanceof Error ? e.message : String(e)} You can type the model name below and go on, or go Back.`;
  }).finally(() => { testing = false; });
}

export function readyPage(ctx: GuideContext): void {
  const tryIt = h('button', { type: 'button', class: 'aig-try', onclick: () => ctx.close('tryIt') }, 'Try it now: make a Pong game');
  ctx.show("You're ready", [
    para('Your AI is set up. Here is what it can do:'),
    h('ul', {},
      h('li', {}, h('b', {}, 'AI Wizard'), ' (AI > New Project with AI Wizard): describe a program, and the AI builds it.'),
      h('li', {}, h('b', {}, 'Ask AI'), ' (Ctrl+I): change the code or form you are working on, or ask about an error.'),
      h('li', {}, h('b', {}, 'Test and Fix'), ' and ', h('b', {}, 'Improve the Program'), ' (AI menu): the AI runs and improves your program.'),
      h('li', {}, h('b', {}, 'Describe with AI'), ' in the Sprite and Sound designers: sprites and sounds from a sentence.'),
      h('li', {}, h('b', {}, 'AI Settings'), ' and ', h('b', {}, 'Switch AI Model'), ' (AI menu): change the server or model later.')),
    para('See it work: the AI Wizard opens with a Pong game described. Press Create, and the AI builds it.'),
    h('div', { class: 'aig-actions' }, tryIt),
  ], { label: 'Finish', run: () => ctx.close('done') });
}

/** Shows the guide; resolves with how it ended. */
export async function runAiGuide(doc: Document, backend: Backend): Promise<GuideResult> {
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
  const ctx: GuideContext = {
    doc, backend,
    alive: () => open,
    goTo(page) { if (current) history.push(current); current = page; page(); },
    show(title, kids, next) {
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
      { label: '< Back', value: 'back', action: () => { const prev = history.pop(); if (prev && !busy) { current = prev; prev(); } } },
      { label: 'Next >', value: 'next', default: true, action: () => { void runNext(); } },
      { label: 'Cancel', value: 'cancel', cancel: true },
    ],
  });
  const row = content.parentElement?.querySelector('.dlg98-buttons');
  [backBtn, nextBtn] = [...(row?.querySelectorAll('button') ?? [])] as HTMLButtonElement[];
  ctx.goTo(() => choicePage(ctx));
  await dialog;
  open = false;
  return result;
}
