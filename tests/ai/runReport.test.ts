// @vitest-environment jsdom
// Ask AI's Debug mode for any form: input steps (parsed and played on a hidden copy), the run report, and an answer that is run
// before it is shown, so a fix that changes nothing goes back to the AI.
import { afterEach, beforeAll, expect, test, vi } from 'vitest';
import { askAi } from '../../src/ai/askDialog';
import { parseStep, parseSteps, playStep } from '../../src/ai/inputSteps';
import { registerAiOptionsTab } from '../../src/ai/optionsTab';
import { lastPower } from '../../src/ai/requestDialog';
import { autoSteps, runOutcome, runReport, runReportText } from '../../src/ai/runReport';
import { openTry, settle } from '../../src/ai/tryRun';
import type { Backend } from '../../src/backend/backend';
import { IdeState } from '../../src/ide/ideState';
import { newControl, newForm, newProject } from '../../src/model/controls';
import type { ControlType, Project } from '../../src/model/types';

beforeAll(() => registerAiOptionsTab({ loadSettings: async () => null, saveSettings: async () => {}, aiListModels: async () => [] } as any));
afterEach(() => { document.body.innerHTML = ''; lastPower.effort = 'normal'; lastPower.mode = 'change'; });

const CODE = [
  'Option Explicit',
  'Private gTotal As Long',
  'Private Sub cmdAdd_Click()',
  '    gTotal = gTotal + 2',
  '    lblTotal.Caption = CStr(gTotal)',
  'End Sub',
  'Private Sub cmdWarn_Click()',
  '    MsgBox "Total is " & gTotal',
  'End Sub',
  'Private Sub cmdExit_Click()',
  '    End',
  'End Sub',
].join('\n');
function form(code = CODE): Project {
  const p = newProject();
  const f = newForm('Form1', code);
  p.forms = [f];
  p.startupForm = 'Form1';
  const add = (type: Exclude<ControlType, 'Form'>, name: string, props: Record<string, unknown> = {}) => {
    const c = newControl(f, type, { left: 120, top: 120 + f.controls.length * 480, width: 1500, height: 400 }, null);
    c.name = name; Object.assign(c.props, props); f.controls.push(c);
    return c;
  };
  add('CommandButton', 'cmdAdd', { Caption: '&Add' });
  add('CommandButton', 'cmdWarn', { Caption: 'Warn' });
  add('CommandButton', 'cmdExit', { Caption: 'Exit' });
  add('Label', 'lblTotal', { Caption: '0' });
  return p;
}
const fast = { warmupMs: 50, stepMs: 50 };
const steps = (text: string) => parseSteps(text).steps!;

test('parseStep reads every step, by name or caption, with repeats and holds; other text is not a step', () => {
  expect(parseStep('click Add x2')).toMatchObject({ kind: 'click', control: 'Add', times: 2 });
  expect(parseStep('Click on "Add item" twice.')).toMatchObject({ kind: 'click', control: 'Add item', times: 2 });
  expect(parseStep('do dblclick lstNames')).toMatchObject({ kind: 'dblclick', control: 'lstNames', times: 1 });
  expect(parseStep('type txtName "Ola ""O"""')).toMatchObject({ kind: 'type', value: 'Ola "O"' });
  expect(parseStep('set chkAll to 1')).toMatchObject({ kind: 'set', control: 'chkAll', value: '1' });
  expect(parseStep('menu File > Open')).toMatchObject({ kind: 'menu', path: ['File', 'Open'] });
  expect(parseStep('press Space x3')).toMatchObject({ kind: 'key', code: 32, times: 3 });
  expect(parseStep('hold Left 1.5s')).toMatchObject({ kind: 'key', code: 37, holdMs: 1500 });
  expect(parseStep('key Hyper')).toBe('unknown key Hyper');
  expect(parseStep('then the total shows 4')).toBeNull();
  expect(parseSteps('click Add; click Add\nclick Warn').steps).toHaveLength(3);
  // one step VibeBasic cannot play: none are played (the text goes to the AI as it is)
  expect(parseSteps('click Add twice, then the total shows 4 instead of 2')).toEqual({ steps: null, bad: ['click Add twice, then the total shows 4 instead of 2'] });
});

test('playStep: keys reach an ordinary form, menus and check boxes fire their events', async () => {
  const p = form([
    'Option Explicit',
    'Private gLog As String',
    'Private Sub Form_KeyDown(KeyCode As Integer, Shift As Integer)',
    '    gLog = gLog & "D" & KeyCode & " "',
    'End Sub',
    'Private Sub Form_KeyPress(KeyAscii As Integer)',
    '    gLog = gLog & "P" & KeyAscii & " "',
    'End Sub',
    'Private Sub mnuOpen_Click()',
    '    gLog = gLog & "open "',
    'End Sub',
    'Private Sub chkAll_Click()',
    '    gLog = gLog & "chk" & chkAll.Value & " "',
    'End Sub',
  ].join('\n'));
  const f = p.forms[0];
  f.props.KeyPreview = true;
  const file = newControl(f, 'Menu', { left: 0, top: 0, width: 0, height: 0 }, null); file.name = 'mnuFile'; file.props.Caption = '&File'; file.parentId = null;
  const open = newControl(f, 'Menu', { left: 0, top: 0, width: 0, height: 0 }, null); open.name = 'mnuOpen'; open.props.Caption = '&Open...'; open.parentId = file.id;
  const chk = newControl(f, 'CheckBox', { left: 120, top: 2400, width: 1500, height: 300 }, null); chk.name = 'chkAll';
  f.controls.push(file, open, chk);
  const t = openTry(p, {} as Backend, document);
  try {
    await t.session.start();
    await settle(50);
    const log: string[] = [];
    for (const s of steps('key A\nmenu File > Open...\nset chkAll 1\nclick nothere')) await playStep(t, f, s, log);
    await settle(50);
    const v = t.session.moduleVariables('Form1').find(x => x.name === 'gLog')!.value;
    expect(v).toContain('D65 P97 ');
    expect(v).toContain('open ');
    expect(v).toContain('chk1 ');
    expect(log).toEqual(['  (there is no control nothere on Form1)']);
  } finally { t.dispose(); }
});

test('autoSteps clicks the controls the request names, else every button but Exit', () => {
  const f = form().forms[0];
  expect(autoSteps(f, 'the add button counts wrong').map(s => s.text)).toEqual(['click cmdAdd ("Add")']);
  expect(autoSteps(f, 'it is broken').map(s => s.text)).toEqual(['click cmdAdd ("Add")', 'click cmdWarn ("Warn")']);
});

test('a list in the automatic actions has its items picked; an item past the end is reported, not run', async () => {
  const p = form([
    'Option Explicit',
    'Private Sub Form_Load()',
    '    lstNames.AddItem "Ann"',
    '    lstNames.AddItem "Bo"',
    'End Sub',
    'Private Sub lstNames_Click()',
    '    lblTotal.Caption = lstNames.Text',
    'End Sub',
  ].join('\n'));
  const f = p.forms[0];
  f.controls = f.controls.filter(c => c.type !== 'CommandButton');
  const l = newControl(f, 'ListBox', { left: 120, top: 2400, width: 1500, height: 900 }, null); l.name = 'lstNames'; f.controls.push(l);
  expect(autoSteps(f, 'the names are wrong').map(s => s.text)).toEqual(['pick item 0 in lstNames', 'pick item 1 in lstNames', 'pick item 2 in lstNames']);
  const text = runReportText((await runReport(p, {} as Backend, document, { itemId: f.id, request: 'the names are wrong', ...fast }))!);
  expect(text).toContain('Pick item 0 in lstNames:\n  Controls that changed: lblTotal.Caption 0 -> "Ann"');
  expect(text).toContain('Pick item 1 in lstNames:\n  Controls that changed: lblTotal.Caption "Ann" -> "Bo"');
  expect(text).toContain('Pick item 2 in lstNames:\n  (lstNames has 2 items, so there is no item 2)');
  expect(text).not.toContain('run-time error');
});

test('runReport says what each action changed: variables, controls, MsgBox; the outcome compares runs', async () => {
  const p = form();
  const r = (await runReport(p, {} as Backend, document, { itemId: p.forms[0].id, request: 'the total is wrong', steps: steps('click Add x2\nclick Warn'), ...fast }))!;
  const text = runReportText(r);
  expect(text).toContain('played your steps to reproduce (Form1)');
  expect(text).toContain('At the start: lblTotal.Caption = 0');
  expect(text).toContain('Click Add x2:\n  Variables that changed: gTotal 0 -> 4\n  Controls that changed: lblTotal.Caption 0 -> 4');
  expect(text).toContain('Click Warn:\n  Nothing changed: no module-level variable of the form and no control value.\n  MsgBox: "Total is 4"');
  const again = (await runReport(p, {} as Backend, document, { itemId: p.forms[0].id, request: 'the total is wrong', steps: r.steps, ...fast }))!;
  expect(runOutcome(again)).toBe(runOutcome(r));
  const fixed = form(CODE.replace('gTotal + 2', 'gTotal + 1'));
  const after = (await runReport(fixed, {} as Backend, document, { itemId: fixed.forms[0].id, request: '', steps: r.steps, ...fast }))!;
  expect(runOutcome(after)).not.toBe(runOutcome(r));
});

test('a run-time error and a program that ends are in the report', async () => {
  const p = form(CODE.replace('gTotal + 2', 'gTotal \\ 0'));
  const text = runReportText((await runReport(p, {} as Backend, document, { itemId: p.forms[0].id, request: '', steps: steps('click Add\nclick Warn'), ...fast }))!);
  expect(text).toMatch(/Click Add:\n {2}It stopped with run-time error 11 \(Division by zero\) in cmdAdd_Click, line 4/);
  expect(text).not.toContain('Click Warn');
  const q = form();
  const ended = runReportText((await runReport(q, {} as Backend, document, { itemId: q.forms[0].id, request: '', steps: steps('click Exit\nclick Add'), ...fast }))!);
  expect(ended).toContain('Then the program ended by itself');
});

// the whole flow on a plain form: the run report goes with the request; an answer that changes nothing goes back to the AI
const NOFIX = 'Changed the comment only.\n```vb\nPrivate Sub cmdAdd_Click()\n    \' add one\n    gTotal = gTotal + 2\n    lblTotal.Caption = CStr(gTotal)\nEnd Sub\n```';
const FIX = 'It adds 2 instead of 1.\n```vb\nPrivate Sub cmdAdd_Click()\n    gTotal = gTotal + 1\n    lblTotal.Caption = CStr(gTotal)\nEnd Sub\n```';
function chat(replies: string[]) {
  return {
    loadSettings: async () => ({ baseUrl: 'http://x/v1', model: 'm', apiKey: '' }), saveSettings: async () => {}, aiListModels: async () => [],
    aiChat: vi.fn(async () => replies.shift() ?? FIX),
  } as unknown as Backend & { aiChat: ReturnType<typeof vi.fn> };
}
const btn = (label: string) => [...document.querySelectorAll<HTMLButtonElement>('.dlg98 button')].find(b => b.textContent === label);
const last = (b: { aiChat: ReturnType<typeof vi.fn> }, call: number) => (b.aiChat.mock.calls[call][3] as { content: string }[]).at(-1)!.content;
async function ask(p: Project, b: Backend, prompt: string, stepsText = '') {
  const s = new IdeState(p);
  const f = p.forms[0];
  s.setActiveView({ kind: 'code', itemId: f.id });
  const w = { getSource: () => f.code, getCursorLine: () => 4, applyChange: (a: number, z: number, t: string) => { f.code = f.code.slice(0, a) + t + f.code.slice(z); } };
  const done = askAi(s, b, { codeWindowFor: () => w as any });
  await vi.waitFor(() => expect(btn('Ask AI')).toBeTruthy());
  const box = document.querySelector('.ai-prompt') as HTMLTextAreaElement;
  box.value = prompt; box.dispatchEvent(new Event('input'));
  (document.querySelector('.ai-debug-steps') as HTMLTextAreaElement).value = stepsText;
  const probes = document.querySelector('.ai-probes') as HTMLSelectElement;
  probes.value = '0'; probes.dispatchEvent(new Event('change'));
  btn('Ask AI')!.click();
  return done;
}

test('Debug mode on a plain form: the run report goes along, and a fix that changes nothing is sent back before the preview', async () => {
  const p = form();
  const b = chat([NOFIX, FIX]);
  const done = ask(p, b, 'the total is wrong after I click Add', 'click Add x2');
  await vi.waitFor(() => expect(document.body.textContent).toContain('AI Suggestion'), { timeout: 15000 });
  expect(b.aiChat).toHaveBeenCalledTimes(2);
  const first = last(b, 0);
  expect(first).toContain('played your steps to reproduce (Form1)');
  expect(first).toContain('Controls that changed: lblTotal.Caption 0 -> 4');
  const second = last(b, 1);
  expect(second).toContain('When VibeBasic ran the program with your change, the same input did exactly the same as before:');
  expect(second).toContain('So your change does not fix it.');
  // the preview shows what the fix does now
  expect(document.body.textContent).toContain('VibeBasic ran the program with this change:');
  expect(document.body.textContent).toContain('lblTotal.Caption 0 -> 2');
  btn('OK')!.click();
  await done;
  expect(p.forms[0].code).toContain('gTotal = gTotal + 1');
}, 30000);

test('when every repair round still does the same, the preview says so', async () => {
  const p = form();
  const b = chat([NOFIX, NOFIX]);
  const done = ask(p, b, 'the add button is broken');
  await vi.waitFor(() => expect(document.body.textContent).toContain('AI Suggestion'), { timeout: 15000 });
  expect(b.aiChat).toHaveBeenCalledTimes(2);   // Effort Normal: one repair round
  expect(last(b, 0)).toContain('used it the way a user would (Form1)');
  expect(document.body.textContent).toContain('the same input did the same as before: the problem is probably still there');
  btn('Cancel')!.click();
  await done;
}, 30000);

test('when the run before showed nothing happening, the same again is not sent back to the AI', async () => {
  const p = form(CODE.replace('    lblTotal.Caption = CStr(gTotal)\n', '').replace('gTotal = gTotal + 2', 'Dim n As Long: n = 2').replace('MsgBox "Total is " & gTotal', 'gTotal = gTotal'));
  const b = chat([NOFIX.replace('gTotal = gTotal + 2\n    lblTotal.Caption = CStr(gTotal)', 'Dim n As Long: n = 3')]);
  const done = ask(p, b, 'the add button is broken');
  await vi.waitFor(() => expect(document.body.textContent).toContain('AI Suggestion'), { timeout: 15000 });
  expect(b.aiChat).toHaveBeenCalledTimes(1);
  expect(last(b, 0)).toContain('Nothing changed');
  expect(document.body.textContent).not.toContain('probably still there');
  btn('Cancel')!.click();
  await done;
}, 30000);

test('steps VibeBasic cannot play go to the AI as text, and the automatic actions run', async () => {
  const p = form();
  const b = chat([FIX]);
  const done = ask(p, b, 'the add button is broken', 'open it and press Add a couple of times');
  await vi.waitFor(() => expect(b.aiChat).toHaveBeenCalled(), { timeout: 15000 });
  const first = last(b, 0);
  expect(first).toContain("The user's steps to reproduce it:\nopen it and press Add a couple of times");
  expect(first).toContain('used it the way a user would (Form1)');
  expect(first).toContain('Click cmdAdd ("Add"):');
  await vi.waitFor(() => expect(document.body.textContent).toContain('AI Suggestion'), { timeout: 15000 });
  btn('Cancel')!.click();
  await done;
}, 30000);

