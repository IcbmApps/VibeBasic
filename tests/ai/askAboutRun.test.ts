// @vitest-environment jsdom
// Ask AI's Debug mode, part 6: Run > Ask AI About What Just Happened. While the program runs from the IDE, the user's input is
// recorded as steps (run/inputRecorder.ts); asking pauses the program and opens Ask AI in Debug mode with those steps, the values
// and the last Debug.Print lines, and a fix is applied with Edit and Continue.
import { afterEach, beforeAll, expect, test, vi } from 'vitest';
import { askAiAboutRun, runContextText } from '../../src/ai/askDialog';
import { registerAiOptionsTab } from '../../src/ai/optionsTab';
import { lastPower } from '../../src/ai/requestDialog';
import type { Backend } from '../../src/backend/backend';
import { openCodeWindow, type CodeWindow } from '../../src/ide/codeWindow';
import { IdeState } from '../../src/ide/ideState';
import { RunController } from '../../src/ide/runController';
import { newControl, newForm, newProject } from '../../src/model/controls';
import type { ControlDef, FormDef } from '../../src/model/types';
import { InlineFormHost } from '../../src/run/inlineFormHost';
import { InputRecorder, keyName } from '../../src/run/inputRecorder';

const rect = { x: 0, y: 0, top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0, toJSON() {} };
Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
Range.prototype.getBoundingClientRect = () => rect as DOMRect;
beforeAll(() => registerAiOptionsTab({ loadSettings: async () => null, saveSettings: async () => {}, aiListModels: async () => [] } as any));
afterEach(() => { document.body.innerHTML = ''; lastPower.mode = 'change'; lastPower.effort = 'normal'; });

function formWith(...defs: [string, string, Record<string, unknown>?][]): FormDef {
  const f = newForm('Form1', '');
  for (const [type, name, props] of defs) {
    const c = newControl(f, type as ControlDef['type'], { left: 120, top: 120 + f.controls.length * 480, width: 1500, height: 400 }, null);
    c.name = name; Object.assign(c.props, props ?? {}); f.controls.push(c);
  }
  return f;
}
const ctl = (f: FormDef, name: string) => f.controls.find(c => c.name === name)!;

test('the recorder turns input into steps: clicks, typing as one step, lists, check boxes, menus, keys, waits, the last 30 s', () => {
  let now = 0;
  const r = new InputRecorder(() => now);
  const f = formWith(['CommandButton', 'cmdAdd'], ['TextBox', 'txtName'], ['ListBox', 'lstNames'], ['CheckBox', 'chkAll'], ['Menu', 'mnuFile', { Caption: '&File' }], ['Menu', 'mnuOpen', { Caption: '&Open...' }]);
  ctl(f, 'mnuOpen').parentId = ctl(f, 'mnuFile').id;
  const at = (ms: number) => { now = ms; };
  at(1000); r.note(f, ctl(f, 'cmdAdd'), { t: 'event', id: ctl(f, 'cmdAdd').id, event: 'Click', args: [] });
  at(1200); r.note(f, ctl(f, 'txtName'), { t: 'event', id: ctl(f, 'txtName').id, event: 'Change', args: [], state: { Text: 'O' } });
  at(1300); r.note(f, ctl(f, 'txtName'), { t: 'state', id: ctl(f, 'txtName').id, props: { Text: 'Ol' } });
  at(1400); r.note(f, ctl(f, 'txtName'), { t: 'event', id: ctl(f, 'txtName').id, event: 'Change', args: [], state: { Text: 'Ola "O"' } });
  at(1500); r.note(f, ctl(f, 'txtName'), { t: 'event', id: ctl(f, 'txtName').id, event: 'KeyDown', args: [65, 0] });   // in the text
  at(4000); r.note(f, ctl(f, 'lstNames'), { t: 'event', id: ctl(f, 'lstNames').id, event: 'Click', args: [], state: { ListIndex: 2 } });
  at(4100); r.note(f, ctl(f, 'chkAll'), { t: 'event', id: ctl(f, 'chkAll').id, event: 'Click', args: [], state: { Value: 1 } });
  at(4200); r.note(f, ctl(f, 'mnuOpen'), { t: 'event', id: ctl(f, 'mnuOpen').id, event: 'Click', args: [] });
  at(4300); r.note(f, null, { t: 'event', id: 'form', event: 'KeyDown', args: [39, 0] });
  at(4400); r.note(f, null, { t: 'event', id: 'form', event: 'KeyDown', args: [39, 0] });
  at(4500); r.note(f, null, { t: 'event', id: 'form', event: 'KeyDown', args: [39, 0] });
  at(4600); r.note(f, null, { t: 'event', id: 'form', event: 'KeyDown', args: [255, 0] });   // a key the steps cannot name
  at(20000); r.note(f, ctl(f, 'cmdAdd'), { t: 'event', id: ctl(f, 'cmdAdd').id, event: 'DblClick', args: [] });
  at(25000);
  expect(r.recent()).toEqual({ form: 'Form1', steps: [
    'click cmdAdd', 'type txtName "Ola ""O"""', 'wait 2.6', 'set lstNames 2', 'set chkAll 1', 'menu File > Open...', 'key Right x3', 'wait 5', 'dblclick cmdAdd',
  ] });
  // 30 seconds later only the last one is left
  at(45000);
  expect(r.recent().steps).toEqual(['dblclick cmdAdd']);
  expect([keyName(37), keyName(65), keyName(53), keyName(113), keyName(255)]).toEqual(['Left', 'A', '5', 'F2', null]);
});

test('the recorder: GameView keys held and tapped, mouse clicks, right clicks and drags', () => {
  let now = 0;
  const r = new InputRecorder(() => now);
  const f = formWith(['GameView', 'Game1']);
  const g = ctl(f, 'Game1');
  const ua = (ms: number, a: Record<string, unknown>) => { now = ms; r.note(f, g, { t: 'state', id: g.id, props: { UserAction: JSON.stringify(a) } }); };
  ua(0, { verb: 'key', code: 39, down: true });
  ua(100, { verb: 'key', code: 39, down: true });   // repeats while held
  ua(1300, { verb: 'key', code: 39, down: false });
  ua(1400, { verb: 'key', code: 32, down: true });
  ua(1450, { verb: 'key', code: 32, down: false });
  ua(1500, { verb: 'mouse', kind: 'down', button: 1, x: 300.4, y: 200 });
  ua(1550, { verb: 'mouse', kind: 'move', button: 1, x: 301, y: 201 });
  ua(1600, { verb: 'mouse', kind: 'up', button: 1, x: 302, y: 201 });
  ua(1700, { verb: 'mouse', kind: 'down', button: 2, x: 50, y: 60 });
  ua(1750, { verb: 'mouse', kind: 'up', button: 2, x: 50, y: 60 });
  ua(1800, { verb: 'mouse', kind: 'down', button: 1, x: 100, y: 100 });
  ua(1900, { verb: 'mouse', kind: 'up', button: 1, x: 200, y: 150 });
  ua(2000, { verb: 'blur' });
  expect(r.recent().steps).toEqual(['hold Right 1.3s', 'key Space', 'mouse click 300, 200', 'mouse right 50, 60', 'mouse drag 100, 100 to 200, 150']);
});

test('runContextText says what goes along', () => {
  expect(runContextText({ itemId: 'x', steps: ['click cmdAdd'], values: ['Form1.gTotal = 4'], printed: ['added 2'] })).toBe([
    'The user paused the running program to ask this, right after it happened.',
    'Values when it was paused (module-level variables):', '  Form1.gTotal = 4',
    'Its last Debug.Print lines:', '  added 2',
    "The user's input in the last 30 seconds is in the steps to reproduce; VibeBasic plays them on a copy of the program.",
  ].join('\n'));
  expect(runContextText({ itemId: 'x', steps: [], values: [], printed: [] })).toBe('The user paused the running program to ask this, right after it happened.');
});

const CODE = [
  'Option Explicit',
  'Private gTotal As Long',
  'Private Sub cmdAdd_Click()',
  '    gTotal = gTotal + 2',
  '    Debug.Print "added, total "; gTotal',
  '    lblTotal.Caption = CStr(gTotal)',
  'End Sub',
].join('\n');
const FIX = 'cmdAdd_Click adds 2 instead of 1.\n```vb\nPrivate Sub cmdAdd_Click()\n    gTotal = gTotal + 1\n    Debug.Print "added, total "; gTotal\n    lblTotal.Caption = CStr(gTotal)\nEnd Sub\n```';

test('Ask AI About What Just Happened: the clicks made while it ran, the values and Debug.Print go along; OK fixes it and the program goes on', async () => {
  const p = newProject();
  const f = formWith(['CommandButton', 'cmdAdd', { Caption: 'Add' }], ['Label', 'lblTotal', { Caption: '0' }]);
  f.code = CODE;
  p.forms = [f];
  p.startupForm = 'Form1';
  const ide = new IdeState(p);
  const mdi = document.body.appendChild(document.createElement('div'));
  const layer = document.body.appendChild(document.createElement('div'));
  const aiChat = vi.fn(async () => FIX);
  const backend = { loadSettings: async () => ({ baseUrl: 'http://x/v1', model: 'm', apiKey: '' }), saveSettings: async () => {}, aiListModels: async () => [], aiChat } as unknown as Backend;
  const wins = new Map<string, CodeWindow>();
  const openCode = (id: string) => { const w = wins.get(id) ?? openCodeWindow(ide, id, { mdiHost: mdi }); wins.set(id, w); return w; };
  const printed: string[] = [];
  const rc = new RunController(ide, () => new InlineFormHost(layer), openCode, { doc: document, immediate: { print: t => { printed.push(t); }, show() {}, focus() {} } });
  await rc.start(false);
  const add = await vi.waitFor(() => { const b = [...layer.querySelectorAll<HTMLElement>('button, .cmd98, [role=button]')].find(e => e.textContent?.includes('Add')); expect(b).toBeTruthy(); return b!; });
  add.click(); add.click();
  await vi.waitFor(() => expect(printed.join('')).toContain('total  4'));
  rc.breakNow();
  await vi.waitFor(() => expect(ide.mode).toBe('break'));
  const ctx = rc.runContext()!;
  expect(ctx).toMatchObject({ itemId: f.id, steps: ['click cmdAdd', 'click cmdAdd'] });
  expect(ctx.values).toContain('Form1.gTotal = 4');
  expect(ctx.printed).toEqual(['added, total  2 ', 'added, total  4 ']);
  const btn = (label: string) => [...document.querySelectorAll<HTMLButtonElement>('.dlg98 button')].find(b => b.textContent === label);
  const flow = askAiAboutRun(ide, backend, ctx, { openCode, continueAfterFix: () => rc.start(false) }, document);
  await vi.waitFor(() => expect(btn('Ask AI')).toBeTruthy());
  expect((document.querySelector('.ai-mode') as HTMLSelectElement).value).toBe('debug');
  expect((document.querySelector('.ai-debug-steps') as HTMLTextAreaElement).value).toBe('click cmdAdd\nclick cmdAdd');
  expect(document.querySelector('.ai-from-run')!.textContent).toContain('The program is paused.');
  const box = document.querySelector('.ai-prompt') as HTMLTextAreaElement;
  box.value = 'why is the total 4 after two clicks?'; box.dispatchEvent(new Event('input'));
  const probes = document.querySelector('.ai-probes') as HTMLSelectElement;
  probes.value = '0'; probes.dispatchEvent(new Event('change'));
  btn('Ask AI')!.click();
  await vi.waitFor(() => expect(document.body.textContent).toContain('AI Suggestion'), { timeout: 20000 });
  const sent = (aiChat.mock.calls[0] as unknown[])[3] as { content: string }[];
  const user = sent.at(-1)!.content;
  expect(user).toContain("The user's steps to reproduce it:\nclick cmdAdd\nclick cmdAdd");
  expect(user).toContain('played your steps to reproduce (Form1)');
  expect(user).toContain('Values when it was paused (module-level variables):\n  Form1.gTotal = 4');
  expect(user).toContain('Its last Debug.Print lines:\n  added, total  2 \n  added, total  4 ');
  expect(lastPower.mode).toBe('change');   // Debug mode from the run is for that request only
  await vi.waitFor(() => expect(btn('OK')).toBeTruthy());
  btn('OK')!.click();
  await flow;
  expect(f.code).toContain('gTotal = gTotal + 1');
  expect(ide.mode).toBe('run');   // Edit and Continue: the program goes on with the fix
  const again = [...layer.querySelectorAll<HTMLElement>('button, .cmd98, [role=button]')].find(e => e.textContent?.includes('Add'))!;
  await vi.waitFor(() => expect(rc.session?.program.state).not.toBe('break'), { timeout: 3000 });
  again.click();
  await vi.waitFor(() => expect(printed.join('')).toContain('total  5'));
  rc.end();
}, 40000);
