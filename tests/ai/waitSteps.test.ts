// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { askAi } from '../../src/ai/askDialog';
import type { AiChatOptions } from '../../src/ai/sse';
import { planSteps, StepList } from '../../src/ai/waitSteps';
import type { Backend } from '../../src/backend/backend';
import { IdeState } from '../../src/ide/ideState';
import { newControl, newProject } from '../../src/model/controls';

test('planSteps lists only what the round can go through, in order', () => {
  expect(planSteps({ write: 'answer', check: true }).map(s => s.label)).toEqual(['Write the answer', 'Check the answer']);
  const all = planSteps({ planned: true, prepare: true, write: { best: 3 }, probes: 2, check: true, verify: true, reviewRounds: 1 });
  expect(all.map(s => s.id)).toEqual(['plan', 'prepare', 'write', 'probe', 'check', 'verify', 'review']);
  expect(all[0].state).toBe('done');
  expect(all[2].label).toBe('Write 3 answers, keep the best');
  expect(all[3].label).toBe('Let the AI look first (up to 2 probes)');
  expect(all.slice(1).every(s => s.state === 'pending')).toBe(true);
});

test('StepList marks the steps; starting one finishes the one before; skip leaves a step that ran alone', () => {
  const l = new StepList();
  l.set(planSteps({ write: 'answer', check: true, reviewRounds: 1 }));
  l.start('write');
  l.start('check', 'fixing');
  expect(l.text()).toBe('✓ Write the answer\n► Check the answer: fixing\n· Review it against the request');
  l.done('check', 'fixed');
  l.skip('check');
  l.skip('review', 'not needed');
  l.skip('verify');   // a step it does not have: ignored
  expect(l.text()).toBe('✓ Write the answer\n✓ Check the answer: fixed\n– Review it against the request: not needed');
  expect(l.el.querySelector('[data-step="check"]')!.getAttribute('aria-label')).toBe('Check the answer, fixed: done');
});

// ---- in the dialog

type Call = { opts: AiChatOptions; resolve: (t: string) => void };
const fakeBackend = () => {
  const calls: Call[] = [];
  const b = {
    loadSettings: async () => ({ baseUrl: 'http://x/v1', model: 'm', apiKey: '' }),
    saveSettings: async () => {},
    aiListModels: async () => [],
    aiChat: vi.fn((_u: string, _k: string, _m: string, _msgs: unknown, _e: unknown, opts: AiChatOptions) =>
      new Promise<string>((resolve, reject) => {
        calls.push({ opts, resolve });
        opts.signal?.addEventListener('abort', () => reject(new Error('cancelled')), { once: true });
      })),
  } as unknown as Backend;
  return { b, calls };
};
const btn = (label: string) => [...document.querySelectorAll<HTMLButtonElement>('.dlg98 button')].find(b => b.textContent === label);
const text = () => [...document.querySelectorAll('.dlg98')].map(d => d.textContent).join('|');
const steps = () => [...document.querySelectorAll('.ai-step')].map(li => `${li.className.replace('ai-step ai-step-', '')}: ${li.querySelector('.ai-step-label')!.textContent}${li.querySelector('.ai-step-detail')?.textContent ?? ''}`);
const codeWin = (src: string) => {
  const w = { src, getSource: () => w.src, getCursorLine: () => 1, applyChange: vi.fn() };
  return w;
};
function ide() {
  const s = new IdeState(newProject());
  const f = s.project.forms[0];
  f.code = 'Private Sub Command1_Click()\nEnd Sub';
  f.controls.push(newControl(f, 'CommandButton', { left: 100, top: 100 }, null));
  s.setActiveView({ kind: 'code', itemId: f.id });
  return s;
}
afterEach(() => { document.body.innerHTML = ''; });

const GOOD = '```vb\nPrivate Sub Command1_Click()\n    MsgBox "Hi"\nEnd Sub\n```';
const BAD_SYNTAX = '```vb\nPrivate Sub Command1_Click()\n    If x Then\nEnd Sub\n```';

test('the check-and-fix round runs in the same waiting dialog, and its steps tick off there', async () => {
  const w = codeWin('Private Sub Command1_Click()\nEnd Sub');
  const { b, calls } = fakeBackend();
  const p = askAi(ide(), b, { codeWindowFor: () => w as any });
  await vi.waitFor(() => expect(btn('Ask AI')).toBeTruthy());
  (document.querySelector('.ai-prompt') as HTMLTextAreaElement).value = 'x';
  btn('Ask AI')!.click();
  await vi.waitFor(() => expect(calls).toHaveLength(1));
  const dialog = document.querySelector('.ai-stream')!.closest('.dlg98');
  expect(steps()).toEqual(['active: Write the answer', 'pending: Check the answer']);
  calls[0].resolve(BAD_SYNTAX);
  await vi.waitFor(() => expect(calls).toHaveLength(2));
  // the same dialog: not closed and opened again
  expect(document.querySelector('.ai-stream')!.closest('.dlg98')).toBe(dialog);
  expect(document.querySelectorAll('.ai-stream')).toHaveLength(1);
  expect(steps()[0]).toBe('done: Write the answer');
  expect(steps()[1]).toMatch(/^active: Check the answer – \d+ problems?, fixing$/);
  expect(btn('Wrap up')!.disabled).toBe(false);
  calls[1].resolve(GOOD);
  await vi.waitFor(() => expect(text()).toContain('AI Suggestion'));
  // the waiting dialog went before the preview
  expect(document.querySelector('.ai-stream')).toBeNull();
  btn('Cancel')!.click();
  await p;
});

test('Wrap up is for the request in flight: pressed in one round, it is back for the next', async () => {
  const w = codeWin('Private Sub Command1_Click()\nEnd Sub');
  const { b, calls } = fakeBackend();
  const p = askAi(ide(), b, { codeWindowFor: () => w as any });
  await vi.waitFor(() => expect(btn('Ask AI')).toBeTruthy());
  (document.querySelector('.ai-prompt') as HTMLTextAreaElement).value = 'x';
  btn('Ask AI')!.click();
  await vi.waitFor(() => expect(calls).toHaveLength(1));
  btn('Wrap up')!.click();
  expect(btn('Wrap up')!.disabled).toBe(true);
  await vi.waitFor(() => expect(calls).toHaveLength(2));   // the wrap-up request
  calls[1].resolve(BAD_SYNTAX);
  await vi.waitFor(() => expect(calls).toHaveLength(3));   // the check-and-fix round
  expect(btn('Wrap up')!.disabled).toBe(false);
  btn('Cancel')!.click();
  await vi.waitFor(() => expect(calls[2].opts.signal!.aborted).toBe(true));
  // a cancelled check round keeps the answer it had: the preview comes up with its problems
  await vi.waitFor(() => expect(text()).toContain('AI Suggestion'));
  btn('Cancel')!.click();
  await p;
});
