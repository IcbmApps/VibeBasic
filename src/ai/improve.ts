// Tools > Improve with AI: a long run of small improvements to the open program, round after round, toward a goal in the
// user's words ("more fun to play", "a nicer look"). Each round asks the AI (form mode, applied without a preview) for ONE
// improvement that no earlier round made or tried, then tries the program out of sight (runAndFix) and lets the AI fix the
// run-time errors it finds. A round whose errors stay is undone, and the next round hears why. Every kept round is its own
// undo step (with its fixes), so Edit > Undo walks back through the run. The run stops after its last round, on Cancel in
// any of its dialogs, or after STUCK_AFTER rounds in a row that came to nothing.
import type { Backend } from '../backend/backend';
import type { IdeState } from '../ide/ideState';
import { sessionLog } from '../ide/sessionLog';
import { check } from '../ide/projectDialogs';
import { messageBox98, showDialog98 } from '../ui98/dialogs';
import { h } from '../ui98/dom';
import { exclusive, runFormConversation, settingsOrSetup } from './askDialog';
import { buildFormRequest } from './context';
import { liveContextTokens } from './detect';
import { EFFORT_HINTS, EFFORT_LABELS, EFFORT_LEVELS, withEffort, type EffortLevel } from './effortLevels';
import { THINKING_LABELS } from './optionsTab';
import { clock, progressDialog, runAndFix, type RunAndFixResult } from './runAndFix';
import type { AiSettings } from './settings';
import './improveDialog.css';

/** What one round did: kept (and checked, or not tried), undone (and why), or nothing (the AI gave no usable change). */
export interface RoundNote { round: number; outcome: 'kept' | 'undone' | 'nothing'; what: string; why?: string }

export interface ImproveChoices {
  goal: string;
  rounds: number;
  /** The form whose look and code the rounds change. */
  formId: string;
  /** Try the program after each round and let the AI fix run-time errors; a round whose errors stay is undone. */
  tryAfter: boolean;
  effort: EffortLevel;
}

export const MIN_ROUNDS = 1;
export const MAX_ROUNDS = 30;
export const DEFAULT_ROUNDS = 5;
/** Rounds in a row that came to nothing (undone, no usable answer) before the run gives up. */
export const STUCK_AFTER = 3;
/** Fixes the try after a round may make before the round is undone. */
export const FIX_ROUNDS = 2;

export const GOALS: readonly { label: string; text: string }[] = [
  { label: 'More fun to play', text: 'Make the game more fun to play: better feedback when something happens, a score that matters, rising difficulty, a clear game over and a way to play again.' },
  { label: 'A nicer look', text: 'Make the program look nicer and more polished: colours, fonts, alignment, spacing and clear texts, without changing what it does.' },
  { label: 'Fewer bugs', text: 'Make the program more robust: check what the user types, handle empty and wrong input, and remove anything that can go wrong at run time.' },
  { label: 'More features', text: 'Add the useful features a user of this kind of program would expect, one at a time.' },
  { label: 'Easier to use', text: 'Make the program easier to use: clear captions, access keys, a sensible tab order, tooltips, a status line and helpful messages.' },
];

/** The request of one round: the goal, what earlier rounds did and tried, and ONE improvement now. */
export function improvePrompt(goal: string, round: number, total: number, history: readonly RoundNote[]): string {
  const earlier = history.map(n => n.outcome === 'kept' ? `- Round ${n.round} (kept): ${n.what}`
    : n.outcome === 'undone' ? `- Round ${n.round} (undone${n.why ? `: ${n.why}` : ''}; do not try it the same way again): ${n.what}`
      : `- Round ${n.round}: no change${n.why ? ` (${n.why})` : ''}.`);
  return [
    `This is round ${round} of ${total} of an improvement run on this program. Each round makes one improvement.`,
    `The goal of the run: ${goal.trim()}`,
    ...(earlier.length ? ['', 'Earlier rounds of this run:', ...earlier] : []),
    '',
    'Make ONE improvement now that brings the program closer to the goal: a small, complete change that works on its own '
      + '(a feature, a fix or polish), not one an earlier round made or tried. Keep everything that already works, '
      + 'and keep the controls and code the earlier rounds added unless this improvement needs to change them.',
    'Put one short sentence in "explanation" saying what you improved, for the user.',
  ].join('\n');
}

/** The ask and the try of one round, replaceable in tests. */
export interface ImproveSteps {
  /** Asks for one improvement and applies it; `what` is told what it did. 'cancel' ends the run. */
  ask(prompt: string, round: number, total: number): Promise<{ outcome: 'applied' | 'cancel' | 'error' | 'not understood'; what?: string; message?: string }>;
  /** Tries the program and fixes run-time errors (runAndFix). */
  check(): Promise<RunAndFixResult>;
}

export interface ImproveResult { notes: RoundNote[]; ended: 'done' | 'cancel' | 'stuck'; kept: number }

/**
 * The loop. `log` gets each line for the progress dialog; `progress` is told when a round starts. Undoes a round by
 * undoing back to the depth the stack had when it began.
 */
export async function improveLoop(ide: IdeState, c: ImproveChoices, steps: ImproveSteps,
  o: { log?: (text: string) => void; progress?: (round: number) => void } = {}): Promise<ImproveResult> {
  const notes: RoundNote[] = [];
  const project = ide.project;
  const log = (t: string) => o.log?.(t);
  let missed = 0;
  const undoTo = (depth: number) => { while (ide.stack.depth > depth && ide.stack.undo()) { /* back to the start of the round */ } };
  for (let round = 1; round <= c.rounds; round++) {
    o.progress?.(round);
    const start = ide.stack.depth;
    log(`Round ${round} of ${c.rounds}: asking for an improvement...`);
    const asked = await steps.ask(improvePrompt(c.goal, round, c.rounds, notes), round, c.rounds);
    if (asked.outcome === 'cancel' || ide.project !== project) { undoTo(start); return { notes, ended: 'cancel', kept: kept(notes) }; }
    if (asked.outcome !== 'applied') {
      const why = asked.outcome === 'error' ? asked.message ?? 'the AI could not be reached' : 'the AI gave no usable change';
      undoTo(start);
      notes.push({ round, outcome: 'nothing', what: '', why });
      log(`Round ${round}: no change (${why}).`);
      if (++missed >= STUCK_AFTER) return { notes, ended: 'stuck', kept: kept(notes) };
      continue;
    }
    const what = asked.what ?? 'an improvement';
    log(`Round ${round}: ${what}`);
    if (!c.tryAfter) { notes.push({ round, outcome: 'kept', what }); missed = 0; continue; }
    log(`Round ${round}: trying the program...`);
    const r = await steps.check();
    if (ide.project !== project) return { notes, ended: 'cancel', kept: kept(notes) };
    if (r.outcome === 'cancel') {
      // stopped before the round was checked: it is not kept
      undoTo(start);
      notes.push({ round, outcome: 'undone', what, why: 'the run was stopped while it was tried' });
      log(`Round ${round}: undone (stopped while it was tried).`);
      return { notes, ended: 'cancel', kept: kept(notes) };
    }
    if (r.outcome === 'still failing' || r.outcome === 'gave up') {
      const why = (r.detail ?? 'it stopped with an error').split('\n')[0];
      undoTo(start);
      notes.push({ round, outcome: 'undone', what, why });
      log(`Round ${round}: undone, because ${why}`);
      if (++missed >= STUCK_AFTER) return { notes, ended: 'stuck', kept: kept(notes) };
      continue;
    }
    missed = 0;
    const note = r.outcome === 'blocked' ? ` (not tried all the way: it uses ${r.detail})` : r.fixed ? ` (after ${r.fixed === 1 ? 'one fix' : `${r.fixed} fixes`})` : '';
    notes.push({ round, outcome: 'kept', what: what + note });
    log(`Round ${round}: kept${note}.`);
  }
  return { notes, ended: 'done', kept: kept(notes) };
}

const kept = (notes: readonly RoundNote[]) => notes.filter(n => n.outcome === 'kept').length;

/** What the run did, for the message box at the end and the session log. */
export function improveSummary(r: ImproveResult, c: ImproveChoices): string {
  const head = r.ended === 'cancel' ? 'The improvement run was stopped.'
    : r.ended === 'stuck' ? `The improvement run stopped after ${STUCK_AFTER} rounds in a row that came to nothing.`
      : 'The improvement run is done.';
  const count = `${r.kept} of ${r.notes.length} round${r.notes.length === 1 ? '' : 's'} kept`;
  const lines = r.notes.map(n => n.outcome === 'kept' ? `+ Round ${n.round}: ${n.what}`
    : n.outcome === 'undone' ? `- Round ${n.round} undone: ${n.what}${n.why ? ` (${n.why})` : ''}`
      : `  Round ${n.round}: no change${n.why ? ` (${n.why})` : ''}`);
  const undo = r.kept ? '\n\nEach kept round is its own step in Edit > Undo.' : '';
  return `${head} ${count}${c.tryAfter ? '' : ' (the program was not tried between rounds)'}.\n\n${lines.join('\n')}${undo}`;
}

/** The choices of last time (this session). */
let last: Omit<ImproveChoices, 'formId'> | null = null;

/** The start dialog: the goal (or one to start from), how many rounds, the form, the try after each round and the Effort. */
export async function improveDialog(doc: Document, forms: readonly { id: string; name: string }[], startFormId: string): Promise<ImproveChoices | null> {
  const c = last ?? { goal: '', rounds: DEFAULT_ROUNDS, tryAfter: true, effort: 'normal' as EffortLevel };
  const example = h('select', {}, h('option', { value: '' }, '(write your own)'), ...GOALS.map((g, i) => h('option', { value: String(i) }, g.label)));
  const goal = h('textarea', { class: 'ai-prompt aiimp-goal', rows: '4', 'data-autofocus': '', placeholder: GOALS[0].text });
  goal.value = c.goal;
  example.addEventListener('change', () => { const g = example.value === '' ? undefined : GOALS[Number(example.value)]; if (g) { goal.value = g.text; goal.focus(); } });
  // Enter is a line break (the dialog would press Start); Ctrl+Enter presses Start
  goal.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    const a = goal.selectionStart ?? goal.value.length, b = goal.selectionEnd ?? a;
    goal.value = `${goal.value.slice(0, a)}\n${goal.value.slice(b)}`;
    goal.selectionStart = goal.selectionEnd = a + 1;
  });
  const rounds = h('input', { type: 'number', min: String(MIN_ROUNDS), max: String(MAX_ROUNDS), step: '1', value: String(c.rounds), 'aria-label': 'Rounds', class: 'aiimp-rounds' });
  const form = h('select', { 'aria-label': 'Form' }, ...forms.map(f => h('option', { value: f.id }, f.name)));
  form.value = startFormId;
  const tryIt = check(`Try the program after each round and fix run-time errors (up to ${FIX_ROUNDS} fixes); undo the round if they stay`, c.tryAfter);
  const effort = h('select', { 'aria-label': 'Effort' }, ...EFFORT_LEVELS.map(id => h('option', { value: id }, EFFORT_LABELS[id])));
  effort.value = c.effort;
  const effortNote = h('span', { class: 'aiimp-note' }, EFFORT_HINTS[c.effort]);
  effort.addEventListener('change', () => { effortNote.textContent = EFFORT_HINTS[effort.value as EffortLevel]; });
  const row = (label: string, ...kids: (Node | string)[]) => h('div', { class: 'aiimp-row' }, h('label', { class: 'aiimp-key' }, label), ...kids);
  const content = h('div', { class: 'aiimp' },
    row('Start from:', example),
    h('div', {}, 'What should the rounds work toward?'), goal,
    row('Rounds:', rounds, h('span', { class: 'aiimp-note' }, `Each round makes one improvement (${MIN_ROUNDS}–${MAX_ROUNDS}).`)),
    ...(forms.length > 1 ? [row('Form:', form)] : []),
    row('Effort:', effort, effortNote),
    tryIt.el,
    h('div', { class: 'aiimp-note' }, 'The run applies each improvement without a preview. Cancel in any of its dialogs stops it; '
      + 'what was kept stays, and Edit > Undo takes it back one round at a time.'));
  for (;;) {
    const v = await showDialog98(doc, { title: 'Improve with AI', content,
      buttons: [{ label: 'Start', value: 'ok', default: true }, { label: 'Cancel', value: 'cancel', cancel: true }] });
    const n = Math.round(Number(rounds.value));
    const chosen: ImproveChoices = { goal: goal.value, rounds: Number.isFinite(n) ? Math.min(MAX_ROUNDS, Math.max(MIN_ROUNDS, n)) : DEFAULT_ROUNDS,
      formId: form.value || startFormId, tryAfter: tryIt.input.checked, effort: effort.value as EffortLevel };
    last = { goal: chosen.goal, rounds: chosen.rounds, tryAfter: chosen.tryAfter, effort: chosen.effort };
    if (v !== 'ok') return null;
    if (chosen.goal.trim()) return chosen;
    await messageBox98(doc, { prompt: 'Say what the rounds should work toward, or pick a goal to start from.', title: 'Improve with AI', buttons: 48 });
  }
}

/** Tools > Improve with AI: the dialog, then the run on the open project (design mode, one at a time). */
export function improveWithAi(ide: IdeState, backend: Backend, doc: Document = document): Promise<void> {
  if (ide.mode !== 'design') return Promise.resolve();
  return exclusive(ide, async () => {
    const project = ide.project;
    if (!project.forms.length) { await messageBox98(doc, { prompt: 'The project has no form to improve.', title: 'Improve with AI', buttons: 48 }); return; }
    const view = ide.activeView;
    const current = view.kind === 'designer' ? view.formId : view.kind === 'code' ? view.itemId : '';
    const startForm = project.forms.find(f => f.id === current) ?? project.forms.find(f => f.name.toLowerCase() === project.startupForm.toLowerCase()) ?? project.forms[0];
    const choices = await improveDialog(doc, project.forms, startForm.id);
    if (!choices || ide.project !== project) return;
    const stored = await settingsOrSetup(ide, backend, doc);
    if (!stored) return;
    const contextTokens = await liveContextTokens(backend, stored);
    const settings: AiSettings = withEffort({ ...stored, ...(contextTokens ? { contextTokens } : {}) }, choices.effort);
    await runImprove(ide, backend, settings, doc, choices);
  });
}

/** The run with its dialogs: a progress dialog with the log between the AI's own window and the try's. */
export async function runImprove(ide: IdeState, backend: Backend, settings: AiSettings, doc: Document, c: ImproveChoices): Promise<ImproveResult> {
  const t0 = Date.now();
  const log: string[] = [];
  const info = `Goal: ${c.goal.trim().split('\n')[0].slice(0, 120)}\nAI: ${settings.model || '(no model)'}  ·  Thinking: ${THINKING_LABELS[settings.thinking] ?? settings.thinking}  ·  ${c.rounds} rounds`;
  sessionLog.write('Improve with AI', `${c.rounds} rounds, ${settings.model}, Effort ${settings.effort ?? 'normal'}${c.tryAfter ? ', tried after each round' : ''}\n${c.goal.trim()}`);
  const steps: ImproveSteps = {
    ask: async (prompt, round, total) => {
      const hold = progressDialog(doc, `Improving: round ${round} of ${total}...`, info, log, t0);
      hold.step(`asking ${settings.model || 'the AI'} for an improvement`);
      const first = (() => { try { return buildFormRequest(ide.project, c.formId, prompt, { contextTokens: settings.contextTokens }); } catch { return null; } })();
      if (!first) { hold.close(); return { outcome: 'error', message: 'the request could not be built' }; }
      const auto: { outcome?: 'applied' | 'cancel' | 'error' | 'not understood'; message?: string } = {};
      let what: string | undefined;
      try {
        await runFormConversation({ ide, backend, settings, doc, hold }, { first, itemId: c.formId, auto, explained: t => { what = t; },
          waitLabel: `Round ${round} of ${total}: asking ${settings.model || 'the AI'} for an improvement...` });
      } finally { hold.close(); }
      if (hold.cancelled()) return { outcome: 'cancel' };
      return { outcome: auto.outcome ?? 'not understood', what, message: auto.message };
    },
    check: () => runAndFix(ide, backend, settings, doc, { rounds: FIX_ROUNDS }),
  };
  const r = await improveLoop(ide, c, steps, { log: text => { log.push(`${clock(Date.now() - t0)}  ${text}`); } });
  const summary = improveSummary(r, c);
  sessionLog.write('Improve with AI', summary);
  await messageBox98(doc, { prompt: summary, title: 'Improve with AI', buttons: r.ended === 'done' ? 64 : 48 });
  return r;
}
