// Ask AI's run report for Debug mode, for any form: before the request goes to the model, VibeBasic runs a copy of the program in a
// hidden box (tryRun.ts) and uses it the way the user would: the user's steps to reproduce when VibeBasic can play them
// (inputSteps.ts), else a click on each control the request names (else on every button but Close/Exit). For each action it notes
// which of the form's variables and which control values changed, MsgBox texts, Debug.Print lines and any run-time error. After an
// answer, the same actions are played on a copy with the answer in it, so a fix that changes nothing goes back to the model at once.
// A GameView form without steps keeps the game probe (gameProbe.ts), which knows sprites and the camera.
import type { Backend } from '../backend/backend';
import type { ControlDef, FormDef, Project } from '../model/types';
import { applyProbe } from './debugProbe';
import { playStep, type InputStep } from './inputSteps';
import { ref } from './runAndFix';
import { openTry, settle, type TryRun } from './tryRun';
import { namedVariables, WATCH_MS, Watcher } from './watch';

export const REPORT_WARMUP_MS = 500;
export const REPORT_STEP_MS = 250;
/** How long the copy runs on after the last action when values are watched, so a slow change shows. */
export const WATCH_TAIL_MS = 1000;
/** The most automatic actions, controls whose values are read, and changes listed per action. */
const MAX_AUTO = 6;
const MAX_CONTROLS = 25;
const MAX_CHANGES = 12;
/** The report is cut to this many characters. */
export const MAX_REPORT_CHARS = 5000;

export interface ReportAction { what: string; changed: string[]; controls: string[]; messages: string[]; printed: string[]; missing: string[]; error?: string }
export interface RunReport {
  form: string; start: string[]; actions: ReportAction[]; startError?: string; ended?: boolean;
  /** The steps played, to play the same after a fix. */ steps: InputStep[];
  /** Whether the steps are the user's (else VibeBasic chose them). */ userSteps: boolean;
  /** The watched values, a line an expression (watch.ts), and what could not be watched; empty when nothing was watched. */
  watch: string[]; watchBad: string[];
  /** The watched values at the end (watch.ts `values`), to compare two runs, and whether any changed. */ watchValues: string[]; watchChanged: boolean;
}

/** A control's value as the report shows it: the property a user sees change. */
function mainProp(c: ControlDef): string | null {
  switch (c.type) {
    case 'Label': case 'Frame': case 'SSFrame': return 'Caption';
    case 'TextBox': case 'ComboBox': case 'RichTextBox': return 'Text';
    case 'CheckBox': case 'OptionButton': case 'HScrollBar': case 'VScrollBar': case 'Slider': case 'ProgressBar': return 'Value';
    case 'ListBox': return 'ListCount';
    case 'Timer': return 'Enabled';
    default: return null;
  }
}
const LISTS = /^(?:ListBox|ComboBox|FileListBox|DirListBox)$/;
const EXIT = /^(?:close|exit|quit|cancel|end|avslutt|lukk|slutt|avbryt)$/i;
const captionOf = (c: ControlDef) => String(c.props.Caption ?? '').replace(/&(?!&)/g, '').trim();
const label = (c: ControlDef) => `${ref(c)}${captionOf(c) && captionOf(c) !== c.name ? ` ("${captionOf(c)}")` : ''}`;

/** What VibeBasic clicks when the user gave no steps: the controls the request names, else every button but Close/Exit. */
export function autoSteps(form: FormDef, request: string): InputStep[] {
  const code = form.code.toLowerCase();
  const handles = (c: ControlDef) => code.includes(`sub ${c.name.toLowerCase()}_click(`);
  const clickable = form.controls.filter(c => c.type !== 'Menu' && (c.type === 'CommandButton' || handles(c)));
  const words = new Set((request.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter(w => w.length >= 3));
  const named = clickable.filter(c => [c.name, captionOf(c)].some(n => n && words.has(n.toLowerCase())));
  const chosen = (named.length ? named : clickable.filter(c => !EXIT.test(c.name.replace(/^(cmd|btn|mnu)/i, '')) && !EXIT.test(captionOf(c))))
    .slice(0, MAX_AUTO);
  // a click on a list selects nothing: its first items are picked instead, as a user picks them
  return chosen.flatMap((c): InputStep[] => LISTS.test(c.type)
    ? [0, 1, 2].map(i => ({ kind: 'set', control: ref(c), value: String(i), text: `pick item ${i} in ${ref(c)}` }))
    : [{ kind: 'click', control: ref(c), times: 1, text: `click ${label(c)}` }]).slice(0, MAX_AUTO);
}

/** The form's variables that change by themselves (a timer, a tick counter): left out of what an action changed. */
async function ticking(t: TryRun, formName: string, ms: number): Promise<Set<string>> {
  const a = new Map(t.session.moduleVariables(formName, 200).map(v => [v.name, v.value]));
  await settle(ms);
  return new Set(t.session.moduleVariables(formName, 200).filter(v => a.get(v.name) !== v.value).map(v => v.name));
}

/**
 * Runs a copy of `project` (the form `itemId`, or the startup form for a module) and plays `steps` (else autoSteps). Null when
 * there is no form to run.
 */
export async function runReport(project: Project, base: Backend, doc: Document, o: { itemId: string; request: string; steps?: InputStep[] | null;
  /** Expressions to watch over time (the Watch box); none: the form's variables the request names. */ watch?: string[];
  signal?: AbortSignal; onStep?: (what: string) => void; warmupMs?: number; stepMs?: number; tailMs?: number }): Promise<RunReport | null> {
  const home = project.forms.find(f => f.id === o.itemId) ?? project.forms.find(f => f.name.toLowerCase() === project.startupForm.toLowerCase()) ?? project.forms[0];
  if (!home) return null;
  // the watched expressions are read through functions added to the form's copy, so its private variables are in reach
  const exprs = o.watch?.length ? o.watch : namedVariables(home.code, o.request);
  const applied = applyProbe(project, { lines: exprs.length ? [{ kind: 'watch', exprs, text: 'watch' }] : [], bad: [] }, home.id);
  const p = applied.project;
  const form = p.forms.find(f => f.id === home.id)!;
  p.startupForm = form.name;
  const userSteps = !!o.steps?.length;
  const steps = userSteps ? o.steps! : autoSteps(form, o.request);
  const printed: string[] = [];
  const t = openTry(p, base, doc, { onPrint: text => { printed.push(text.replace(/\r?\n$/, '')); } });
  const stepMs = o.stepMs ?? REPORT_STEP_MS;
  const shown = form.controls.filter(c => mainProp(c)).slice(0, MAX_CONTROLS);
  const values = async (): Promise<Map<string, string>> => {
    const out = new Map<string, string>();
    if (t.ended()) return out;
    for (const c of shown) {
      const v = await t.session.immediate(`? ${form.name}.${ref(c)}.${mainProp(c)}`).catch(() => null);
      if (v !== null) out.set(`${ref(c)}.${mainProp(c)}`, v.replace(/\r?\n$/, '').trim());
    }
    return out;
  };
  const quote = (v: string | undefined) => (v === undefined ? '?' : /^-?[\d.,]+$|^(True|False)$/i.test(v) ? v : JSON.stringify(v));
  const error = () => { const f = t.found(); return f ? `${f.error.compile ? 'compile error' : `run-time error ${f.error.number}`} (${f.error.description}) in ${f.error.procName ?? 'the declarations'}, line ${f.error.line}${f.lineValues?.length ? `; values on that line: ${f.lineValues.join('; ')}` : ''}` : undefined; };
  let watcher: Watcher | null = null;
  try {
    try { await t.session.start(); } catch { /* an error comes through onBreak */ }
    watcher = applied.watches.length ? new Watcher(t, applied.watches) : null;
    watcher?.start();
    await settle(o.warmupMs ?? REPORT_WARMUP_MS);
    const startError = error();
    const skip = await ticking(t, form.name, Math.min(stepMs, 200));
    let cur = await values();
    const start = [...cur].filter(([, v]) => v !== '' && v !== '""').map(([k, v]) => `${k} = ${quote(v)}`);
    const actions: ReportAction[] = [];
    for (const step of steps) {
      if (o.signal?.aborted || t.ended() || t.found()) break;
      o.onStep?.(step.text);
      watcher?.mark(step.text);
      const before = new Map(t.session.moduleVariables(form.name, 200).map(v => [v.name, v.value]));
      const fromPrint = printed.length, fromMsg = t.messages.length;
      const missing: string[] = [];
      await playStep(t, form, step, missing);
      if (step.kind !== 'wait') await settle(stepMs);
      const changed = t.session.moduleVariables(form.name, 200).filter(v => before.get(v.name) !== v.value && !skip.has(v.name))
        .slice(0, MAX_CHANGES).map(v => `${v.name} ${before.get(v.name) ?? '?'} -> ${v.value}`);
      const next = await values();
      const controls = [...next].filter(([k, v]) => cur.get(k) !== v).slice(0, MAX_CHANGES).map(([k, v]) => `${k} ${quote(cur.get(k))} -> ${quote(v)}`);
      cur = next.size ? next : cur;
      actions.push({ what: step.text, changed, controls, messages: t.messages.slice(fromMsg), printed: printed.slice(fromPrint), missing: missing.map(m => m.trim()), error: error() });
    }
    watcher?.tail();
    if (watcher && !t.ended() && !t.found() && !o.signal?.aborted) await settle(o.tailMs ?? WATCH_TAIL_MS);
    await watcher?.stop();
    return { form: form.name, start, actions, startError, ended: t.ended() && !t.found(), steps, userSteps, watch: watcher?.lines() ?? [], watchBad: applied.bad, watchValues: watcher?.values() ?? [], watchChanged: !!watcher?.changed() };
  } finally { watcher?.halt(); t.dispose(); }
}

/** What the request tells the model about `r`. */
export function runReportText(r: RunReport): string {
  const how = r.userSteps ? 'played your steps to reproduce' : 'used it the way a user would';
  const lines = [`What happened when VibeBasic ran a copy of the program and ${how} (${r.form}):`];
  if (r.startError) lines.push(`It stopped with ${r.startError} before any input.`);
  if (r.start.length) lines.push(`At the start: ${r.start.join('; ')}`);
  if (!r.actions.length && !r.startError) lines.push(r.steps.length ? 'None of the input could be played.' : 'There was nothing to click (no button and no Click procedure).');
  for (const a of r.actions) {
    const cap = a.what.charAt(0).toUpperCase() + a.what.slice(1);
    lines.push(`${cap}:`);
    for (const m of a.missing) lines.push(`  ${m}`);
    if (a.changed.length) lines.push(`  Variables that changed: ${a.changed.join('; ')}`);
    if (a.controls.length) lines.push(`  Controls that changed: ${a.controls.join('; ')}`);
    if (!a.changed.length && !a.controls.length && !a.missing.length && !a.error) lines.push('  Nothing changed: no module-level variable of the form and no control value.');
    for (const m of a.messages) lines.push(`  MsgBox: ${JSON.stringify(m.length > 200 ? `${m.slice(0, 197)}...` : m)}`);
    if (a.printed.length) lines.push(`  Debug.Print: ${a.printed.slice(0, 5).join(' | ')}`);
    if (a.error) lines.push(`  It stopped with ${a.error}.`);
  }
  if (r.ended) lines.push('Then the program ended by itself (no form was left open, or End ran).');
  if (r.watch.length) lines.push(`Watched (read every ${WATCH_MS / 1000} s from the start; equal values merged, the input between bars):`, ...r.watch.map(l => `  ${l}`));
  for (const b of r.watchBad) lines.push(`Not watched: ${b}.`);
  lines.push('This is what the program does now; use it to find the cause before you change anything.');
  const text = lines.join('\n');
  return text.length > MAX_REPORT_CHARS ? `${text.slice(0, MAX_REPORT_CHARS - 4)}\n...` : text;
}

/** What the actions did, to compare a run after a fix with the one before (the same: the fix changed nothing). */
export const runOutcome = (r: RunReport): string =>
  [r.startError ?? '', ...r.actions.map(a => [a.what, a.changed.join(';'), a.controls.join(';'), a.messages.join(';'), a.error ?? ''].join('|')), ...r.watchValues].join('\n');

/** Whether any action did something the report can see (a change, a MsgBox, a Debug.Print line, an error) or the program ended. */
export const runShowsSomething = (r: RunReport): boolean =>
  !!r.startError || !!r.ended || r.actions.some(a => a.changed.length || a.controls.length || a.messages.length || a.printed.length || a.error)
  || r.watchChanged;

/** The actions' results in short, for the preview note after a fix that changed what happens. */
export const runSummary = (r: RunReport): string =>
  r.actions.map(a => `${a.what}: ${[...a.controls, ...a.messages.map(m => `MsgBox ${JSON.stringify(m)}`)].join('; ') || (a.changed.join('; ') || 'nothing changed')}${a.error ? ` (${a.error})` : ''}`).join('\n');
