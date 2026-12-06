// @vitest-environment jsdom
// An event procedure declared with other parameters than its event passes (`Game1_Tick()` for Tick(ByVal DeltaTime As Single))
// is VB6's compile error "Procedure declaration does not match description of event ...", found before the program starts.
// Before, it ran and the program ended silently the first time the event fired (error 450 binding the arguments, no break).
import { afterEach, expect, test } from 'vitest';
import { probeGame, probeText } from '../../src/ai/gameProbe';
import { openTry } from '../../src/ai/tryRun';
import type { Backend } from '../../src/backend/backend';
import { VBSyntaxError } from '../../src/lang/errors';
import { newControl, newForm, newProject } from '../../src/model/controls';
import type { ControlType, Project } from '../../src/model/types';
import { InlineFormHost } from '../../src/run/inlineFormHost';
import { RunSession } from '../../src/run/session';

afterEach(() => { document.body.innerHTML = ''; });

const MISMATCH = 'Procedure declaration does not match description of event or procedure having the same name';

/** Form1 with one control of `type` named `name` (`index`: a control array element) and `code`. */
function project(type: ControlType, name: string, code: string[], index: number | null = null): Project {
  const p = newProject();
  p.forms = [newForm('Form1', code.join('\n'))];
  p.startupForm = 'Form1';
  const c = newControl(p.forms[0], type as Exclude<ControlType, 'Form'>, { left: 0, top: 0, width: 4800, height: 3600 }, null);
  c.name = name;
  c.index = index;
  p.forms[0].controls.push(c);
  return p;
}

/** The compile error the IDE run (F5) gets when it makes the session, or null when the program compiles. */
function compileError(p: Project): VBSyntaxError | null {
  try {
    new RunSession(p, new InlineFormHost(document.body.appendChild(document.createElement('div'))), { onEnded: () => {}, onBreak: async () => 'end' } as never, 'ide');
    return null;
  } catch (e) {
    if (e instanceof VBSyntaxError) return e;
    throw e;
  }
}

test('Game1_Tick() on a GameView: compile error naming the procedure and the parameters Tick passes', () => {
  const e = compileError(project('GameView', 'Game1', ['Option Explicit', 'Private Sub Game1_Tick()', '    Debug.Print 1', 'End Sub']));
  expect(e?.message).toBe(`${MISMATCH}: Game1_Tick needs (ByVal DeltaTime As Single).`);
  expect(e?.moduleName).toBe('Form1');
  expect(e?.line).toBe(2);
});

test('cmd_Click(x As Integer) on a CommandButton: compile error, Click passes nothing', () => {
  const e = compileError(project('CommandButton', 'cmd', ['Private Sub cmd_Click(x As Integer)', 'End Sub']));
  expect(e?.message).toBe(`${MISMATCH}: cmd_Click needs ().`);
  expect(e?.line).toBe(1);
});

test('matching declarations compile: names may differ, a control array takes Index first, the form its own events', () => {
  expect(compileError(project('GameView', 'Game1', ['Private Sub Game1_Tick(ByVal dt As Single)', 'End Sub',
    'Private Sub Game1_MouseDown(Button As Integer, Shift As Integer, X As Single, Y As Single)', 'End Sub',
    'Private Sub Form_Load()', 'End Sub', 'Private Sub Form_Unload(Cancel As Integer)', 'End Sub']))).toBeNull();
  expect(compileError(project('CommandButton', 'cmd', ['Private Sub cmd_Click(Index As Integer)', 'End Sub'], 0))).toBeNull();
  // procedures that only look like event procedures are left alone: no such control, no such event, a Function
  expect(compileError(project('CommandButton', 'cmd', ['Private Sub other_Click(x As Integer)', 'End Sub',
    'Private Sub cmd_Pressed(x As Integer)', 'End Sub', 'Private Function cmd_Click2(x As Integer) As Integer', 'End Function']))).toBeNull();
});

test('a control array element without Index, a form event with parameters, a wrong declared type: compile errors', () => {
  expect(compileError(project('CommandButton', 'cmd', ['Private Sub cmd_Click()', 'End Sub'], 0))?.message)
    .toBe(`${MISMATCH}: cmd_Click needs (Index As Integer).`);
  expect(compileError(project('CommandButton', 'cmd', ['Private Sub Form_Load(Index As Integer)', 'End Sub']))?.message)
    .toBe(`${MISMATCH}: Form_Load needs ().`);
  expect(compileError(project('TextBox', 'txt', ['Private Sub txt_KeyPress(KeyAscii As String)', 'End Sub']))?.message)
    .toBe(`${MISMATCH}: txt_KeyPress needs (KeyAscii As Integer).`);
});

test('the hidden try run (Test and Fix the Program, the AI checks) reports it as the error found instead of ending silently', async () => {
  const p = project('GameView', 'Game1', ['Private Sub Form_Load()', '    Game1.Running = True', 'End Sub', 'Private Sub Game1_Tick()', 'End Sub']);
  const t = openTry(p, {} as Backend, document);
  try {
    await t.session.start().catch(() => {});
    expect(t.found()).toEqual({ itemId: p.forms[0].id, vars: [],
      error: { number: 0, description: `${MISMATCH}: Game1_Tick needs (ByVal DeltaTime As Single).`, compile: true, line: 4, procName: 'Game1_Tick' } });
    expect(t.ended()).toBe(true);
  } finally { t.dispose(); }
  // and Ask AI's game probe tells the model
  const r = await probeGame(p, {} as Backend, document, 'click the unit', { warmupMs: 50, stepMs: 50 });
  expect(probeText(r!)).toContain(`It stopped with compile error (${MISMATCH}: Game1_Tick needs (ByVal DeltaTime As Single).) in Game1_Tick, line 4 before any input.`);
});
