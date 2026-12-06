// Input steps for a hidden run of a copy of the program (tryRun.ts): the "Steps to reproduce" of Ask AI's Debug mode, and the input
// commands of a PROBE block (debugProbe.ts). One step a line (or ;-separated in the user's box):
//   click cmdAdd / click Add x2 (by name or by caption) / dblclick lstNames / type txtName "Ola" / set chkAll 1 / menu File > Open
//   key Right x3 / hold Left 1s / mouse click 300, 200 / mouse right 300, 200 / mouse drag 100, 100 to 300, 200 / wait 2
// Keys go to a GameView as its own input, else to the form as real key presses (KeyDown, KeyPress, KeyUp, KeyPreview).
import { VBRef } from '../lang/values';
import type { ControlDef, FormDef } from '../model/types';
import { clickControl, controlNamed, ref, vbString } from './runAndFix';
import { settle, type TryRun } from './tryRun';

export type InputStep =
  | { kind: 'click' | 'dblclick'; control: string; times: number; text: string }
  | { kind: 'type'; control: string; value: string; text: string }
  | { kind: 'set'; control: string; value: string; text: string }
  | { kind: 'menu'; path: string[]; text: string }
  | { kind: 'key'; key: string; code: number; times: number; holdMs?: number; text: string }
  | { kind: 'mouse'; button: 1 | 2; x: number; y: number; to?: [number, number]; text: string }
  | { kind: 'wait'; ms: number; text: string };

/** The longest wait or hold (ms). */
export const MAX_WAIT_MS = 5000;

const KEYS: Record<string, number> = {
  left: 37, up: 38, right: 39, down: 40, space: 32, enter: 13, return: 13, escape: 27, esc: 27, tab: 9, backspace: 8, back: 8,
  shift: 16, ctrl: 17, control: 17, alt: 18, delete: 46, insert: 45, home: 36, end: 35, pageup: 33, pagedown: 34,
};
/** The key code of a key name (Right, vbKeyRight, A, 5, F1), or null. */
export function keyCode(name: string): number | null {
  const k = name.trim().replace(/^vbKey/i, '').toLowerCase();
  if (k in KEYS) return KEYS[k];
  if (/^[a-z]$/.test(k)) return k.toUpperCase().charCodeAt(0);
  if (/^[0-9]$/.test(k)) return k.charCodeAt(0);
  const f = /^f([1-9]|1[0-2])$/.exec(k);
  return f ? 111 + Number(f[1]) : null;
}
/** The KeyboardEvent.key of a key code. */
const DOM_KEYS: Record<number, string> = { 8: 'Backspace', 9: 'Tab', 13: 'Enter', 27: 'Escape', 32: ' ', 33: 'PageUp', 34: 'PageDown', 35: 'End', 36: 'Home',
  37: 'ArrowLeft', 38: 'ArrowUp', 39: 'ArrowRight', 40: 'ArrowDown', 45: 'Insert', 46: 'Delete', 16: 'Shift', 17: 'Control', 18: 'Alt' };
const domKey = (code: number): string => DOM_KEYS[code] ?? (code >= 112 && code <= 123 ? `F${code - 111}` : String.fromCharCode(code).toLowerCase());

const times = (s: string | undefined) => Math.min(20, Math.max(1, Number(s ?? 1)));
const seconds = (n: string, unit: string | undefined) => Math.min(MAX_WAIT_MS, /^ms$/i.test(unit ?? '') ? Number(n) : Number(n) * 1000);
const CONTROL = String.raw`(\w+(?:\(\d+\))?|"[^"]+")`;
const unquote = (s: string) => s.replace(/^"(.*)"$/, '$1');

/** One input step (a leading "do" is dropped), a reason it is wrong, or null when the text is not an input step at all. */
export function parseStep(raw: string): InputStep | string | null {
  const text = raw.trim().replace(/^do\s+/i, '').replace(/[.;]+$/, '');
  let m: RegExpExecArray | null;
  if ((m = new RegExp(String.raw`^(click|dblclick|double-click)\s+(?:on\s+)?${CONTROL}(?:\s*(?:x|times\s*)\s*(\d+)|\s+(twice|three times))?$`, 'i').exec(text))) {
    const n = m[4] ? (/twice/i.test(m[4]) ? 2 : 3) : times(m[3]);
    return { kind: /^click$/i.test(m[1]) ? 'click' : 'dblclick', control: unquote(m[2]), times: n, text };
  }
  if ((m = new RegExp(String.raw`^type\s+${CONTROL}\s+"((?:[^"]|"")*)"$`, 'i').exec(text))) return { kind: 'type', control: unquote(m[1]), value: m[2].replace(/""/g, '"'), text };
  if ((m = new RegExp(String.raw`^set\s+${CONTROL}\s+(?:to\s+)?(.+)$`, 'i').exec(text))) return { kind: 'set', control: unquote(m[1]), value: unquote(m[2].trim()), text };
  if ((m = /^menu\s+(.+)$/i.exec(text))) {
    const path = m[1].split(/\s*(?:>|->|\/)\s*/).map(s => unquote(s.trim())).filter(Boolean);
    return path.length ? { kind: 'menu', path, text } : 'write menu File > Open';
  }
  if ((m = /^(key|press|hold)\s+(\w+)(?:\s*x\s*(\d+))?(?:\s+(?:for\s+)?(\d+(?:\.\d+)?)\s*(ms|s|sec|seconds?)?)?$/i.exec(text))) {
    const code = keyCode(m[2]);
    if (code === null) return `unknown key ${m[2]}`;
    const hold = /^hold$/i.test(m[1]) ? seconds(m[4] ?? '0.5', m[5]) : undefined;
    return { kind: 'key', key: m[2], code, times: times(m[3]), ...(hold ? { holdMs: hold } : {}), text };
  }
  if ((m = /^mouse\s+(click|right|drag)\s+(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)(?:\s+(?:to\s+)?(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?))?$/i.exec(text))) {
    const drag = m[1].toLowerCase() === 'drag';
    if (drag !== (m[4] !== undefined)) return drag ? 'mouse drag needs two points: mouse drag x1, y1 to x2, y2' : 'a mouse click has one point';
    return { kind: 'mouse', button: m[1].toLowerCase() === 'right' ? 2 : 1, x: Number(m[2]), y: Number(m[3]), ...(drag ? { to: [Number(m[4]), Number(m[5])] as [number, number] } : {}), text };
  }
  if ((m = /^wait\s+(\d+(?:\.\d+)?)\s*(ms|s|sec|seconds?)?$/i.exec(text))) return { kind: 'wait', ms: seconds(m[1], m[2]), text };
  return null;
}

/**
 * The user's steps to reproduce as input steps: one a line or ;-separated. `steps` is null when any of them is not a step
 * VibeBasic can play (then the text only goes to the AI, and the automatic actions run).
 */
export function parseSteps(text: string): { steps: InputStep[] | null; bad: string[] } {
  const parts = text.split(/\r\n|\n|\r|;/).map(s => s.trim()).filter(Boolean);
  const steps: InputStep[] = [], bad: string[] = [];
  for (const p of parts) {
    const s = parseStep(p);
    if (s && typeof s !== 'string') steps.push(s); else bad.push(p);
  }
  return { steps: parts.length && !bad.length ? steps : null, bad };
}

const captionOf = (c: ControlDef) => String(c.props.Caption ?? '').replace(/&(?!&)/g, '').trim();
/** The control a step names on `form`: by name ("cmdAdd", "opt(1)"), else by its caption ("Add"). */
export function stepControl(form: FormDef, name: string): ControlDef | undefined {
  const byName = controlNamed(form, name);
  if (byName) return byName;
  const want = name.trim().toLowerCase();
  return form.controls.find(c => c.type !== 'Menu' && captionOf(c).toLowerCase() === want);
}
/** A menu caption to compare: case and a trailing "..." left out. */
const bare = (text: string) => text.toLowerCase().replace(/(?:\.{2,}|…)\s*$/, '').trim();
/** The menu item a path names (captions, or the last part as its name). */
function menuItem(form: FormDef, path: string[]): ControlDef | undefined {
  const menus = form.controls.filter(c => c.type === 'Menu');
  let parent: string | null = null;
  let found: ControlDef | undefined;
  for (const part of path) {
    const want = bare(part);
    found = menus.find(c => (c.parentId ?? null) === parent && (bare(captionOf(c)) === want || c.name.toLowerCase() === want));
    if (!found) return path.length === 1 ? menus.find(c => c.name.toLowerCase() === want) : undefined;
    parent = found.id;
  }
  return found;
}

/**
 * Plays `step` on the running copy `t` (form `form`). What could not be done goes into `log` as a line in brackets. Returns
 * false when the step did nothing (an unknown control, keys or mouse with nothing to take them).
 */
export async function playStep(t: TryRun, form: FormDef, step: InputStep, log: string[]): Promise<boolean> {
  const missing = (what: string) => { log.push(`  (${what})`); return false; };
  const control = (name: string) => stepControl(form, name);
  const gameDef = form.controls.find(c => c.type === 'GameView');
  const canvas = gameDef ? t.box.querySelector<HTMLElement>(`[data-control-id="${gameDef.id}"] canvas`) : null;
  const game = (detail: Record<string, unknown>) => canvas?.dispatchEvent(new CustomEvent('vbuseraction', { bubbles: true, detail }));
  const at = (c: ControlDef) => `${form.name}.${ref(c)}`;
  switch (step.kind) {
    case 'click': case 'dblclick': {
      const c = control(step.control);
      if (!c) return missing(`there is no control ${step.control} on ${form.name}`);
      for (let i = 0; i < step.times; i++) {
        if (step.kind === 'click') await clickControl(t, form.name, c);
        else await t.session.fire(form.name, `${c.name}_DblClick`, c.index === null || c.index === undefined ? [] : [new VBRef(c.index)]).catch(() => {});
        await settle(40);
      }
      return true;
    }
    case 'type': {
      const c = control(step.control);
      if (!c) return missing(`there is no control ${step.control} on ${form.name}`);
      await t.session.immediate(`${at(c)}.Text = ${vbString(step.value)}`).catch(() => '');
      return true;
    }
    case 'set': {
      const c = control(step.control);
      if (!c) return missing(`there is no control ${step.control} on ${form.name}`);
      const v = step.value;
      if (/^(ListBox|ComboBox|FileListBox|DirListBox)$/.test(c.type) && /^\d+$/.test(v)) {
        const count = Number(await t.session.immediate(`? ${at(c)}.ListCount`).catch(() => '0'));
        if (Number(v) >= count) return missing(`${ref(c)} has ${count === 1 ? '1 item' : `${count} items`}, so there is no item ${v}`);
      }
      const statement = c.type === 'CheckBox' ? `${at(c)}.Value = ${/^(1|true|yes|on|checked)$/i.test(v) ? 1 : /^(2|grayed)$/i.test(v) ? 2 : 0}`
        : c.type === 'OptionButton' ? `${at(c)}.Value = True`
          : /^(ListBox|ComboBox|FileListBox|DirListBox)$/.test(c.type) && /^-?\d+$/.test(v) ? `${at(c)}.ListIndex = ${v}`
            : /^(HScrollBar|VScrollBar|Slider)$/.test(c.type) ? `${at(c)}.Value = ${Number(v) || 0}`
              : `${at(c)}.Text = ${vbString(v)}`;
      await t.session.immediate(statement).catch(() => '');
      return true;
    }
    case 'menu': {
      const m = menuItem(form, step.path);
      if (!m) return missing(`there is no menu ${step.path.join(' > ')} on ${form.name}`);
      await t.session.fire(form.name, `${m.name}_Click`, m.index === null || m.index === undefined ? [] : [new VBRef(m.index)]).catch(() => {});
      return true;
    }
    case 'key': {
      for (let i = 0; i < step.times; i++) {
        if (canvas) {
          game({ verb: 'key', code: step.code, down: true, shift: 0 });
          await settle(step.holdMs ?? 60);
          game({ verb: 'key', code: step.code, down: false, shift: 0 });
        } else {
          // a real key press on the focused control (else the form): KeyDown, KeyPress, KeyUp as the form window raises them
          const active = t.box.ownerDocument.activeElement;
          const target = active && t.box.contains(active) ? active : (t.box.querySelector('[data-control-id]')?.parentElement ?? t.box.firstElementChild ?? t.box);
          const init = { key: domKey(step.code), keyCode: step.code, which: step.code, bubbles: true, cancelable: true };
          target.dispatchEvent(new KeyboardEvent('keydown', init));
          await settle(step.holdMs ?? 30);
          target.dispatchEvent(new KeyboardEvent('keyup', init));
        }
        await settle(30);
      }
      return true;
    }
    case 'mouse': {
      if (!canvas) return missing('the mouse is played in a GameView only, and this form has none');
      const { button, x, y, to } = step;
      game({ verb: 'mouse', kind: 'down', button, shift: 0, x, y });
      await settle(30);
      if (to) {
        game({ verb: 'mouse', kind: 'move', button: 0, shift: 0, x: (x + to[0]) / 2, y: (y + to[1]) / 2 });
        await settle(30);
        game({ verb: 'mouse', kind: 'move', button: 0, shift: 0, x: to[0], y: to[1] });
        await settle(30);
      }
      game({ verb: 'mouse', kind: 'up', button, shift: 0, x: to?.[0] ?? x, y: to?.[1] ?? y, ...(to || button === 2 ? { click: false } : {}) });
      return true;
    }
    case 'wait': await settle(step.ms); return true;
  }
}
