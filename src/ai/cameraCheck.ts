// The camera added to a mouse position: the GameView raises MouseDown / MouseUp / MouseMove with X, Y in the world (CameraX, CameraY and
// Zoom already applied), and MouseX / MouseY are world positions too. A model that reads them as screen pixels adds the camera
// (`wx = gCamX + X / Zoom`), so every click lands one camera offset away and "nothing is there" (seen in a live RTS where Ask AI
// patched its own picking code round after round). Reported back to the model like the other GameView checks.
//
// Strict on purpose, so correct code is never reported:
// - the camera is Game1.CameraX / CameraY and the variables copied to or from them as a whole (`Game1.CameraX = gCamX`); a game that
//   scrolls with its own variables and leaves the control's camera alone may add them, and is not reported;
// - a mouse position is the X, Y of a mouse event, Game1.MouseX / MouseY, and what they are passed or copied to as a whole
//   (`PickWorldX(X)` makes PickWorldX's parameter one; `wx = X` makes wx one);
// - only `camera + mouse` in one expression counts, never a subtraction: `(x - Game1.CameraX) * Game1.Zoom` turns a world position
//   into a screen one for drawing, which is right.
import type { ControlDef } from '../model/types';
import { codeLines } from './soundCheck';

interface Proc { name: string; params: string[]; lines: string[] }

const PROC_START = /^\s*(?:(?:Public|Private|Friend|Static)\s+)*(?:Sub|Function|Property\s+(?:Get|Let|Set))\s+([A-Za-z_]\w*)\s*\((.*)\)/i;
const PROC_END = /^\s*End\s+(?:Sub|Function|Property)\b/i;
const MODULE_DECL = /^\s*(?:Dim|Private|Public|Global)\s+(?!Sub\b|Function\b|Property\b|Declare\b|Enum\b|Type\b|Const\b|Event\b)(.*)$/i;
const NAME = /[A-Za-z_]\w*(?:\s*\.\s*[A-Za-z_]\w*)*/g;
const WHOLE_NAME = /^\s*([A-Za-z_]\w*(?:\s*\.\s*[A-Za-z_]\w*)*)\s*$/;

/** A name as it is compared: lower case, no spaces, without a leading `Me.`. */
const key = (name: string): string => name.replace(/\s+/g, '').toLowerCase().replace(/^me\./, '');

/** The line with the text of its string literals blanked (the quotes stay), so names in strings are not seen. */
const blankStrings = (line: string): string => line.replace(/"(?:[^"]|"")*"/g, m => `"${' '.repeat(m.length - 2)}"`);

/** The comma-separated parts of `s` at depth 0. */
function topLevelSplit(s: string, sep = ','): string[] {
  const out: string[] = [];
  let depth = 0, cur = '';
  for (const ch of s) {
    if (ch === '(') depth++;
    else if (ch === ')') depth--;
    if (ch === sep && depth === 0) { out.push(cur); cur = ''; continue; }
    cur += ch;
  }
  out.push(cur);
  return out;
}

const paramName = (p: string): string | null =>
  /^\s*(?:Optional\s+)?(?:ByVal\s+|ByRef\s+)?(?:ParamArray\s+)?([A-Za-z_]\w*)/i.exec(p)?.[1] ?? null;

/** The procedures of `code` (their statements without comments and strings) and the module-level lines. */
function parse(code: string): { procs: Map<string, Proc>; moduleLines: string[] } {
  const procs = new Map<string, Proc>();
  const moduleLines: string[] = [];
  let cur: Proc | null = null;
  for (const raw of codeLines(code)) {
    const line = blankStrings(raw);
    const start = PROC_START.exec(line);
    if (start) {
      cur = { name: start[1], params: topLevelSplit(start[2]).map(paramName).filter((n): n is string => !!n), lines: [] };
      procs.set(key(start[1]), cur);
      continue;
    }
    if (PROC_END.test(line)) { cur = null; continue; }
    if (cur) cur.lines.push(line); else moduleLines.push(line);
  }
  return { procs, moduleLines };
}

/** The statements of a line: split at colons, and a single-line If's condition apart from what it does. */
const statements = (line: string): string[] => topLevelSplit(line, ':').flatMap(s => s.split(/\bThen\b|\bElse\b/i));

/** `a = b` (also Let / Set) as [a, b], each a whole name; null for anything else. */
function copy(stmt: string): [string, string] | null {
  const m = /^\s*(?:Let\s+|Set\s+)?([A-Za-z_][\w.]*)\s*=\s*([A-Za-z_][\w.\s]*?)\s*$/i.exec(stmt);
  return m && !/^(?:If|ElseIf|While|Until|Case|For|Do|Loop)$/i.test(m[1]) ? [key(m[1]), key(m[2])] : null;
}

/** The calls of known procedures in a statement: `F(a, b)`, `Call F(a, b)` and `F a, b` as [procedure key, argument texts]. */
function calls(stmt: string, procs: Map<string, Proc>): [string, string[]][] {
  const out: [string, string[]][] = [];
  const bare = /^\s*(?:Call\s+)?([A-Za-z_]\w*)\b\s+(?![=(])(.+)$/i.exec(stmt);
  if (bare && procs.has(key(bare[1]))) out.push([key(bare[1]), topLevelSplit(bare[2])]);
  for (const m of stmt.matchAll(/\b([A-Za-z_]\w*)\s*\(/g)) {
    if (!procs.has(key(m[1]))) continue;
    let depth = 1, i = m.index! + m[0].length;
    const from = i;
    for (; i < stmt.length && depth; i++) { if (stmt[i] === '(') depth++; else if (stmt[i] === ')') depth--; }
    out.push([key(m[1]), topLevelSplit(stmt.slice(from, i - 1))]);
  }
  return out;
}

/** The terms joined by + or - in each expression of a statement, each with its sign and the names in it. A group in parentheses
 *  is one term of the expression around it, with its names; it is also looked at as an expression of its own. A call's or an
 *  array's parentheses (a name before them) hide their names from the term outside. */
function expressions(stmt: string): { sign: number; names: string[] }[][] {
  const out: { sign: number; names: string[] }[][] = [];
  const analyse = (text: string): void => {
    for (const expr of text.split(/,|<>|<=|>=|=|<|>|&|\b(?:And|Or|Xor|Not|Mod|To|Step|Is|Like)\b/i)) {
      const terms: { sign: number; names: string[] }[] = [];
      let sign = 1, cur = '';
      const flush = () => { if (cur.trim()) terms.push({ sign, names: [...cur.matchAll(NAME)].map(m => key(m[0])) }); cur = ''; };
      for (let i = 0; i < expr.length; i++) {
        const ch = expr[i];
        // a sign after an operator or at the start is unary: it belongs to the next term
        if ((ch === '+' || ch === '-') && !/[*/\\^]\s*$/.test(cur) && !/\d[eE]$/.test(cur.trimEnd())) {
          if (cur.trim()) { flush(); sign = ch === '-' ? -1 : 1; } else sign *= ch === '-' ? -1 : 1;
          continue;
        }
        cur += ch;
      }
      flush();
      if (terms.length > 1) out.push(terms);
    }
  };
  const stack: string[] = [''];
  for (let i = 0; i < stmt.length; i++) {
    const ch = stmt[i];
    if (ch === '(') { stack.push(''); continue; }
    if (ch === ')' && stack.length > 1) {
      const inner = stack.pop()!;
      analyse(inner);
      const before = stack[stack.length - 1];
      stack[stack.length - 1] += /[A-Za-z_\w]\s*$/.test(before) ? '#' : ` ${inner.replace(/[+\-,=<>&]/g, ' ')} `;
      continue;
    }
    stack[stack.length - 1] += ch;
  }
  for (const s of stack) analyse(s);
  return out;
}

/** The camera-plus-mouse problems of `code` for the GameViews `games`; `allCode` (default `code`) is where procedures, copies and calls are followed. */
export function cameraMouseProblems(games: readonly ControlDef[], code: string, allCode = code): string[] {
  if (!games.length) return [];
  const { procs, moduleLines } = parse(allCode);
  const spelled = new Map<string, string>();
  for (const line of codeLines(allCode)) for (const m of blankStrings(line).matchAll(NAME)) if (!spelled.has(key(m[0]))) spelled.set(key(m[0]), m[0].replace(/\s+/g, ''));
  const said = (k: string): string => spelled.get(k) ?? k;

  const moduleVars = new Set<string>();
  for (const line of moduleLines) {
    const d = MODULE_DECL.exec(line);
    if (d) for (const part of topLevelSplit(d[1])) { const n = /^\s*(?:WithEvents\s+)?([A-Za-z_]\w*)/i.exec(part)?.[1]; if (n) moduleVars.add(key(n)); }
  }

  // the camera: Game1.CameraX / CameraY and whatever is copied to or from them as a whole
  const camera = new Set(games.flatMap(g => [`${key(g.name)}.camerax`, `${key(g.name)}.cameray`]));
  const allStatements = [...procs.values()].flatMap(p => p.lines).concat(moduleLines).flatMap(statements);
  for (let pass = 0, grew = true; grew && pass < 6; pass++) {
    grew = false;
    for (const s of allStatements) {
      const c = copy(s);
      if (!c) continue;
      if (camera.has(c[0]) && !camera.has(c[1])) { camera.add(c[1]); grew = true; }
      if (camera.has(c[1]) && !camera.has(c[0])) { camera.add(c[0]); grew = true; }
    }
  }

  // the mouse positions: per procedure, plus Game1.MouseX / MouseY and module variables copied from one (everywhere)
  const everywhere = new Set(games.flatMap(g => [`${key(g.name)}.mousex`, `${key(g.name)}.mousey`]));
  const mouse = new Map<string, Set<string>>([...procs.keys()].map(k => [k, new Set<string>()]));
  for (const g of games) {
    for (const ev of ['mousedown', 'mouseup', 'mousemove']) {
      const p = procs.get(`${key(g.name)}_${ev}`);
      if (p && p.params.length >= 4) for (const n of p.params.slice(-2)) mouse.get(key(p.name))!.add(key(n));
    }
  }
  const isMouse = (proc: string, name: string): boolean => everywhere.has(name) || !!mouse.get(proc)?.has(name);
  for (let pass = 0, grew = true; grew && pass < 6; pass++) {
    grew = false;
    for (const [k, p] of procs) {
      for (const s of p.lines.flatMap(statements)) {
        const c = copy(s);
        if (c && isMouse(k, c[1]) && !camera.has(c[0]) && !isMouse(k, c[0])) {
          (moduleVars.has(c[0]) ? everywhere : mouse.get(k)!).add(c[0]); grew = true;
        }
        for (const [callee, args] of calls(s, procs)) {
          const params = procs.get(callee)!.params;
          args.forEach((a, i) => {
            const whole = WHOLE_NAME.exec(a);
            const target = params[i] && key(params[i]);
            if (whole && target && isMouse(k, key(whole[1])) && !mouse.get(callee)!.has(target)) { mouse.get(callee)!.add(target); grew = true; }
          });
        }
      }
    }
  }

  const mine = new Set(codeLines(code).map(l => blankStrings(l).trim()).filter(Boolean));
  const out: string[] = [];
  const seen = new Set<string>();
  for (const [k, p] of procs) {
    for (const line of p.lines) {
      if (!mine.has(line.trim())) continue;
      for (const s of statements(line)) {
        for (const terms of expressions(s)) {
          const cam = terms.find(t => t.sign > 0 && t.names.some(n => camera.has(n)) && !t.names.some(n => isMouse(k, n)));
          const pos = terms.find(t => t !== cam && t.sign > 0 && t.names.some(n => isMouse(k, n)) && !t.names.some(n => camera.has(n)));
          if (!cam || !pos) continue;
          const camName = said(cam.names.find(n => camera.has(n))!), posName = said(pos.names.find(n => isMouse(k, n))!);
          const game = games[0].name;
          const message = `${p.name}: "${line.trim()}" adds the camera (${camName}) to a mouse position (${posName}).`
            + ` The X, Y of ${game}'s mouse events and ${game}.MouseX / MouseY are already world positions, with CameraX, CameraY and Zoom applied:`
            + ' compare them with sprite X, Y as they are, without adding the camera or dividing by Zoom.';
          if (!seen.has(message)) { seen.add(message); out.push(message); }
        }
      }
    }
  }
  return out;
}
