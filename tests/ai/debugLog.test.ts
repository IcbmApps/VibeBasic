// @vitest-environment jsdom
// Ask AI's Debug mode, part 5: the Debug log in the preview (what happened before the answer, in order, to read and copy), and
// the cause of an applied answer kept in the project's AI notes for the next request about the same thing.
import { afterEach, beforeAll, expect, test, vi } from 'vitest';
import { askAi } from '../../src/ai/askDialog';
import { earlierAttemptsText, rememberAnswer } from '../../src/ai/askMemory';
import { registerAiOptionsTab } from '../../src/ai/optionsTab';
import { showDebugLog } from '../../src/ai/previewDialogs';
import { lastPower } from '../../src/ai/requestDialog';
import type { Backend } from '../../src/backend/backend';
import { IdeState } from '../../src/ide/ideState';
import { newControl, newForm, newProject } from '../../src/model/controls';
import { parseProject, serializeProject } from '../../src/model/serialize';
import type { Project } from '../../src/model/types';

beforeAll(() => registerAiOptionsTab({ loadSettings: async () => null, saveSettings: async () => {}, aiListModels: async () => [] } as any));
afterEach(() => { document.body.innerHTML = ''; lastPower.effort = 'normal'; lastPower.mode = 'change'; });

const btn = (label: string) => [...document.querySelectorAll<HTMLButtonElement>('.dlg98 button')].find(b => b.textContent === label);
const T0 = new Date('2026-12-06T08:00:00Z');

test('a note keeps the cause in one line; the next request is told it and to start from it; the project file keeps it', () => {
  const p = newProject();
  rememberAnswer(p, 'f1', 'the total is wrong', ['cmdAdd_Click'], T0, '  The price is added twice:\n  once in AddItem and once in cmdAdd_Click.  ');
  rememberAnswer(p, 'f1', 'make it blue', [], T0, '   ');
  expect(p.aiNotes![0].cause).toBe('The price is added twice: once in AddItem and once in cmdAdd_Click.');
  expect(p.aiNotes![1]).not.toHaveProperty('cause');
  rememberAnswer(p, 'f1', 'long', [], T0, 'x'.repeat(400));
  expect(p.aiNotes![2].cause).toHaveLength(300);
  const text = earlierAttemptsText([p.aiNotes![0]]);
  expect(text).toContain('1. "the total is wrong" (changed cmdAdd_Click)\n   The cause that answer gave: The price is added twice: once in AddItem and once in cmdAdd_Click.');
  expect(text).toContain('Start from the cause given before');
  expect(earlierAttemptsText([p.aiNotes![1]])).not.toContain('Start from the cause');
  const back = parseProject(serializeProject(p));
  expect(back.aiNotes![0].cause).toBe(p.aiNotes![0].cause);
  // a note whose cause is not text is not read
  const raw = JSON.parse(serializeProject(p));
  raw.aiNotes[0].cause = 42;
  expect(parseProject(JSON.stringify(raw)).aiNotes).toHaveLength(2);
});

test('the Debug log dialog shows the text, Copy copies it, Close closes it', async () => {
  const copy = vi.fn();
  const done = showDebugLog(document, { text: 'The request\nthe total is wrong', copy });
  await vi.waitFor(() => expect(btn('Copy')).toBeTruthy());
  expect(document.querySelector('.ai-debug-log')!.textContent).toBe('The request\nthe total is wrong');
  btn('Copy')!.click();
  await vi.waitFor(() => expect(copy).toHaveBeenCalledWith('The request\nthe total is wrong'));
  await vi.waitFor(() => expect(btn('Close')).toBeTruthy());
  btn('Close')!.click();
  await done;
  expect(document.querySelector('.ai-debug-log')).toBeNull();
});

// a plain form whose Add button adds 2 instead of 1
const CODE = [
  'Option Explicit',
  'Private gTotal As Long',
  'Private Sub cmdAdd_Click()',
  '    gTotal = gTotal + 2',
  '    lblTotal.Caption = CStr(gTotal)',
  'End Sub',
].join('\n');
function form(): Project {
  const p = newProject();
  const f = newForm('Form1', CODE);
  p.forms = [f];
  p.startupForm = 'Form1';
  const add = newControl(f, 'CommandButton', { left: 120, top: 120, width: 1500, height: 400 }, null); add.name = 'cmdAdd'; add.props.Caption = 'Add';
  const lbl = newControl(f, 'Label', { left: 120, top: 700, width: 1500, height: 400 }, null); lbl.name = 'lblTotal'; lbl.props.Caption = '0';
  f.controls.push(add, lbl);
  return p;
}
const PROBE = 'I need to see it.\nPROBE\ntrace cmdAdd_Click\nclick cmdAdd\n? gTotal\nEND PROBE';
const NOFIX = 'The label is not refreshed.\n```vb\nPrivate Sub cmdAdd_Click()\n    gTotal = gTotal + 2\n    lblTotal.Caption = CStr(gTotal)\n    lblTotal.Refresh\nEnd Sub\n```';
const FIX = 'cmdAdd_Click adds 2 instead of 1.\n```vb\nPrivate Sub cmdAdd_Click()\n    gTotal = gTotal + 1\n    lblTotal.Caption = CStr(gTotal)\nEnd Sub\n```';

test('after a Debug request the preview has a Debug log: the request, the run, the probe, each answer and its check, in order; OK keeps the cause', async () => {
  const p = form();
  const clipboardSetText = vi.fn(async () => {});
  const replies = [PROBE, NOFIX, FIX];
  const b = { loadSettings: async () => ({ baseUrl: 'http://x/v1', model: 'm', apiKey: '' }), saveSettings: async () => {}, aiListModels: async () => [],
    aiChat: vi.fn(async () => replies.shift() ?? FIX), clipboardSetText } as unknown as Backend;
  const s = new IdeState(p);
  const f = p.forms[0];
  s.setActiveView({ kind: 'code', itemId: f.id });
  const w = { getSource: () => f.code, getCursorLine: () => 4, applyChange: (a: number, z: number, t: string) => { f.code = f.code.slice(0, a) + t + f.code.slice(z); } };
  const done = askAi(s, b, { codeWindowFor: () => w as any });
  await vi.waitFor(() => expect(btn('Ask AI')).toBeTruthy());
  const box = document.querySelector('.ai-prompt') as HTMLTextAreaElement;
  box.value = 'the total is wrong after I click Add'; box.dispatchEvent(new Event('input'));
  (document.querySelector('.ai-debug-steps') as HTMLTextAreaElement).value = 'click Add';
  btn('Ask AI')!.click();
  await vi.waitFor(() => expect(btn('Debug log...')).toBeTruthy(), { timeout: 20000 });
  btn('Debug log...')!.click();
  await vi.waitFor(() => expect(document.querySelector('.ai-debug-log')).toBeTruthy());
  const log = document.querySelector('.ai-debug-log')!.textContent!;
  const order = ['The request\nthe total is wrong after I click Add\nSteps to reproduce:\nclick Add',
    'VibeBasic ran the program first\nWhat happened when VibeBasic ran a copy of the program and played your steps to reproduce (Form1):',
    'The AI asked to look first (probe 1 of 2)\ntrace cmdAdd_Click\nclick cmdAdd\n? gTotal',
    'What the probe showed\nWhat happened when VibeBasic ran your probe',
    "The AI's answer\nThe label is not refreshed.",
    'VibeBasic ran the program with this answer\nWhen VibeBasic ran the program with your change, the same input did exactly the same as before:',
    "The AI's answer\ncmdAdd_Click adds 2 instead of 1.",
    'VibeBasic ran the program with this answer\nVibeBasic ran the program with this change:\nclick Add: lblTotal.Caption 0 -> 1'];
  let at = -1;
  for (const part of order) {
    const i = log.indexOf(part, at + 1);
    expect(i, part).toBeGreaterThan(at);
    at = i;
  }
  btn('Copy')!.click();
  await vi.waitFor(() => expect(clipboardSetText).toHaveBeenCalledWith(log));
  await vi.waitFor(() => expect(btn('Close')).toBeTruthy());
  btn('Close')!.click();
  // back in the preview: OK applies the fix and keeps its cause
  await vi.waitFor(() => expect(btn('OK')).toBeTruthy());
  btn('OK')!.click();
  await done;
  expect(f.code).toContain('gTotal = gTotal + 1');
  expect(p.aiNotes!.at(-1)).toMatchObject({ request: 'the total is wrong after I click Add', cause: 'cmdAdd_Click adds 2 instead of 1.' });
}, 40000);

test('outside Debug mode the preview has no Debug log', async () => {
  const p = form();
  const b = { loadSettings: async () => ({ baseUrl: 'http://x/v1', model: 'm', apiKey: '' }), saveSettings: async () => {}, aiListModels: async () => [],
    aiChat: vi.fn(async () => FIX) } as unknown as Backend;
  const s = new IdeState(p);
  const f = p.forms[0];
  s.setActiveView({ kind: 'code', itemId: f.id });
  const w = { getSource: () => f.code, getCursorLine: () => 4, applyChange: (a: number, z: number, t: string) => { f.code = f.code.slice(0, a) + t + f.code.slice(z); } };
  const done = askAi(s, b, { codeWindowFor: () => w as any });
  await vi.waitFor(() => expect(btn('Ask AI')).toBeTruthy());
  const box = document.querySelector('.ai-prompt') as HTMLTextAreaElement;
  box.value = 'make the label count by one'; box.dispatchEvent(new Event('input'));
  btn('Ask AI')!.click();
  await vi.waitFor(() => expect(btn('OK')).toBeTruthy(), { timeout: 10000 });
  expect(btn('Debug log...')).toBeUndefined();
  btn('OK')!.click();
  await done;
  expect(p.aiNotes!.at(-1)).not.toHaveProperty('cause');
}, 20000);
