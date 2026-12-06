// @vitest-environment jsdom
// Tools > Improve with AI: the loop keeps a round that works, undoes one whose errors stay, tells later rounds what
// happened, and stops on Cancel or when it gets stuck.
import { afterEach, expect, test } from 'vitest';
import { STUCK_AFTER, improveDialog, improveLoop, improvePrompt, improveSummary, type ImproveChoices, type ImproveSteps } from '../../src/ai/improve';
import type { RunAndFixResult } from '../../src/ai/runAndFix';
import { IdeState } from '../../src/ide/ideState';
import { newProject } from '../../src/model/controls';
import { setCodeCmd } from '../../src/model/commands';

afterEach(() => { document.body.innerHTML = ''; });

function setup(rounds = 3, tryAfter = true) {
  const ide = new IdeState(newProject());
  const form = ide.project.forms[0];
  form.code = "' start";
  const c: ImproveChoices = { goal: 'More fun', rounds, formId: form.id, tryAfter, effort: 'normal' };
  return { ide, form, c };
}

/** Steps where round n appends a line to the code, and the try answers from `checks` in order. */
function fake(ide: IdeState, formId: string, checks: RunAndFixResult['outcome'][], asked: string[] = []): ImproveSteps {
  let n = 0;
  return {
    ask: async prompt => {
      asked.push(prompt);
      n++;
      const f = ide.project.forms.find(x => x.id === formId)!;
      ide.stack.execute(setCodeCmd(formId, `${f.code}\n' round ${n}`));
      return { outcome: 'applied', what: `idea ${n}` };
    },
    check: async () => ({ outcome: checks.shift() ?? 'ok', fixed: 0, detail: 'Run-time error 9: Subscript out of range' }),
  };
}

test('kept rounds stay as their own undo steps; a round whose errors stay is undone', async () => {
  const { ide, form, c } = setup(3);
  const asked: string[] = [];
  const r = await improveLoop(ide, c, fake(ide, form.id, ['ok', 'still failing', 'ok'], asked));
  expect(r.ended).toBe('done');
  expect(r.notes.map(n => n.outcome)).toEqual(['kept', 'undone', 'kept']);
  expect(form.code).toBe("' start\n' round 1\n' round 3");
  expect(ide.stack.depth).toBe(2);
  // the third round hears what the first two did
  expect(asked[2]).toContain('Round 1 (kept): idea 1');
  expect(asked[2]).toMatch(/Round 2 \(undone: Run-time error 9.*\): idea 2/);
  ide.stack.undo();
  expect(form.code).toBe("' start\n' round 1");
});

test('the run stops after STUCK_AFTER rounds in a row that came to nothing', async () => {
  const { ide, form, c } = setup(10);
  const r = await improveLoop(ide, c, fake(ide, form.id, Array(10).fill('gave up')));
  expect(r.ended).toBe('stuck');
  expect(r.notes).toHaveLength(STUCK_AFTER);
  expect(form.code).toBe("' start");
  expect(improveSummary(r, c)).toContain(`${STUCK_AFTER} rounds in a row`);
});

test('Cancel in the AI window ends the run and keeps the rounds before it', async () => {
  const { ide, form, c } = setup(5);
  const steps = fake(ide, form.id, []);
  const ask = steps.ask;
  let calls = 0;
  steps.ask = async (p, r, t) => (++calls === 2 ? { outcome: 'cancel' } : ask(p, r, t));
  const r = await improveLoop(ide, c, steps);
  expect(r.ended).toBe('cancel');
  expect(r.kept).toBe(1);
  expect(form.code).toBe("' start\n' round 1");
});

test('a cancelled try undoes the unchecked round', async () => {
  const { ide, form, c } = setup(3);
  const r = await improveLoop(ide, c, fake(ide, form.id, ['ok', 'cancel']));
  expect(r.ended).toBe('cancel');
  expect(r.notes.map(n => n.outcome)).toEqual(['kept', 'undone']);
  expect(form.code).toBe("' start\n' round 1");
});

test('without the try every applied round is kept; a round with no usable answer changes nothing', async () => {
  const { ide, form, c } = setup(3, false);
  const steps = fake(ide, form.id, []);
  const ask = steps.ask;
  let calls = 0;
  steps.ask = async (p, r, t) => (++calls === 2 ? { outcome: 'not understood' } : ask(p, r, t));
  const r = await improveLoop(ide, c, steps);
  expect(r.notes.map(n => n.outcome)).toEqual(['kept', 'nothing', 'kept']);
  expect(improveSummary(r, c)).toContain('2 of 3 rounds kept (the program was not tried between rounds)');
});

test('the request names the goal and the round, and asks for one improvement', () => {
  const p = improvePrompt('Nicer look', 2, 4, []);
  expect(p).toContain('round 2 of 4');
  expect(p).toContain('The goal of the run: Nicer look');
  expect(p).toContain('Make ONE improvement');
  expect(p).not.toContain('Earlier rounds');
});

test('the dialog asks for a goal before it starts, and keeps the rounds within limits', async () => {
  const forms = [{ id: 'a', name: 'Form1' }];
  const shown = improveDialog(document, forms, 'a');
  const start = () => [...document.querySelectorAll<HTMLButtonElement>('.dlg98 button')].find(b => b.textContent === 'Start')!.click();
  start();
  await new Promise(r => setTimeout(r, 0));
  expect(document.body.textContent).toContain('Say what the rounds should work toward');
  [...document.querySelectorAll<HTMLButtonElement>('.dlg98 button')].find(b => b.textContent === 'OK')!.click();
  await new Promise(r => setTimeout(r, 0));
  (document.querySelector('.aiimp-goal') as HTMLTextAreaElement).value = 'More levels';
  (document.querySelector('.aiimp-rounds') as HTMLInputElement).value = '99';
  start();
  const c = await shown;
  expect(c).toMatchObject({ goal: 'More levels', rounds: 30, formId: 'a', tryAfter: true });
});
