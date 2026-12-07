// The AI Wizard's "Keep improving": once the form is built (and tried), an Improve the Program run of a few rounds toward the
// wizard's own request. The rounds plan their steps with test cases, try each one and undo what breaks the program; the plan's
// test cases that passed after the build go into the run's suite, so no round may break them. At Effort Maximum each round
// makes as many attempts as Maximum writes answers, and the best one that runs and passes is kept.
import type { WaitWindow } from './askDialog';
import { effortProfile, type EffortLevel } from './effortLevels';
import { MAX_FORKS, MAX_ROUNDS, type ImproveChoices, type PlanSize } from './improve';
import type { RunAndFixResult } from './runAndFix';
import type { PlanTest } from './wizardPlan';
import { showDialog98 } from '../ui98/dialogs';
import { h } from '../ui98/dom';
import './wizardDialog.css';

/** The goal of the polish run: the wizard's request first, then making it better. */
export function polishGoal(request: string): string {
  return 'Make this new program do everything its request below asks for, and do it well: first anything that is missing, '
    + 'wrong or awkward, then polish (clear texts, helpful messages, a tidy layout). Keep what the program is; do not turn it into another one.\n\n'
    + `The request it was built from:\n${request.trim()}`;
}

/**
 * The Improve the Program choices of the polish run on form `formId`. `rounds` -1: until the plan is done (at most MAX_ROUNDS).
 * `plan`: how big a plan it makes.
 */
export function polishChoices(o: { request: string; formId: string; rounds: number; minutes: number; effort: EffortLevel; tryAfter: boolean; plan?: PlanSize }): ImproveChoices {
  const untilPlanDone = o.rounds < 0;
  return {
    goal: polishGoal(o.request), rounds: untilPlanDone ? MAX_ROUNDS : o.rounds, untilPlanDone, planSize: o.plan ?? 'small', formId: o.formId, tryAfter: o.tryAfter, effort: o.effort, plan: true,
    forks: Math.max(1, Math.min(MAX_FORKS, effortProfile(o.effort).candidates)), minutes: o.minutes,
    // the wizard's project has no file yet: there is no folder to save the rounds in
    snapshots: false,
  };
}

/**
 * The test cases the polish run starts with: the plan's, without the ones the try left out, but only when the try ended
 * well and every one left passed (a failing one would undo every round). None without a try.
 */
export function polishSuite(tests: readonly PlanTest[], tried: RunAndFixResult | null, dropped: readonly PlanTest[]): PlanTest[] {
  if (!tried || tried.outcome !== 'ok' || !tried.tests) return [];
  const gone = new Set(dropped.map(t => t.name));
  const kept = tests.filter(t => !gone.has(t.name));
  return tried.tests.passed >= kept.length ? kept : [];
}

/**
 * The AI Wizard's one question, at the very end: what it did (the build, the try and the improvement rounds, each as its own
 * part) and whether to keep it. 'undo' takes all of it back. Until here the wizard ran without stopping.
 */
export const WIZARD_DONE_NOTE = 'Keep it to go on working on the program (Edit > Undo still takes back each step), or Undo All to take back everything the AI Wizard did.';
/** wizardDone in the AI Wizard's own window, where the whole run took place: the end shows there instead of in a new dialog. */
export async function wizardDoneIn(win: WaitWindow, parts: readonly string[]): Promise<'keep' | 'undo'> {
  win.steps.set([]);
  const v = await win.ask(`${parts.filter(Boolean).join('\n\n')}\n\n${WIZARD_DONE_NOTE}`,
    [{ label: 'Keep', value: 'keep', default: true, cancel: true }, { label: 'Undo All', value: 'undo' }]);
  return v === 'undo' ? 'undo' : 'keep';
}
export async function wizardDone(doc: Document, parts: readonly string[]): Promise<'keep' | 'undo'> {
  const text = h('div', { class: 'aiw-done', role: 'document' }, parts.filter(Boolean).join('\n\n'));
  const content = h('div', {}, text,
    h('p', { class: 'aiw-done-note' }, WIZARD_DONE_NOTE));
  const v = await showDialog98(doc, { title: 'AI Wizard', content,
    buttons: [{ label: 'Keep', value: 'keep', default: true, cancel: true }, { label: 'Undo All', value: 'undo' }] });
  return v === 'undo' ? 'undo' : 'keep';
}
