// The step list of the AI waiting dialog: what one Ask AI request goes through (run the program first, write the answer, let
// the AI look first, VibeBasic's checks and the fix rounds, running the change, the review), each with a mark for where it
// is, as a Windows 98 setup program shows its steps. The dialog stays open from one step to the next (askDialog's WaitWindow).
import { h } from '../ui98/dom';
import './waitSteps.css';

export type StepId = 'prepare' | 'plan' | 'write' | 'probe' | 'check' | 'verify' | 'review' | 'recheck';
export type StepState = 'pending' | 'active' | 'done' | 'skipped' | 'failed';
export interface Step { id: StepId; label: string; state: StepState; detail: string }

/** What a round of the conversation will (or may) go through. */
export interface StepPlan {
  /** VibeBasic runs the program before the first request (Ask AI's game probe or run report). */
  prepare?: boolean;
  /** The AI Wizard planned the program before this conversation (shown done). */
  planned?: boolean;
  /** What the AI writes: the answer, the plan, Best of N, or a new answer after Change... or Ask more... */
  write: 'answer' | 'plan' | 'again' | { best: number };
  /** PROBE rounds the AI may ask for (Debug mode, code mode). */
  probes?: number;
  /** VibeBasic checks the answer, with fix rounds for the problems it finds (not for a question answered in words). */
  check?: boolean;
  /** Debug mode: the answer is run with the same input before it is shown. */
  verify?: boolean;
  /** Review rounds (Effort Thorough and Maximum). */
  reviewRounds?: number;
}

const MARK: Record<StepState, string> = { pending: '', active: '►', done: '✓', skipped: '–', failed: '✗' };
const STATE_WORD: Record<StepState, string> = { pending: 'to do', active: 'now', done: 'done', skipped: 'skipped', failed: 'failed' };

/** The steps of a round, in order, all to do (the plan done when it was made first). */
export function planSteps(p: StepPlan): Step[] {
  const step = (id: StepId, label: string, state: StepState = 'pending', detail = ''): Step => ({ id, label, state, detail });
  const write = p.write === 'answer' ? 'Write the answer' : p.write === 'plan' ? 'Write the plan' : p.write === 'again' ? 'Write the new answer'
    : `Write ${p.write.best} answers, keep the best`;
  return [
    ...(p.planned ? [step('plan', 'Plan the program', 'done')] : []),
    ...(p.prepare ? [step('prepare', 'Run the program first')] : []),
    step('write', write),
    ...(p.probes ? [step('probe', `Let the AI look first (up to ${p.probes} ${p.probes === 1 ? 'probe' : 'probes'})`)] : []),
    ...(p.check ? [step('check', 'Check the answer')] : []),
    ...(p.verify ? [step('verify', 'Run the program with the change')] : []),
    ...(p.reviewRounds ? [step('review', 'Review it against the request')] : []),
  ];
}

/** The list as drawn in the dialog; steps it does not have are ignored, so callers need not ask first. */
export class StepList {
  readonly el: HTMLElement = h('ol', { class: 'ai-steps', 'aria-label': 'Steps' });
  private steps: Step[] = [];

  set(steps: Step[]): void { this.steps = steps.map(s => ({ ...s })); this.render(); }
  /** A step after the ones planned (the game run again once the change is applied); one with that id is replaced. */
  add(id: StepId, label: string): void { this.steps = [...this.steps.filter(s => s.id !== id), { id, label, state: 'pending', detail: '' }]; this.render(); }
  has(id: StepId): boolean { return this.steps.some(s => s.id === id); }
  state(id: StepId): StepState | undefined { return this.steps.find(s => s.id === id)?.state; }
  /** The step now under way (an earlier active one is done by then). */
  start(id: StepId, detail = ''): void {
    for (const s of this.steps) if (s.state === 'active' && s.id !== id) s.state = 'done';
    this.mark(id, 'active', detail);
  }
  done(id: StepId, detail = ''): void { this.mark(id, 'done', detail); }
  /** A step that is still to do and turned out not to be needed (one that ran keeps its mark). */
  skip(id: StepId, detail = ''): void { if (this.state(id) === 'pending') this.mark(id, 'skipped', detail); }
  fail(id: StepId, detail = ''): void { this.mark(id, 'failed', detail); }
  /** One line a step: "✓ Write the answer", "► Check the answer: fixing, round 1 of 2" (tests and the session log). */
  text(): string { return this.steps.map(s => `${MARK[s.state] || '·'} ${s.label}${s.detail ? `: ${s.detail}` : ''}`).join('\n'); }

  private mark(id: StepId, state: StepState, detail: string): void {
    const s = this.steps.find(x => x.id === id);
    if (!s) return;
    s.state = state; s.detail = detail;
    this.render();
  }

  private render(): void {
    this.el.replaceChildren(...this.steps.map(s => h('li', { class: `ai-step ai-step-${s.state}`, 'data-step': s.id, 'aria-current': s.state === 'active' ? 'step' : 'false',
      'aria-label': `${s.label}${s.detail ? `, ${s.detail}` : ''}: ${STATE_WORD[s.state]}` },
      h('span', { class: 'ai-step-mark', 'aria-hidden': 'true' }, MARK[s.state]),
      h('span', { class: 'ai-step-label' }, s.label),
      ...(s.detail ? [h('span', { class: 'ai-step-detail' }, ` – ${s.detail}`)] : []))));
  }
}
