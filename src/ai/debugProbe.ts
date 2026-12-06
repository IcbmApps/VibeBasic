// Ask AI's PROBE rounds (Debug mode, code mode): instead of a fix, the model may answer with a PROBE block that asks VibeBasic
// to run the program and show it values. VibeBasic adds Debug.Print lines to a copy of the code (never to the project), runs the
// copy in a hidden box with the sandboxed backend (tryRun.ts), plays the input the block asks for, reads expressions inside the
// module, and sends back one report in the order things happened. The model can then test its guess ("is CameraX really 0?")
// instead of trusting what the code or a comment seems to say. Plan: docs/superpowers/plans/2026-12-06-ask-ai-debug-mode.md, part 2.
//
//   PROBE
//   trace cmdAdd_Click                      Debug.Print on entry (with its simple arguments) and before End Sub
//   print SortList start: n                 Debug.Print at the start of SortList
//   print SortList before "a(j) = tmp": i, j, a(i)
//   print SortList end: total
//   click cmdAdd                            input: click / dblclick / type txt "text" / key Right x3 / mouse click 300, 200 / wait 2
//   ? gTotal, lblTotal.Caption              read expressions inside the module the request is about
//   END PROBE
import type { Backend } from '../backend/backend';
import type { ControlDef, Project } from '../model/types';
import { listProcedures, type ProcInfo } from '../model/procedures';
import { clickControl, controlNamed, ref, vbString } from './runAndFix';
import { openTry, settle } from './tryRun';

export type ProbeAt = 'start' | 'end' | { before: string };
export type ProbeLine =
  | { kind: 'trace'; proc: string; module?: string; text: string }
  | { kind: 'print'; proc: string; module?: string; at: ProbeAt; exprs: string[]; text: string }
  | { kind: 'read'; exprs: string[]; text: string }
  | { kind: 'click' | 'dblclick'; control: string; text: string }
  | { kind: 'type'; control: string; value: string; text: string }
  | { kind: 'key'; key: string; code: number; times: number; text: string }
  | { kind: 'mouse'; button: 1 | 2; x: number; y: number; to?: [number, number]; text: string }
  | { kind: 'wait'; ms: number; text: string };
export interface Probe { lines: ProbeLine[]; bad: string[] }

/** The most lines of a PROBE block that are used, the longest wait, and how long one probe may run in all (ms). */
export const MAX_PROBE_LINES = 30;
export const MAX_WAIT_MS = 5000;
export const PROBE_DEADLINE_MS = 15000;
/** The most lines and characters of a report. */
export const MAX_REPORT_LINES = 80;
export const MAX_REPORT_CHARS = 6000;
/** How long the copy runs before the first input, and after each one (ms). */
export const PROBE_WARMUP_MS = 600;
export const PROBE_STEP_MS = 250;
/** Marks the Debug.Print lines VibeBasic added, so the report tells them from the program's own. */
const MARK = '\u0002';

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

/** `text` without a ' comment (a ' inside a string stays). */
function withoutComment(text: string): string {
  let inString = false;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '"') inString = !inString;
    else if (text[i] === "'" && !inString) return text.slice(0, i);
  }
  return text;
}

/** The expressions of a comma-separated list, split only outside brackets and strings. */
export function splitExprs(text: string): string[] {
  const out: string[] = [];
  let depth = 0, inString = false, cur = '';
  for (const c of text) {
    if (c === '"') inString = !inString;
    if (!inString) {
      if (c === '(') depth++;
      else if (c === ')') depth = Math.max(0, depth - 1);
      else if (c === ',' && depth === 0) { out.push(cur.trim()); cur = ''; continue; }
    }
    cur += c;
  }
  if (cur.trim()) out.push(cur.trim());
  return out.filter(Boolean);
}

const NAME = String.raw`(?:(\w+)\.)?(\w+)`;
const PRINT = new RegExp(String.raw`^print\s+${NAME}\s+(start|end|before\s+"((?:[^"]|"")*)")\s*:\s*(.+)$`, 'i');

/** One line of a PROBE block, or a reason it was not understood. */
function parseLine(raw: string): ProbeLine | string {
  const text = withoutComment(raw).trim().replace(/^do\s+/i, '');
  let m: RegExpExecArray | null;
  if ((m = new RegExp(String.raw`^trace\s+${NAME}$`, 'i').exec(text))) return { kind: 'trace', module: m[1], proc: m[2], text };
  if ((m = PRINT.exec(text))) {
    const exprs = splitExprs(m[5]);
    if (!exprs.length) return 'print needs one or more expressions after the colon';
    const at: ProbeAt = /^start$/i.test(m[3]) ? 'start' : /^end$/i.test(m[3]) ? 'end' : { before: m[4].replace(/""/g, '"') };
    return { kind: 'print', module: m[1], proc: m[2], at, exprs, text };
  }
  if (/^print\b/i.test(text)) return 'write print <procedure> start: / end: / before "<code on the line>": <expressions>';
  if ((m = /^(?:\?|read\s)\s*(.+)$/i.exec(text))) {
    const exprs = splitExprs(m[1]);
    return exprs.length ? { kind: 'read', exprs, text } : 'nothing to read';
  }
  if ((m = /^(click|dblclick)\s+(\w+(?:\(\d+\))?)$/i.exec(text))) return { kind: m[1].toLowerCase() as 'click' | 'dblclick', control: m[2], text };
  if ((m = /^type\s+(\w+(?:\(\d+\))?)\s+"((?:[^"]|"")*)"$/i.exec(text))) return { kind: 'type', control: m[1], value: m[2].replace(/""/g, '"'), text };
  if ((m = /^key\s+(\w+)(?:\s*x\s*(\d+))?$/i.exec(text))) {
    const code = keyCode(m[1]);
    return code === null ? `unknown key ${m[1]}` : { kind: 'key', key: m[1], code, times: Math.min(20, Math.max(1, Number(m[2] ?? 1))), text };
  }
  if ((m = /^mouse\s+(click|right|drag)\s+(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)(?:\s+(?:to\s+)?(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?))?$/i.exec(text))) {
    const drag = m[1].toLowerCase() === 'drag';
    if (drag !== (m[4] !== undefined)) return drag ? 'mouse drag needs two points: mouse drag x1, y1 to x2, y2' : 'a mouse click has one point';
    return { kind: 'mouse', button: m[1].toLowerCase() === 'right' ? 2 : 1, x: Number(m[2]), y: Number(m[3]), ...(drag ? { to: [Number(m[4]), Number(m[5])] as [number, number] } : {}), text };
  }
  if ((m = /^wait\s+(\d+(?:\.\d+)?)\s*(ms|s|sec|seconds?)?$/i.exec(text))) {
    const ms = /^ms$/i.test(m[2] ?? '') ? Number(m[1]) : Number(m[1]) * 1000;
    return { kind: 'wait', ms: Math.min(MAX_WAIT_MS, ms), text };
  }
  return 'not a probe command';
}

/** The PROBE block of a reply (also inside a code fence), or null when there is none. */
export function findProbe(reply: string): Probe | null {
  const lines = reply.split(/\r\n|\n|\r/);
  const start = lines.findIndex(l => /^\s*PROBE\s*:?\s*$/i.test(l));
  if (start < 0) return null;
  const probe: Probe = { lines: [], bad: [] };
  for (const raw of lines.slice(start + 1)) {
    if (/^\s*END\s*PROBE\s*$/i.test(raw) || /^\s*```/.test(raw)) break;
    if (!withoutComment(raw).trim()) continue;
    if (probe.lines.length + probe.bad.length >= MAX_PROBE_LINES) { probe.bad.push(`only the first ${MAX_PROBE_LINES} lines are used`); break; }
    const line = parseLine(raw);
    if (typeof line === 'string') probe.bad.push(`"${raw.trim()}": ${line}`); else probe.lines.push(line);
  }
  return probe;
}

/** Whether `reply` asks for a probe. */
export const hasProbe = (reply: string): boolean => findProbe(reply) !== null;

type Item = Project['forms'][number] | Project['modules'][number];
const isForm = (p: Project, it: Item) => p.forms.includes(it as Project['forms'][number]);
/** A procedure's simple parameters (typed as a number, String, Boolean, Date or Currency, not arrays): traced with their values. */
const SIMPLE = /^(?:Integer|Long|Single|Double|String|Boolean|Byte|Currency|Date)$/i;
function simpleParams(header: string): string[] {
  const inside = /\(([^)]*)\)/.exec(header)?.[1] ?? '';
  return splitExprs(inside).flatMap(p => {
    const m = /^(?:Optional\s+)?(?:ByVal\s+|ByRef\s+)?(\w+)\s+As\s+(\w+)/i.exec(p.trim());
    return m && !/\(\s*\)/.test(p) && SIMPLE.test(m[2]) ? [m[1]] : [];
  });
}

/** The copy of `project` a probe runs, with what is needed to read its report. */
export interface AppliedProbe {
  project: Project;
  /** For each changed module (lower-case name): the original line of each line of its new code (null: a line VibeBasic added). */
  lines: Map<string, (number | null)[]>;
  /** The reads (? lines), each an expression and the Immediate command that gives its value. */
  reads: Map<ProbeLine, { expr: string; command: string }[]>;
  bad: string[];
}

/** Adds the probe's lines to a copy of `project`; `itemId` is the form or module the request is about (reads go there). */
export function applyProbe(project: Project, probe: Probe, itemId: string): AppliedProbe {
  const p: Project = structuredClone(project);
  const items: Item[] = [...p.forms, ...p.modules];
  const home = items.find(i => i.id === itemId) ?? p.forms[0];
  const bad = [...probe.bad];
  // the lines to add, by item and by the 0-based line they go before
  const adds = new Map<Item, Map<number, string[]>>();
  const add = (it: Item, before: number, text: string) => {
    const at = adds.get(it) ?? new Map<number, string[]>();
    adds.set(it, at);
    at.set(before, [...(at.get(before) ?? []), text]);
  };
  const find = (module: string | undefined, name: string): { it: Item; proc: ProcInfo } | null => {
    const order = module ? items.filter(i => i.name.toLowerCase() === module.toLowerCase()) : [home, ...items.filter(i => i !== home)];
    for (const it of order) {
      const proc = listProcedures(it.code).find(x => x.name.toLowerCase() === name.toLowerCase());
      if (proc) return { it, proc };
    }
    return null;
  };
  const say = (label: string, parts: string[]) => `Debug.Print Chr(2) & ${vbString(label)}${parts.map((e, i) => ` & ${vbString(`${i ? ',' : ''} ${e}=`)} & vbProbeText(${e})`).join('')}`;
  /** The 0-based line after a procedure's header (its continuation lines included). */
  const bodyStart = (code: string[], proc: ProcInfo) => { let i = proc.line - 1; while (i < proc.endLine - 1 && / _\s*$/.test(code[i])) i++; return i + 1; };
  for (const line of probe.lines) {
    if (line.kind !== 'trace' && line.kind !== 'print') continue;
    const found = find(line.module, line.proc);
    if (!found) { bad.push(`"${line.text}": there is no procedure ${line.module ? `${line.module}.` : ''}${line.proc}`); continue; }
    const { it, proc } = found;
    const code = it.code.split(/\r\n|\n|\r/);
    const start = bodyStart(code, proc);
    if (line.kind === 'trace') {
      const params = simpleParams(code.slice(proc.line - 1, start).join(' '));
      add(it, start, say(`-> ${proc.name}(`, params).replace(/$/, ' & ")"'));
      add(it, proc.endLine - 1, proc.kind === 'function' && !proc.property ? say(`<- ${proc.name} returns`, []).replace(/$/, ` & " " & vbProbeText(${proc.name})`) : say(`<- ${proc.name}`, []));
      continue;
    }
    let before: number;
    if (line.at === 'start') before = start;
    else if (line.at === 'end') before = proc.endLine - 1;
    else {
      const want = line.at.before.replace(/\s+/g, ' ').trim().toLowerCase();
      const i = code.findIndex((l, n) => n >= start && n < proc.endLine - 1 && l.replace(/\s+/g, ' ').toLowerCase().includes(want));
      if (!want || i < 0) { bad.push(`"${line.text}": no line in ${proc.name} has ${JSON.stringify(line.at.before)}`); continue; }
      before = i;
      while (before > start && / _\s*$/.test(code[before - 1])) before--;   // before the whole statement
    }
    const where = line.at === 'start' ? 'start' : line.at === 'end' ? 'end' : `before ${JSON.stringify(line.at.before)}`;
    add(it, before, say(`${proc.name} ${where}:`, line.exprs));
  }
  // the reads: a function in the module the request is about, so its private variables are in reach
  const reads = new Map<ProbeLine, { expr: string; command: string }[]>();
  let n = 0;
  const readFns: string[] = [];
  for (const line of probe.lines) {
    if (line.kind !== 'read') continue;
    reads.set(line, line.exprs.map(expr => {
      const fn = `vbProbeRead${++n}`;
      readFns.push(`Public Function ${fn}() As String`, '    On Error GoTo vbProbeFail', `    ${fn} = vbProbeText(${expr})`, '    Exit Function',
        'vbProbeFail:', `    ${fn} = "(error " & Err.Number & ": " & Err.Description & ")"`, 'End Function');
      return { expr, command: `? ${isForm(p, home) ? `${home.name}.` : ''}${fn}()` };
    }));
  }
  if (readFns.length && !adds.has(home)) adds.set(home, new Map());
  const helper = ['Private Function vbProbeText(v As Variant) As String', '    On Error GoTo vbProbeFail',
    '    If IsObject(v) Then', '        If v Is Nothing Then vbProbeText = "Nothing" Else vbProbeText = "(object " & TypeName(v) & ")"',
    '    ElseIf IsArray(v) Then', '        vbProbeText = "(array " & LBound(v) & " To " & UBound(v) & ")"',
    '    ElseIf VarType(v) = vbString Then', '        vbProbeText = """" & v & """"',
    '    Else', '        vbProbeText = CStr(v)', '    End If', '    Exit Function',
    'vbProbeFail:', '    vbProbeText = "(error " & Err.Number & ")"', 'End Function'];
  const lines = new Map<string, (number | null)[]>();
  for (const [it, at] of adds) {
    const code = it.code.split(/\r\n|\n|\r/);
    const out: string[] = [], map: (number | null)[] = [];
    code.forEach((text, i) => {
      for (const extra of at.get(i) ?? []) { out.push(extra); map.push(null); }
      out.push(text); map.push(i + 1);
    });
    const tail = ['', ...helper, ...(it === home ? readFns : [])];
    out.push(...tail); map.push(...tail.map(() => null));
    it.code = out.join('\n');
    lines.set(it.name.toLowerCase(), map);
  }
  return { project: p, lines, reads, bad };
}

/** What the model is told when a PROBE block has nothing VibeBasic can run. */
const NOTHING = 'Your PROBE block had nothing VibeBasic could run.';

/**
 * Runs `probe` on a copy of `project` and returns the report for the model. `itemId`: the form or module the request is about
 * (a form starts the copy; a module's program starts with the startup form). `onStep` is told each input as it is played.
 */
export async function runProbe(project: Project, base: Backend, doc: Document, probe: Probe, itemId: string,
  o: { signal?: AbortSignal; onStep?: (what: string) => void; warmupMs?: number; stepMs?: number } = {}): Promise<string> {
  const applied = applyProbe(project, probe, itemId);
  const p = applied.project;
  const form = p.forms.find(f => f.id === itemId) ?? p.forms.find(f => f.name.toLowerCase() === p.startupForm.toLowerCase()) ?? p.forms[0];
  const head = `What happened when VibeBasic ran your probe (a copy of the program, started with ${form?.name ?? 'Sub Main'}):`;
  const bad = applied.bad.length ? [`Not done: ${applied.bad.join('; ')}.`] : [];
  if (!probe.lines.length) return [NOTHING, ...bad].join('\n');
  if (form) p.startupForm = form.name;
  const log: string[] = [];
  const t = openTry(p, base, doc, { onPrint: text => {
    const line = text.replace(/\r?\n$/, '');
    log.push(line.startsWith(MARK) ? `  ${line.slice(1)}` : `  (the program's Debug.Print) ${line}`);
  } });
  const stepMs = o.stepMs ?? PROBE_STEP_MS;
  const deadline = Date.now() + PROBE_DEADLINE_MS;
  const gameDef = form?.controls.find(c => c.type === 'GameView');
  const canvas = () => (gameDef ? t.box.querySelector<HTMLElement>(`[data-control-id="${gameDef.id}"] canvas`) : null);
  const game = (detail: Record<string, unknown>) => canvas()?.dispatchEvent(new CustomEvent('vbuseraction', { bubbles: true, detail }));
  const stopped = () => o.signal?.aborted || t.ended() || !!t.found() || Date.now() > deadline;
  let timedOut = false;
  /** The last input played (empty: none yet), to say after what the program ended. */
  let lastAction = '';
  try {
    try { await t.session.start(); } catch { /* an error comes through onBreak */ }
    await settle(o.warmupMs ?? PROBE_WARMUP_MS);
    for (const line of probe.lines) {
      if (line.kind === 'trace' || line.kind === 'print') continue;
      if (stopped()) { timedOut = Date.now() > deadline; break; }
      if (line.kind === 'read') {
        for (const r of applied.reads.get(line) ?? []) {
          const value = (await t.session.immediate(r.command).catch(e => `(error: ${e instanceof Error ? e.message : String(e)})`)).replace(/\r?\n$/, '').trim();
          log.push(`? ${r.expr} = ${value}`);
        }
        continue;
      }
      o.onStep?.(line.text);
      log.push(`> ${line.text}`);
      lastAction = line.text;
      const control = (name: string): ControlDef | undefined => {
        const c = form ? controlNamed(form, name) : undefined;
        if (!c) log.push(`  (there is no control ${name} on ${form?.name ?? 'the form'})`);
        return c;
      };
      if (line.kind === 'click' || line.kind === 'dblclick') {
        const c = control(line.control);
        if (c && form) {
          await clickControl(t, form.name, c);
          if (line.kind === 'dblclick') await t.session.fire(form.name, `${ref(c).replace(/\(.*$/, '')}_DblClick`, []).catch(() => {});
        }
      } else if (line.kind === 'type') {
        const c = control(line.control);
        if (c && form) await t.session.immediate(`${form.name}.${ref(c)}.Text = ${vbString(line.value)}`).catch(() => '');
      } else if (line.kind === 'key' || line.kind === 'mouse') {
        if (!canvas()) { log.push('  (keys and the mouse are played in a GameView only, and this form has none)'); continue; }
        if (line.kind === 'key') {
          for (let i = 0; i < line.times; i++) {
            game({ verb: 'key', code: line.code, down: true, shift: 0 });
            await settle(60);
            game({ verb: 'key', code: line.code, down: false, shift: 0 });
            await settle(30);
          }
        } else {
          const { button, x, y, to } = line;
          game({ verb: 'mouse', kind: 'down', button, shift: 0, x, y });
          await settle(30);
          if (to) {
            game({ verb: 'mouse', kind: 'move', button: 0, shift: 0, x: (x + to[0]) / 2, y: (y + to[1]) / 2 });
            await settle(30);
            game({ verb: 'mouse', kind: 'move', button: 0, shift: 0, x: to[0], y: to[1] });
            await settle(30);
          }
          game({ verb: 'mouse', kind: 'up', button, shift: 0, x: to?.[0] ?? x, y: to?.[1] ?? y, ...(to || button === 2 ? { click: false } : {}) });
        }
      } else if (line.kind === 'wait') { await settle(line.ms); continue; }
      await settle(stepMs);
    }
    if (!stopped()) await settle(stepMs);
    const out = [head, ...bad];
    out.push(...(log.length ? log : ['  (nothing was printed: the traced procedures and printed lines did not run)']));
    const f = t.found();
    if (f) {
      const map = applied.lines.get((p.forms.find(x => x.id === f.itemId) ?? p.modules.find(x => x.id === f.itemId))?.name.toLowerCase() ?? '');
      const original = map ? map[f.error.line - 1] : f.error.line;
      const item = project.forms.find(x => x.id === f.itemId) ?? project.modules.find(x => x.id === f.itemId);
      const where = f.error.procName ?? 'the declarations';
      const what = f.error.compile ? `compile error (${f.error.description})` : `run-time error ${f.error.number} (${f.error.description})`;
      if (original === null) out.push(`It stopped with ${what} in a line your probe added to ${where}: check the expressions you asked for.`);
      else {
        const text = item?.code.split(/\r\n|\n|\r/)[(original ?? 1) - 1]?.trim() ?? '';
        out.push(`It stopped with ${what} in ${where}, line ${original}: ${text}`);
        if (f.lineValues?.length) out.push(`  Values on that line: ${f.lineValues.join('; ')}`);
      }
    }
    // the last form closed, or the program stopped without an error VibeBasic could name (a wrong event procedure, End)
    if (!f && t.ended()) out.push(`The program ended by itself ${lastAction ? `after "${lastAction}"` : "before the probe's input"}, without a run-time error: no form was left open, End ran, or an event procedure does not match its event.`);
    const blocked = t.blocked();
    if (blocked) out.push(`${blocked} is not used in a probe, so the run stopped there.`);
    if (timedOut) out.push(`The probe was stopped after ${PROBE_DEADLINE_MS / 1000} seconds.`);
    if (o.signal?.aborted) out.push('The user stopped the probe.');
    const cut = out.length > MAX_REPORT_LINES ? [...out.slice(0, MAX_REPORT_LINES - 1), `... ${out.length - MAX_REPORT_LINES + 1} more lines`] : out;
    const text = cut.join('\n');
    return text.length > MAX_REPORT_CHARS ? `${text.slice(0, MAX_REPORT_CHARS - 4)}\n...` : text;
  } finally { t.dispose(); }
}

/** The message after a probe: its report, and what to do next (`left`: probes still allowed). */
export function probeFollowUp(report: string, left: number): string {
  return `${report}\n\n${left > 0
    ? `Answer with the fix (the cause in at most three lines, then the code), or with another PROBE block if you still need to see something (${left} left).`
    : 'No more probes: answer with the fix now (the cause in at most three lines, then the code).'}`;
}
