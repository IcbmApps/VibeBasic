// The user's input while the program runs from the IDE, kept as steps Ask AI's Debug mode can play again on a copy (ai/inputSteps.ts):
// click cmdAdd / dblclick lstNames / type txtName "Ola" / set chkAll 1 / menu File > Open / key Right / hold Left 1.2s /
// mouse click 300, 200 / mouse drag 100, 100 to 300, 200 / wait 2. Run > Ask AI About What Just Happened sends the last 30 seconds.
// Only in memory, only while the program runs from the IDE (RunSession mode 'ide'); nothing is written anywhere.
import { isGameType } from '../model/game';
import type { ControlDef, FormDef, PropValue } from '../model/types';
import type { FromWindow } from './protocol';

/** How far back the steps go (ms), the most steps kept, and the longest wait put between two steps (s). */
export const RECORD_MS = 30000;
export const MAX_RECORDED = 200;
const MAX_WAIT_S = 5;
/** A pause longer than this (ms) between two steps becomes a wait step. */
const WAIT_FROM_MS = 1000;
/** A key held longer than this (ms) becomes a hold step. */
const HOLD_FROM_MS = 300;
/** A mouse that moved less than this (screen px) between down and up is a click, else a drag. */
const DRAG_PX = 6;

interface Step { at: number; text: string; form: string; control?: string; kind?: 'type' | 'key';
  /** When a hold ended (the time after it is the pause before the next step). */ end?: number }

const NAMES: Record<number, string> = {
  37: 'Left', 38: 'Up', 39: 'Right', 40: 'Down', 32: 'Space', 13: 'Enter', 27: 'Escape', 9: 'Tab', 8: 'Backspace', 16: 'Shift', 17: 'Ctrl',
  18: 'Alt', 46: 'Delete', 45: 'Insert', 36: 'Home', 35: 'End', 33: 'PageUp', 34: 'PageDown',
};
/** The name a step uses for a key code (Right, A, 5, F1), or null for a key the steps cannot name. */
export function keyName(code: number): string | null {
  if (NAMES[code]) return NAMES[code];
  if ((code >= 65 && code <= 90) || (code >= 48 && code <= 57)) return String.fromCharCode(code);
  if (code >= 112 && code <= 123) return `F${code - 111}`;
  return null;
}
const ref = (c: ControlDef) => (c.index === null || c.index === undefined ? c.name : `${c.name}(${c.index})`);
const quote = (v: string) => `"${v.replace(/"/g, '""')}"`;
const TEXT = /^(TextBox|RichTextBox|ComboBox|MaskEdBox)$/;
const LISTS = /^(ListBox|FileListBox|DirListBox)$/;
const caption = (c: ControlDef) => String(c.props.Caption ?? '').replace(/&(?!&)/g, '').trim();

export class InputRecorder {
  private steps: Step[] = [];
  private keysDown = new Map<string, { at: number; code: number }>();
  private mouseDown: { at: number; x: number; y: number; button: number } | null = null;
  constructor(private readonly now: () => number = () => Date.now()) {}

  /** Notes message `m` of form `form` from control `target` (null: the form itself). */
  note(form: FormDef, target: ControlDef | null, m: FromWindow): void {
    const at = this.now();
    if (m.t === 'state' && target) this.state(form, target, m.props, at);
    else if (m.t === 'event' && target) this.event(form, target, m.event, m.args, m.state, at);
    else if (m.t === 'event' && !target && m.event === 'KeyDown') this.key(form.name, Number(m.args[0]), at, true);
  }

  private add(step: Omit<Step, 'at'>, at: number): void {
    const last = this.steps[this.steps.length - 1];
    // typing in one box is one step with the text as it is now
    if (step.kind === 'type' && last?.kind === 'type' && last.control === step.control && last.form === step.form) { last.text = step.text; last.at = at; return; }
    this.steps.push({ ...step, at });
    if (this.steps.length > MAX_RECORDED) this.steps.splice(0, this.steps.length - MAX_RECORDED);
  }

  private event(form: FormDef, c: ControlDef, event: string, args: (number | string)[], state: Record<string, PropValue> | undefined, at: number): void {
    if (c.type === 'Menu' && event === 'Click') {
      const path: string[] = [];
      for (let m: ControlDef | undefined = c; m; m = m.parentId ? form.controls.find(x => x.id === m!.parentId) : undefined) path.unshift(caption(m) || m.name);
      this.add({ text: `menu ${path.join(' > ')}`, form: form.name }, at);
      return;
    }
    if (event === 'Change' || event === 'Click' || event === 'DblClick') {
      const s = state ?? {};
      if (event === 'Change' && TEXT.test(c.type) && s.Text !== undefined) { this.add({ text: `type ${ref(c)} ${quote(String(s.Text))}`, form: form.name, control: ref(c), kind: 'type' }, at); return; }
      if (event === 'Click' && LISTS.test(c.type) && s.ListIndex !== undefined) { this.add({ text: `set ${ref(c)} ${Number(s.ListIndex)}`, form: form.name }, at); return; }
      if (event === 'Click' && (c.type === 'CheckBox' || c.type === 'OptionButton') && s.Value !== undefined) {
        this.add({ text: `set ${ref(c)} ${c.type === 'OptionButton' ? 1 : Number(s.Value === true ? 1 : s.Value)}`, form: form.name }, at);
        return;
      }
      if (event === 'Click' && !isGameType(c.type)) this.add({ text: `click ${ref(c)}`, form: form.name }, at);
      else if (event === 'DblClick') this.add({ text: `dblclick ${ref(c)}`, form: form.name }, at);
      return;
    }
    // keys on a control that takes text are in its text (type steps); other keys are steps of their own
    if (event === 'KeyDown' && !TEXT.test(c.type)) this.key(form.name, Number(args[0]), at, true);
  }

  private state(form: FormDef, c: ControlDef, props: Record<string, PropValue>, at: number): void {
    if (props.Text !== undefined && TEXT.test(c.type)) { this.add({ text: `type ${ref(c)} ${quote(String(props.Text))}`, form: form.name, control: ref(c), kind: 'type' }, at); return; }
    if (props.ListIndex !== undefined && LISTS.test(c.type)) { this.add({ text: `set ${ref(c)} ${Number(props.ListIndex)}`, form: form.name }, at); return; }
    if (props.Value !== undefined && (c.type === 'CheckBox' || c.type === 'OptionButton')) { this.add({ text: `set ${ref(c)} ${c.type === 'OptionButton' ? 1 : Number(props.Value === true ? 1 : props.Value)}`, form: form.name }, at); return; }
    if (typeof props.UserAction !== 'string' || !isGameType(c.type)) return;
    let a: Record<string, unknown>;
    try { a = JSON.parse(props.UserAction) as Record<string, unknown>; } catch { return; }
    if (a.verb === 'key') this.key(form.name, Number(a.code), at, a.down === true, true);
    else if (a.verb === 'mouse') {
      const x = Math.round(Number(a.x) || 0), y = Math.round(Number(a.y) || 0), button = Number(a.button) || 0;
      if (a.kind === 'down') this.mouseDown = { at, x, y, button };
      else if (a.kind === 'up' && this.mouseDown) {
        const d = this.mouseDown;
        this.mouseDown = null;
        const moved = Math.hypot(x - d.x, y - d.y) >= DRAG_PX;
        this.add({ text: moved ? `mouse drag ${d.x}, ${d.y} to ${x}, ${y}` : `mouse ${d.button === 2 ? 'right' : 'click'} ${d.x}, ${d.y}`, form: form.name }, d.at);
      }
    }
  }

  /**
   * A key down or up. A GameView reports both (`withUp`): the press is a step at once, and becomes a hold when the key comes up
   * after a while. An ordinary form reports a KeyDown only (and the key repeats as it is held): each is a press, and presses of
   * one key in a row are one step (`key Right x3`).
   */
  private key(formName: string, code: number, at: number, down: boolean, withUp = false): void {
    const name = keyName(code);
    if (!name) return;
    if (!withUp) {
      if (!down) return;
      const last = this.steps[this.steps.length - 1];
      const m = last && last.form === formName && last.kind === 'key' ? new RegExp(`^key ${name}(?: x(\\d+))?$`).exec(last.text) : null;
      if (m && at - last.at <= WAIT_FROM_MS) { last.text = `key ${name} x${Number(m[1] ?? 1) + 1}`; last.at = at; return; }
      this.add({ text: `key ${name}`, form: formName, kind: 'key' }, at);
      return;
    }
    const held = this.keysDown.get(name);
    if (down) {
      if (held) return;   // the key repeats while it is held
      this.keysDown.set(name, { at, code });
      this.add({ text: `key ${name}`, form: formName }, at);
      return;
    }
    if (!held) return;
    this.keysDown.delete(name);
    const ms = at - held.at;
    const s = this.steps.find(x => x.at === held.at && x.text === `key ${name}`);
    if (s && ms >= HOLD_FROM_MS) { s.text = `hold ${name} ${Math.min(ms, MAX_WAIT_S * 1000) / 1000}s`; s.end = at; }
  }

  /**
   * The steps of the last `ms` (RECORD_MS), oldest first, with a wait step for each pause of more than a second, and the form
   * most of them were on (null: none).
   */
  recent(ms = RECORD_MS): { steps: string[]; form: string | null } {
    const from = this.now() - ms;
    const kept = this.steps.filter(s => s.at >= from);
    const out: string[] = [];
    kept.forEach((s, i) => {
      const gap = i ? s.at - (kept[i - 1].end ?? kept[i - 1].at) : 0;
      if (gap > WAIT_FROM_MS) out.push(`wait ${Math.min(MAX_WAIT_S, Math.round(gap / 100) / 10)}`);
      out.push(s.text);
    });
    const count = new Map<string, number>();
    for (const s of kept) count.set(s.form, (count.get(s.form) ?? 0) + 1);
    const form = [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
    return { steps: out, form };
  }

  clear(): void { this.steps = []; this.keysDown.clear(); this.mouseDown = null; }
}
