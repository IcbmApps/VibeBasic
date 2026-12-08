// @vitest-environment jsdom
// A form answer whose apply fails is not remembered as applied; Copy in the AI log with no clipboard leaves no unhandled rejection.
import { afterEach, expect, test, vi } from 'vitest';
import { runFormConversation } from '../../src/ai/askDialog';
import { addAiLogEntry, showAiLog } from '../../src/ai/aiLog';
import type { Backend } from '../../src/backend/backend';
import { IdeState } from '../../src/ide/ideState';
import { newProject } from '../../src/model/controls';

const btn = (label: string) => [...document.querySelectorAll<HTMLButtonElement>('.dlg98 button')].find(b => b.textContent === label);
afterEach(() => { document.body.innerHTML = ''; });

test('an answer that cannot be applied does not call onApplied and is not applied', async () => {
  const s = new IdeState(newProject());
  vi.spyOn(s.stack, 'execute').mockImplementation(() => { throw new Error('cannot apply'); });
  const b = {
    loadSettings: async () => null, saveSettings: async () => {}, aiListModels: async () => [],
    aiChat: vi.fn(async () => '{"ops":[{"op":"form","props":{"Caption":"Hello"}}]}'),
  } as unknown as Backend;
  const onApplied = vi.fn();
  const done = runFormConversation({ ide: s, backend: b, settings: { baseUrl: 'http://x/v1', model: 'm', apiKey: '', thinking: 'server', formPicture: 'off', effort: 'quick' }, doc: document },
    { first: [{ role: 'user', content: 'x' }], itemId: s.project.forms[0].id, noPreview: true, onApplied });
  await vi.waitFor(() => expect(document.body.textContent).toContain('cannot apply'));
  btn('OK')!.click();
  // reported as not applied, so Ask AI neither logs "Applied" nor runs what follows an applied answer
  expect(await done).toBe(false);
  expect(onApplied).not.toHaveBeenCalled();
});

// vitest fails the run on an unhandled rejection
test('Copy metadata with a failing clipboard is caught', async () => {
  addAiLogEntry({ mode: 'code', model: 'm', seconds: 1, status: 'ok', sent: 'x', reply: '', reasoning: '' });
  const copy = vi.fn(() => Promise.reject(new Error('no clipboard')));
  const shown = showAiLog(document, copy);
  btn('Copy metadata')!.click();
  await vi.waitFor(() => expect(copy).toHaveBeenCalled());
  await new Promise(r => setTimeout(r, 20));
  btn('Close')!.click();
  await shown;
});
