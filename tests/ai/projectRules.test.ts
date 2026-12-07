// @vitest-environment jsdom
// Project rules: written in Project Properties > AI (one undo step), saved with the project, and put in the system message of every
// AI request but probes.
import { afterEach, expect, test, vi } from 'vitest';
import { backendWithRules, withRules } from '../../src/ai/projectRules';
import { IdeState } from '../../src/ide/ideState';
import { showProjectProperties } from '../../src/ide/projectDialogs';
import { newProject } from '../../src/model/controls';
import { parseProject, serializeProject } from '../../src/model/serialize';

afterEach(() => { document.body.innerHTML = ''; });

test('the rules go into the system message (a new one when there is none), never into probes', async () => {
  expect(withRules([{ role: 'user', content: 'hi' }], '  ')).toEqual([{ role: 'user', content: 'hi' }]);
  const [sys, user] = withRules([{ role: 'system', content: 'You write VB6.' }, { role: 'user', content: 'Add a button' }], 'Comments in Norwegian.');
  expect(sys.content).toMatch(/^You write VB6\.\n\nProject rules from the user.*\nComments in Norwegian\.$/s);
  expect(user.content).toBe('Add a button');
  expect(withRules([{ role: 'user', content: 'x' }], 'R')[0]).toMatchObject({ role: 'system', content: expect.stringContaining('\nR') });
  const aiChat = vi.fn(async () => 'ok');
  let rules: string | undefined = 'Always WASD.';
  const b = backendWithRules({ aiChat, kind: 'browser' } as any, () => rules);
  expect(b.kind).toBe('browser');   // the rest of the backend is the same
  await b.aiChat('u', '', 'm', [{ role: 'user', content: 'q' }], 'low', { maxTokens: 8000 });
  await b.aiChat('u', '', 'm', [{ role: 'user', content: 'Reply with OK.' }], 'low', { maxTokens: 1 });
  rules = undefined;
  await b.aiChat('u', '', 'm', [{ role: 'user', content: 'q' }]);
  const sent = aiChat.mock.calls.map(c => (c as unknown[])[3] as { role: string }[]);
  expect(sent.map(m => m.length)).toEqual([2, 1, 1]);
  expect(sent[0][0]).toMatchObject({ role: 'system', content: expect.stringContaining('Always WASD.') });
});

test('Project Properties > AI sets the rules as one undo step; they are saved with the project', async () => {
  const ide = new IdeState(newProject());
  const p = showProjectProperties(ide);
  document.querySelectorAll<HTMLElement>('.dlg98 [role="tab"]').forEach(t => { if (t.textContent === 'AI') t.click(); });
  const area = document.querySelector<HTMLTextAreaElement>('.dlg98 textarea.ai-rules')!;
  area.value = '  Comments in Norwegian.\nNever change Form2.  ';
  [...document.querySelectorAll<HTMLButtonElement>('.dlg98 button')].find(x => x.textContent === 'OK')!.click();
  await p;
  expect(ide.project.aiRules).toBe('Comments in Norwegian.\nNever change Form2.');
  expect(parseProject(serializeProject(ide.project)).aiRules).toBe(ide.project.aiRules);
  ide.stack.undo();
  expect(ide.project.aiRules).toBeUndefined();
});
