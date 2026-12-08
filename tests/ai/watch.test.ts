// @vitest-environment jsdom
// Ask AI's Debug mode: values watched over time (watch.ts), in PROBE blocks (watch lines) and in the run report (the Watch box,
// else the variables the request names).
import { afterEach, expect, test } from 'vitest';
import { findProbe, runProbe } from '../../src/ai/debugProbe';
import { parseSteps } from '../../src/ai/inputSteps';
import { runOutcome, runReport, runReportText, runShowsSomething } from '../../src/ai/runReport';
import { MAX_ENTRIES, MAX_WATCH, namedVariables, parseWatch, watchLine } from '../../src/ai/watch';
import type { Backend } from '../../src/backend/backend';
import { newControl, newForm, newProject } from '../../src/model/controls';
import type { Project } from '../../src/model/types';

afterEach(() => { document.body.innerHTML = ''; });

test('watchLine merges equal neighbours with their time span and puts the input between bars', () => {
  const s = (pairs: [number, string][]) => pairs.map(([ms, value]) => ({ ms, value }));
  expect(watchLine(s([[0, '0'], [100, '0'], [200, '0']]))).toBe('0 the whole time (3 samples, 0.0-0.2 s)');
  expect(watchLine(s([[0, '0'], [100, '0'], [200, '1'], [300, '2'], [400, '4'], [500, '4']]), [{ ms: 150, label: 'click Add' }]))
    .toBe('0 (0.0-0.1 s) | click Add | 1, 2, 4 (0.4-0.5 s)');
  expect(watchLine([])).toBe('(no sample: the program stopped first)');
  const many = watchLine(s(Array.from({ length: 100 }, (_, i) => [i * 100, String(i)] as [number, string])));
  expect(many.split(', ')).toHaveLength(MAX_ENTRIES);
  expect(many).toContain('... 71 more ...');
  expect(many.startsWith('0, 1, 2')).toBe(true);
  expect(many.endsWith('98, 99')).toBe(true);
});

test('parseWatch keeps at most 8 different expressions; namedVariables finds the variables a request names', () => {
  expect(parseWatch(['gSpeed', ' gspeed ', 'Player.X']).exprs).toEqual(['gSpeed', 'Player.X']);
  const ten = parseWatch(Array.from({ length: 10 }, (_, i) => `v${i}`));
  expect(ten.exprs).toHaveLength(MAX_WATCH);
  expect(ten.bad).toEqual(['only 8 expressions are watched; left out: v8, v9']);
  const code = 'Option Explicit\nPrivate gSpeed As Single, mLives As Integer\nDim count As Long\nPrivate Const SPEED_MAX = 9\nPrivate Sub Form_Load()\n    Dim local As Long\nEnd Sub';
  expect(namedVariables(code, 'The speed keeps growing and the lives never go down')).toEqual(['gSpeed', 'mLives']);
  expect(namedVariables(code, 'the count is wrong')).toEqual(['count']);
  expect(namedVariables(code, 'the local value is wrong')).toEqual([]);
});

// a speed that doubles on every timer tick, a lives counter that never changes, and a button
const CODE = [
  'Option Explicit',
  'Private gSpeed As Long',
  'Private gLives As Long',
  'Private gZero As Long',
  'Private Sub Form_Load()',
  '    gSpeed = 1',
  '    gLives = 3',
  'End Sub',
  'Private Sub Timer1_Timer()',
  '    If gSpeed < 100000 Then gSpeed = gSpeed * 2',
  'End Sub',
  'Private Sub cmdGo_Click()',
  '    Timer1.Enabled = True',
  'End Sub',
].join('\n');
function project(code = CODE): Project {
  const p = newProject();
  const f = newForm('Form1', code);
  p.forms = [f];
  p.startupForm = 'Form1';
  const tm = newControl(f, 'Timer', { left: 0, top: 0, width: 400, height: 400 }, null); tm.name = 'Timer1'; tm.props.Interval = 100; tm.props.Enabled = false;
  const b = newControl(f, 'CommandButton', { left: 600, top: 120, width: 1500, height: 400 }, null); b.name = 'cmdGo'; b.props.Caption = 'Go';
  f.controls.push(tm, b);
  return p;
}

test('a watch line in a PROBE shows a value that grows over time; an expression that fails is said once', async () => {
  const p = project();
  const probe = findProbe('PROBE\nwatch gSpeed, gLives, 1 / gZero\nwait 0.3\nclick cmdGo\nwait 1\nEND PROBE')!;
  expect(probe.bad).toEqual([]);
  const report = await runProbe(p, {} as Backend, document, probe, p.forms[0].id, { warmupMs: 100, stepMs: 100 });
  expect(report).toContain('Watched (read every 0.1 s from the start');
  const speed = report.split('\n').find(l => l.trim().startsWith('gSpeed:'))!;
  expect(speed).toMatch(/gSpeed: 1 \([\d.]+-[\d.]+ s\).*\| click cmdGo \|(?:\D+\d+){3}/);
  expect(speed).toContain('| wait 0.3 | click cmdGo |');
  expect(report).toMatch(/gLives: 3 the whole time/);
  expect(report).toMatch(/1 \/ gZero: could not be read \(error 11: Division by zero\)/);
  expect(report.match(/Division by zero/g)).toHaveLength(1);
  expect(report).not.toContain('It stopped with');
});

test('the run report watches the variables the request names, and the outcome compares their values', async () => {
  const p = project();
  const steps = parseSteps('click Go').steps!;
  const r = (await runReport(p, {} as Backend, document, { itemId: p.forms[0].id, request: 'the speed grows too fast after Go', steps, warmupMs: 100, stepMs: 100 }))!;
  const text = runReportText(r);
  expect(text).toMatch(/Watched \(read every 0\.1 s[^\n]*\n {2}gSpeed: 1 \([^)]*\) \| click Go \|(?:\D+\d+){3}/);
  expect(r.watchValues).toEqual(['gSpeed: still changing at the end']);
  expect(r.watchChanged).toBe(true);
  // the Watch box wins over the request's words
  const w = (await runReport(p, {} as Backend, document, { itemId: p.forms[0].id, request: 'the speed grows', steps, watch: ['gLives'], warmupMs: 50, stepMs: 50, tailMs: 200 }))!;
  expect(w.watch).toEqual([expect.stringMatching(/^gLives: 3 the whole time/)]);
  // a fix that stops the growth changes the outcome: the watched value holds still at the end
  const fixed = project(CODE.replace('gSpeed = gSpeed * 2', 'gSpeed = 2'));
  const after = (await runReport(fixed, {} as Backend, document, { itemId: fixed.forms[0].id, request: 'the speed grows too fast after Go', steps, warmupMs: 100, stepMs: 100 }))!;
  expect(after.watchValues).toEqual(['gSpeed: 2']);
  expect(runOutcome(after)).not.toBe(runOutcome(r));
  expect(runShowsSomething(r)).toBe(true);
}, 20000);

test('more than 8 watched expressions: the rest is named in the report', async () => {
  const p = project();
  const watch = Array.from({ length: 9 }, (_, i) => `gSpeed + ${i}`);
  const r = (await runReport(p, {} as Backend, document, { itemId: p.forms[0].id, request: '', steps: [], watch, warmupMs: 50, stepMs: 50, tailMs: 100 }))!;
  expect(r.watch).toHaveLength(8);
  expect(runReportText(r)).toContain('Not watched: only 8 expressions are watched; left out: gSpeed + 8.');
});

test('Watcher.halt stops the sampling timer at once', async () => {
  const { Watcher } = await import('../../src/ai/watch');
  let reads = 0;
  const t = { ended: () => false, found: () => null, session: { immediate: async () => { reads++; return '1'; } } };
  const w = new Watcher(t as never, [{ expr: 'x', command: '? x' }], 5);
  w.start();
  w.halt();
  const after = reads;
  await new Promise(r => setTimeout(r, 30));
  expect(reads).toBe(after);
});
