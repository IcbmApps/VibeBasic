// @vitest-environment jsdom
// Best of N (Effort Maximum) against the server it meets: one that writes one answer at a time, an answer that loops, and
// which answer streams into the waiting dialog.
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { askAi, bestOfTiming, resetLearned } from '../../src/ai/askDialog';
import { clearAiLog } from '../../src/ai/aiLog';
import type { AiChatOptions } from '../../src/ai/sse';
import type { ChatMessage } from '../../src/ai/types';
import type { Backend } from '../../src/backend/backend';
import { IdeState } from '../../src/ide/ideState';
import { newControl, newProject } from '../../src/model/controls';

type Call = { opts: AiChatOptions; resolve: (t: string) => void };
const fakeBackend = () => {
  const calls: Call[] = [];
  const saved: Record<string, unknown> = {};
  const b = {
    loadSettings: async (k: string) => saved[k] ?? ({ baseUrl: 'http://x/v1', apiKey: '', model: 'serial-m', formPicture: 'off' }),
    saveSettings: async (k: string, v: unknown) => { saved[k] = v; },
    aiListModels: async () => [],
    aiChat: vi.fn((_u: string, _k: string, _m: string, _msgs: ChatMessage[], _e: unknown, opts: AiChatOptions) =>
      new Promise<string>((resolve, reject) => {
        opts.signal?.addEventListener('abort', () => reject(new Error('cancelled')));
        calls.push({ opts, resolve });
      })),
  } as unknown as Backend;
  return { b, calls, saved };
};
const btn = (label: string) => [...document.querySelectorAll<HTMLButtonElement>('.dlg98 button')].find(b => b.textContent === label);
const text = () => [...document.querySelectorAll('.dlg98')].map(d => d.textContent).join('|');
async function start(b: Backend) {
  const s = new IdeState(newProject());
  const f = s.project.forms[0];
  f.controls.push(newControl(f, 'CommandButton', { left: 100, top: 100 }, null));
  s.setActiveView({ kind: 'designer', formId: f.id });
  const p = askAi(s, b, { codeWindowFor: () => null });
  await vi.waitFor(() => expect(document.querySelector('.ai-prompt')).toBeTruthy());
  (document.querySelector('.ai-prompt') as HTMLTextAreaElement).value = 'A tip calculator';
  (document.querySelector('.ai-effort') as HTMLSelectElement).value = 'max';
  btn('Ask AI')!.click();
  return { p };
}
const OPS = '{"ops":[{"op":"set","name":"Command1","props":{"Caption":"Go"}}]}';
const saved = { ...bestOfTiming };
beforeEach(() => { resetLearned(); bestOfTiming.serialAfterMs = 60; bestOfTiming.checkMs = 10; });
afterEach(() => { document.body.innerHTML = ''; clearAiLog(); Object.assign(bestOfTiming, saved); });

test('a server that writes one answer at a time: the queued answers stop, and later requests ask for one', async () => {
  const { b, calls, saved: learned } = fakeBackend();
  const { p } = await start(b);
  await vi.waitFor(() => expect(calls).toHaveLength(3));
  calls[0].opts.onDelta!('reasoning', 'thinking about tips');
  await vi.waitFor(() => expect(calls[1].opts.signal!.aborted && calls[2].opts.signal!.aborted).toBe(true));
  expect(calls[0].opts.signal!.aborted).toBe(false);
  calls[0].resolve(OPS);
  await vi.waitFor(() => expect(calls).toHaveLength(4));   // the review
  calls[3].resolve('OK');
  await vi.waitFor(() => expect(text()).toContain('AI Suggestion'));
  expect(text()).toContain('writes one answer at a time');
  expect(text()).not.toContain('failed');
  btn('Cancel')!.click();
  await p;
  expect(JSON.stringify(learned)).toContain('"serial":["http://x/v1|serial-m"]');
  document.body.innerHTML = '';
  const { p: p2 } = await start(b);
  await vi.waitFor(() => expect(calls).toHaveLength(5));
  await new Promise(r => setTimeout(r, 30));
  expect(calls).toHaveLength(5);   // one answer, not three
  btn('Cancel')!.click();
  await p2;
});

test('an answer that loops while others are on their way is not tried again', async () => {
  const { b, calls } = fakeBackend();
  bestOfTiming.serialAfterMs = 60_000;
  const { p } = await start(b);
  await vi.waitFor(() => expect(calls).toHaveLength(3));
  const c = calls[1];
  c.opts.onDelta!('content', '{"ops":[');
  for (let i = 0; i < 100 && !c.opts.signal!.aborted; i++) c.opts.onDelta!('content', '{"op":"form","props":{"Caption":"Loop","Width":4800}},');
  expect(c.opts.signal!.aborted).toBe(true);
  await new Promise(r => setTimeout(r, 30));
  expect(calls).toHaveLength(3);
  calls[0].resolve(OPS);
  calls[2].resolve(OPS);
  await vi.waitFor(() => expect(calls).toHaveLength(4));   // the review
  calls[3].resolve('OK');
  await vi.waitFor(() => expect(text()).toContain('AI Suggestion'));
  expect(text()).toContain('1 of 3 failed');
  btn('Cancel')!.click();
  await p;
});

test('the waiting dialog follows the first answer that streams, not the first one asked', async () => {
  const { b, calls } = fakeBackend();
  bestOfTiming.serialAfterMs = 60_000;
  const { p } = await start(b);
  await vi.waitFor(() => expect(calls).toHaveLength(3));
  calls[0].opts.onDelta!('reasoning', 'Wfirst');
  calls[2].opts.onDelta!('reasoning', 'Wnotshown');
  await vi.waitFor(() => expect(text()).toContain('Wfirst'));
  expect(text()).not.toContain('Wnotshown');
  btn('Cancel')!.click();
  await p;
});

test('a server that names its slots gets no more answers at once than it has', async () => {
  const two = fakeBackend();
  (two.b as Backend).aiServerSlots = async () => 2;
  const { p } = await start(two.b);
  await vi.waitFor(() => expect(two.calls).toHaveLength(2));
  await new Promise(r => setTimeout(r, 30));
  expect(two.calls).toHaveLength(2);
  expect(text()).toContain('Writing 2 answers at once');
  btn('Cancel')!.click();
  await p;
  document.body.innerHTML = '';
  resetLearned();
  const one = fakeBackend();
  (one.b as Backend).aiServerSlots = async () => 1;
  const { p: p2 } = await start(one.b);
  await vi.waitFor(() => expect(one.calls).toHaveLength(1));
  await new Promise(r => setTimeout(r, 30));
  expect(one.calls).toHaveLength(1);
  btn('Cancel')!.click();
  await p2;
  expect(JSON.stringify(one.saved)).toContain('"serial":["http://x/v1|serial-m"]');
});

test('a slots query that throws at once is taken as no answer: the answers are still asked for at once', async () => {
  const { b, calls } = fakeBackend();
  (b as unknown as { aiServerSlots: () => never }).aiServerSlots = () => { throw new Error('no slots'); };
  const { p } = await start(b);
  await vi.waitFor(() => expect(calls).toHaveLength(3));
  btn('Cancel')!.click();
  await p;
});
