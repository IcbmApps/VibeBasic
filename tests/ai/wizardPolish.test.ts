// @vitest-environment jsdom
// The AI Wizard's Keep improving: the dialog choice, the Improve the Program run it sets up, and the plan's test cases it starts with.
import { beforeEach, expect, test, vi } from 'vitest';
import { defaultChoices, wizardDialog } from '../../src/ai/wizardDialog';
import { polishChoices, polishGoal, polishSuite } from '../../src/ai/wizardPolish';
import { MAX_ROUNDS, PLAN_SIZE_INFO, improveLoop, parseImprovePlan, planSystem, type ImproveSteps, type PlanItem } from '../../src/ai/improve';
import type { RunAndFixResult } from '../../src/ai/runAndFix';
import type { PlanTest } from '../../src/ai/wizardPlan';
import { IdeState } from '../../src/ide/ideState';
import { newProject } from '../../src/model/controls';
import { setCodeCmd } from '../../src/model/commands';

const flush = () => new Promise(r => setTimeout(r, 0));
const press = (label: string) => [...document.querySelectorAll<HTMLButtonElement>('.dlg98 button')].find(b => b.textContent === label)!.click();
const $ = <T extends Element>(sel: string) => document.querySelector<T>(sel)!;
const set = (el: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement, value: string, ev = 'change') => { el.value = value; el.dispatchEvent(new Event(ev, { bubbles: true })); };
const T = (name: string): PlanTest => ({ name, steps: [{ click: 'cmdGo' }], expect: [{ control: 'lblOut', shows: name }] });
const tried = (o: Partial<RunAndFixResult> = {}): RunAndFixResult => ({ outcome: 'ok', fixed: 0, tests: { total: 3, passed: 3, skipped: 0, wrong: 0 }, ...o });

beforeEach(() => { document.body.replaceChildren(); });

test('Keep improving is off by default, told on Create, kept for next time, and not part of the request', async () => {
  expect(defaultChoices().polishRounds).toBe(0);
  const onPolish = vi.fn();
  const r = wizardDialog(document, { onPolish });
  const [rounds, minutes] = [...document.querySelectorAll<HTMLSelectElement>('.aiw-polish select')];
  expect(minutes.disabled).toBe(true);   // no time limit without rounds
  expect($('.aiw-polish-note').textContent).toContain('Stop when the form is made');
  set($<HTMLTextAreaElement>('.aiw-desc'), 'A clock', 'input');
  set(rounds, '5');
  expect(minutes.disabled).toBe(false);
  expect($('.aiw-polish-note').textContent).toContain('the AI plans a few steps at a time');
  set(minutes, '20');
  const plan = document.querySelectorAll<HTMLSelectElement>('.aiw-polish select')[2];
  set(plan, 'roadmap');
  expect($('.aiw-polish-note').textContent).toContain('a long roadmap of up to 30 steps');
  set(rounds, '-1');
  expect($('.aiw-polish-note').textContent).toContain('until the plan is done');
  press('Create');
  expect(await r).not.toMatch(/improv|round|roadmap/i);
  expect(onPolish).toHaveBeenCalledWith(-1, 20, 'roadmap');
  const again = wizardDialog(document);
  expect($<HTMLSelectElement>('.aiw-polish select').value).toBe('-1');
  press('Cancel');
  await again;
  await flush();
});

test('the run works toward the wizard request, plans with test cases, and makes Maximum\'s attempts a round', () => {
  expect(polishGoal('  Build a clock  ')).toMatch(/everything its request below asks for[\s\S]*The request it was built from:\nBuild a clock$/);
  const c = polishChoices({ request: 'Build a clock', formId: 'f1', rounds: 3, minutes: 10, effort: 'normal', tryAfter: true });
  expect(c).toMatchObject({ rounds: 3, minutes: 10, formId: 'f1', plan: true, forks: 1, tryAfter: true, snapshots: false, effort: 'normal', planSize: 'small', untilPlanDone: false });
  expect(polishChoices({ request: 'x', formId: 'f1', rounds: -1, minutes: 0, effort: 'normal', tryAfter: true, plan: 'roadmap' }))
    .toMatchObject({ rounds: MAX_ROUNDS, untilPlanDone: true, planSize: 'roadmap' });
  expect(polishChoices({ request: 'x', formId: 'f1', rounds: 3, minutes: 0, effort: 'max', tryAfter: true }).forks).toBe(3);
  expect(polishChoices({ request: 'x', formId: 'f1', rounds: 3, minutes: 0, effort: 'thorough', tryAfter: false }).forks).toBe(1);
});

test('the plan\'s test cases start the suite only when the try passed all that were left', () => {
  const tests = [T('a'), T('b'), T('c')];
  expect(polishSuite(tests, tried(), [])).toEqual(tests);
  expect(polishSuite(tests, tried({ tests: { total: 3, passed: 2, skipped: 0, wrong: 1 } }), [T('b')])).toEqual([T('a'), T('c')]);
  expect(polishSuite(tests, tried({ tests: { total: 3, passed: 2, skipped: 0, wrong: 0 } }), [])).toEqual([]);   // one still fails
  expect(polishSuite(tests, tried({ outcome: 'still failing' }), [])).toEqual([]);
  expect(polishSuite(tests, tried({ outcome: 'blocked' }), [])).toEqual([]);
  expect(polishSuite(tests, null, [])).toEqual([]);   // not tried
  expect(polishSuite([], tried({ tests: undefined }), [])).toEqual([]);
});

test('improveLoop starts with the given suite: the first round must keep those tests passing', async () => {
  const ide = new IdeState(newProject());
  const form = ide.project.forms[0];
  const checked: (readonly PlanTest[])[] = [], asked: string[] = [];
  const steps: ImproveSteps = {
    plan: async () => null,
    propose: async prompt => { asked.push(prompt); return { what: `idea ${(/This round's step of the plan: (.*)/.exec(prompt)?.[1] ?? '')}`, problems: 0 }; },
    evaluate: async () => ({ ok: true, passed: 0 }),
    judge: async () => 0,
    apply: () => { ide.stack.execute(setCodeCmd(form.id, `${form.code}\n' x`)); },
    check: async tests => { checked.push(tests); return { outcome: 'ok', fixed: 0 }; },
    game: async () => null,
    snapshot: async () => {},
    now: () => 0,
  };
  const c = polishChoices({ request: 'Build a clock', formId: form.id, rounds: 1, minutes: 0, effort: 'normal', tryAfter: true });
  const r = await improveLoop(ide, c, steps, { suite: [T('shows the time')] });
  expect(r.kept).toBe(1);
  expect(r.suite).toBe(1);
  expect(checked[0].map(t => t.name)).toEqual(['shows the time']);
  expect(asked[0]).toContain('These tests of earlier rounds must still pass:\n- shows the time');
});

/** Steps for the loop where each attempt is kept; `plans` are the plans and reviews it gets, in order. */
function planned(ide: IdeState, plans: (PlanItem[] | null)[]) {
  const form = ide.project.forms[0];
  const asked: string[] = [], plansAsked: boolean[] = [];
  const steps: ImproveSteps = {
    plan: async (_p, review) => { plansAsked.push(review); return plans.shift() ?? null; },
    propose: async prompt => { asked.push(prompt); return { what: `idea ${asked.length} ${(/This round's step of the plan: (.*)/.exec(prompt)?.[1] ?? '')}`, problems: 0 }; },
    evaluate: async () => ({ ok: true, passed: 0 }),
    judge: async () => 0,
    apply: () => { ide.stack.execute(setCodeCmd(form.id, `${form.code}
' x`)); },
    check: async () => ({ outcome: 'ok', fixed: 0 }),
    game: async () => null,
    snapshot: async () => {},
    now: () => 0,
  };
  return { steps, asked, plansAsked, form };
}
const items = (n: number, from = 1): PlanItem[] => Array.from({ length: n }, (_, i) => ({ title: `step ${from + i}` }));

test('until the plan is done: the run builds every step of a long plan, then ends, with "round x of" the steps left', async () => {
  const ide = new IdeState(newProject());
  const f = planned(ide, [items(10)]);
  const c = polishChoices({ request: 'Build a clock', formId: f.form.id, rounds: -1, minutes: 0, effort: 'normal', tryAfter: true, plan: 'roadmap' });
  const r = await improveLoop(ide, c, f.steps);
  expect(r.ended).toBe('done');
  expect(r.kept).toBe(10);   // the review after 8 kept rounds gives no usable plan: the old plan goes on
  expect(f.asked[0]).toContain('round 1 of 10');
  expect(f.asked[9]).toContain('round 10 of 10');
  expect(f.plansAsked).toEqual([false, true]);
});

test('until the plan is done: a review that changes the plan keeps the run going until its steps are built', async () => {
  const ide = new IdeState(newProject());
  const f = planned(ide, [items(PLAN_SIZE_INFO.large.reviewEvery + 1), items(2, 100), []]);
  const c = polishChoices({ request: 'x', formId: f.form.id, rounds: -1, minutes: 0, effort: 'normal', tryAfter: false, plan: 'large' });
  const r = await improveLoop(ide, c, f.steps);
  expect(r.kept).toBe(PLAN_SIZE_INFO.large.reviewEvery + 2);
  expect(f.asked.at(-1)).toContain('step 101');
  expect(r.ended).toBe('done');
});

test('a fixed number of rounds plans anew when the plan runs out, as before', async () => {
  const ide = new IdeState(newProject());
  const f = planned(ide, [items(2), items(2, 10)]);
  const c = polishChoices({ request: 'x', formId: f.form.id, rounds: 4, minutes: 0, effort: 'normal', tryAfter: false });
  const r = await improveLoop(ide, c, f.steps);
  expect(r.kept).toBe(4);
  expect(f.plansAsked).toEqual([false, true]);
});

test('the plan size sets how many steps the AI is asked for and keeps', () => {
  expect(planSystem('small')).toContain('3 to 6 steps, most valuable first');
  expect(planSystem('large')).toContain('6 to 15 steps');
  expect(planSystem('roadmap')).toMatch(/A roadmap of 10 to 30 steps[\s\S]*first what is missing or wrong, then the features, then polish/);
  expect(planSystem('roadmap')).not.toContain('most valuable first');
  const reply = JSON.stringify({ items: items(40) });
  expect(parseImprovePlan(reply).value).toHaveLength(6);
  expect(parseImprovePlan(reply, PLAN_SIZE_INFO.roadmap.maxItems).value).toHaveLength(30);
  expect(parseImprovePlan('{"items":[]}', 30).problems[0]).toContain('3 to 30');
});

test('the wizard\'s one question at the end tells every part and keeps or undoes all', async () => {
  const { wizardDone } = await import('../../src/ai/wizardPolish');
  let r = wizardDone(document, ['The program is built.', 'The program was tried and tested: 3 of 3 test cases from the plan passed.', '']);
  expect($('.aiw-done').textContent).toBe('The program is built.\n\nThe program was tried and tested: 3 of 3 test cases from the plan passed.');
  press('Keep');
  expect(await r).toBe('keep');
  r = wizardDone(document, ['The program is built.']);
  press('Undo All');
  expect(await r).toBe('undo');
});
