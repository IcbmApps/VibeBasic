// @vitest-environment jsdom
// Review round 10 (run objects): RichTextBox SelStart / SelLength / Text as VB6 has them, Screen.TwipsPerPixelX/Y, and the
// inline Print Preview closed while its pages are still being drawn.
import { afterEach, beforeEach, expect, test } from 'vitest';
import { newControl, newForm, newProject } from '../../src/model/controls';
import type { ControlType, PropValue } from '../../src/model/types';
import { InlineFormHost } from '../../src/run/inlineFormHost';
import { RunSession } from '../../src/run/session';

let container: HTMLElement;
let session: RunSession | undefined;
beforeEach(() => { container = document.createElement('div'); document.body.appendChild(container); });
afterEach(() => { if (session && session.state !== 'ended') session.end(); session = undefined; document.body.innerHTML = ''; });
const tick = () => new Promise(r => setTimeout(r, 0));

async function run(body: string, controls: [Exclude<ControlType, 'Form'>, string, Record<string, PropValue>?][] = []): Promise<string[]> {
  const p = newProject();
  p.forms = [newForm('Form1', `Private Sub Form_Load()\n${body}\nEnd Sub\n`)];
  p.startupForm = 'Form1';
  for (const [type, name, props] of controls) {
    const c = newControl(p.forms[0], type, { left: 120, top: 120 }, null);
    c.name = name; Object.assign(c.props, props ?? {});
    p.forms[0].controls.push(c);
  }
  const out: string[] = [];
  session = new RunSession(p, new InlineFormHost(container), {
    debugPrint: t => { out.push(t); }, onBreak: async () => 'end', onEnded: () => {},
    readFile: async () => { throw new Error('ENOENT'); }, appPath: '/app',
  }, 'ide');
  await session.start();
  for (let i = 0; i < 30; i++) await tick();
  return out;
}

test('RichTextBox: SelStart past the end goes to the end, below 0 is 380; a new SelStart or Text is an insertion point', async () => {
  const out = await run([
    'On Error Resume Next',
    'R.Text = "Hello world"',
    'R.SelStart = 1000: Debug.Print R.SelStart; Err.Number',
    'R.SelStart = -1: Debug.Print Err.Number; R.SelStart: Err.Clear',
    'R.SelLength = -1: Debug.Print Err.Number: Err.Clear',
    'R.SelStart = 6: R.SelLength = 50: Debug.Print R.SelLength; R.SelText',
    'R.SelStart = 2: Debug.Print R.SelLength',
    'R.SelStart = 6: R.SelLength = 5: R.Text = "abc": Debug.Print R.SelStart; R.SelLength',
  ].join('\n'), [['RichTextBox', 'R']]);
  expect(out).toEqual([' 11  0 ', ' 380  11 ', ' 380 ', ' 5 world', ' 0 ', ' 0  0 ']);
});

test('Screen.TwipsPerPixelX / Y are 15 and read-only', async () => {
  const out = await run('On Error Resume Next\nDebug.Print Screen.TwipsPerPixelX; Screen.TwipsPerPixelY\nScreen.TwipsPerPixelX = 1\nDebug.Print Err.Number');
  expect(out).toEqual([' 15  15 ', ' 383 ']);
});

test('Screen.FontCount / Fonts(i) list the known fonts; App.HelpFile and App.TaskVisible read and write', async () => {
  const out = await run([
    'On Error Resume Next',
    'Debug.Print Screen.FontCount > 0; Screen.Fonts(0); Screen.Fonts(Screen.FontCount - 1) <> ""',
    'x = Screen.Fonts(Screen.FontCount): Debug.Print Err.Number: Err.Clear',
    'Debug.Print App.HelpFile & "|"; App.TaskVisible',
    'App.HelpFile = "a.chm": App.TaskVisible = False',
    'Debug.Print App.HelpFile; App.TaskVisible'].join('\n'));
  expect(out).toEqual(['TrueMS Sans SerifTrue', ' 381 ', '|True', 'a.chmFalse']);
});

test('the inline Print Preview closed while its pages are drawn: no error, nothing left on screen', async () => {
  const host = new InlineFormHost(container);
  const job = { title: 'T', device: '', copies: 1, paperSize: 9, pages: [{ paperW: 794, paperH: 1123, left: 24, top: 24, w: 746, h: 1075, ops: [] }] };
  const done = host.printPages(job);
  const close = [...document.querySelectorAll<HTMLButtonElement>('.vb-print-bar button')].find(b => b.textContent === 'Close')!;
  close.click();   // before the page is drawn: the preview's `view` is not there yet
  await done;
  expect(document.querySelector('.vb-print-overlay')).toBeNull();
  expect(document.querySelector('.vb-print-root')).toBeNull();
});
