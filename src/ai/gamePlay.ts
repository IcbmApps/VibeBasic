// Ask AI's game check: before an answer for a GameView or Game3DView form is shown, VibeBasic runs a copy of the game with the answer
// in it, lets it run a moment, and holds the keys the request is about. In 3D a key counts when an object (or the camera) moves or
// turns, whatever the direction: left and right usually turn the player there. What a small local model gets wrong most often in a game is
// seen at once this way, and goes back to it within the Effort's repair rounds (askDialog.ts, verify):
// - a run-time error at the start or in the first ticks (error 91 from a sprite never Set, error 9 from an array of its own);
// - no sprites at all, when the request is about keys or Form_Load adds sprites (the screen stays empty);
// - a held arrow key (or A / D for WASD) that moves no sprite that way.
// A run-time error the game already had before the answer is left out, unless the request is about an error.
import type { Backend } from '../backend/backend';
import { listProcedures } from '../model/procedures';
import type { Project } from '../model/types';
import { VBRef } from '../lang/values';
import { keyCode } from './inputSteps';
import { shoot, type GameShot } from './gameShot';
import { openTry, settle, type TryRun } from './tryRun';

/** How long the game runs before it is looked at, and how long each key is held (ms). */
export const PLAY_WARMUP_MS = 800;
export const PLAY_HOLD_MS = 600;
/** A sprite has moved when it went this far (px) the right way. */
const MOVED_PX = 5;
/** The most sprites a report lists. */
const MAX_LISTED = 8;

export type Dir = 'right' | 'left' | 'up' | 'down';
/** A request about steering with keys (English and Norwegian). */
const KEY_WORDS = /\b(?:arrow\w*|keys?|keyboard|wasd|piltast\w*|tast\w*|tastatur\w*)\b/iu;
const DIR_WORDS: Record<Dir, RegExp> = {
  right: /\b(?:right|høyre)\b/iu, left: /\b(?:left|venstre)\b/iu, up: /\b(?:up|opp)\b/iu, down: /\b(?:down|ned)\b/iu,
};
const ARROWS: Record<Dir, string> = { right: 'Right', left: 'Left', up: 'Up', down: 'Down' };
const WASD: Record<Dir, string> = { right: 'D', left: 'A', up: 'W', down: 'S' };

/** The keys the check holds for `request`: the directions it names (left and right when it names none), as arrow keys, or as
 *  W A S D when it says WASD and not arrows. Up and down only when it names no left or right (up is often a jump). */
export function playKeys(request: string): { dir: Dir; key: string; code: number }[] {
  if (!KEY_WORDS.test(request)) return [];
  const named = (Object.keys(DIR_WORDS) as Dir[]).filter(d => DIR_WORDS[d].test(request));
  const sideways = named.filter(d => d === 'right' || d === 'left');
  const dirs: Dir[] = sideways.length ? sideways : named.length ? named : ['right', 'left'];
  const wasd = /\bwasd\b/i.test(request) && !/\b(?:arrow\w*|piltast\w*)\b/iu.test(request);
  return dirs.map(dir => { const key = (wasd ? WASD : ARROWS)[dir]; return { dir, key, code: keyCode(key)! }; });
}

/** An object as the check sees it: 2D its X, Y; 3D its X, Z (y) and Yaw. */
interface Seen { name: string; x: number; y: number; yaw?: number }
/** In 3D: how far (units) or how much (degrees) an object must go or turn to count. */
const MOVED_3D = 0.2, TURNED_3D = 5;
/** One problem the check found: `key` names it, so that the same problem in the game before the answer can be left out. */
export interface PlayProblem { key: string; text: string }
export interface PlayResult { game: string; lines: string[]; problems: PlayProblem[];
  /** Pictures of the game (with `pictures`): after the warm-up, and after the last key held. */ shots?: GameShot[] }

const num = (s: string): number => { const n = parseFloat(s.trim()); return Number.isFinite(n) ? n : 0; };
const round = (n: number) => Math.round(n * 10) / 10;
const MARK = '\u0001';

/**
 * Runs a copy of `project` (the form `formName` as its start form), looks at its GameView or Game3DView, and holds the keys of
 * `request`. Null when there is no game control or the check was cancelled.
 */
export async function playGame(project: Project, base: Backend, doc: Document, request: string,
  o: { formName: string; signal?: AbortSignal; warmupMs?: number; holdMs?: number;
    /** Take pictures of the game for a model that sees them (gameShot.ts). */ pictures?: boolean }): Promise<PlayResult | null> {
  const p: Project = structuredClone(project);
  const form = p.forms.find(f => f.name.toLowerCase() === o.formName.toLowerCase());
  const gameDef = form?.controls.find(c => c.type === 'GameView' || c.type === 'Game3DView');
  if (!form || !gameDef) return null;
  const is3d = gameDef.type === 'Game3DView';
  const noun = is3d ? 'object' : 'sprite';
  p.startupForm = form.name;
  let collecting: string[] | null = null;
  const t: TryRun = openTry(p, base, doc, { noPaint: !o.pictures, onPrint: text => { if (text.startsWith(MARK)) collecting?.push(text.slice(1)); } });
  const g = `${form.name}.${gameDef.name}`;
  const holdMs = o.holdMs ?? PLAY_HOLD_MS;
  const lines: string[] = [];
  const problems: PlayProblem[] = [];
  const shots: GameShot[] = [];
  const take = (label: string) => { const x = o.pictures ? shoot(t.box, gameDef.id, label) : null; if (x) shots.push(x); };
  const result = (): PlayResult => ({ game: g, lines, problems, ...(shots.length ? { shots } : {}) });
  const error = (): PlayProblem | null => {
    const f = t.found();
    if (!f) return null;
    const what = f.error.compile ? `a compile error (${f.error.description})` : `run-time error ${f.error.number} (${f.error.description})`;
    return { key: `error|${f.error.number}|${(f.error.procName ?? '').toLowerCase()}`, text: `It stopped with ${what} in ${f.error.procName ?? 'the declarations'}, line ${f.error.line}.` };
  };
  const sprites = async (): Promise<Seen[]> => {
    collecting = [];
    await t.session.immediate(is3d
      ? `For Each vbPlayS In ${g}.Objects(): Debug.Print Chr(1); vbPlayS.Name; Chr(9); vbPlayS.X; Chr(9); vbPlayS.Z; Chr(9); vbPlayS.Yaw: Next`
      : `For Each vbPlayS In ${g}.Sprites(): Debug.Print Chr(1); vbPlayS.Name; Chr(9); vbPlayS.X; Chr(9); vbPlayS.Y: Next`).catch(() => '');
    const out: Seen[] = collecting.map(line => {
      const [name, x, y, yaw] = line.replace(/\r?\n$/, '').split('\t').map(s => s.trim());
      return { name, x: num(x), y: num(y), ...(is3d ? { yaw: num(yaw) } : {}) };
    });
    collecting = null;
    return out;
  };
  /** 3D: the camera too, as an object of its own (a game may steer the camera rather than an object). */
  const camera = async (): Promise<Seen[]> => {
    if (!is3d) return [];
    const v = async (e: string) => num(await t.session.immediate(`? ${g}.${e}`).catch(() => '0'));
    return [{ name: '(camera)', x: await v('CameraX'), y: await v('CameraZ'), yaw: await v('CameraYaw') }];
  };
  const listed = (all: Seen[]) => all.slice(0, MAX_LISTED).map(s => `${s.name || '(no name)'} at ${round(s.x)}, ${round(s.y)}${is3d ? ` (X, Z), Yaw ${round(s.yaw ?? 0)}` : ''}`).join('; ')
    + (all.length > MAX_LISTED ? `; ... (${all.length - MAX_LISTED} more)` : '');
  /** Whether `b` reacted to a key held in direction `d` from `a`: 2D moved that way; 3D moved or turned at all. */
  const reacted = (a: Seen, b: Seen, d: Dir): boolean => (is3d
    ? Math.hypot(b.x - a.x, b.y - a.y) > MOVED_3D || Math.abs(((b.yaw ?? 0) - (a.yaw ?? 0) + 540) % 360 - 180) > TURNED_3D
    : step(a, b, d) > MOVED_PX);
  try {
    try { await t.session.start(); } catch { /* an error comes through onBreak */ }
    await settle(o.warmupMs ?? PLAY_WARMUP_MS);
    if (o.signal?.aborted) return null;
    const secs = `${(o.warmupMs ?? PLAY_WARMUP_MS) / 1000} s`;
    take(`The game ${secs} after it started, before any key`);
    const stopped = error();
    if (stopped) { lines.push(`After ${secs}: ${stopped.text}`); problems.push(stopped); return result(); }
    const keys = playKeys(request);
    let now = await sprites();
    lines.push(now.length ? `After ${secs}: ${now.length} ${now.length === 1 ? noun : `${noun}s`}: ${listed(now)}.` : `After ${secs}: no ${noun}s.`);
    if (!now.length) {
      const load = listProcedures(form.code).find(x => /^Form_Load$/i.test(x.name));
      const loadCode = load ? form.code.split(/\r\n|\n|\r/).slice(load.line - 1, load.endLine).join('\n') : '';
      if (keys.length || /\.\s*Add(?:Sprite|Object)\b/i.test(loadCode)) {
        problems.push({ key: 'empty', text: `The game has no ${noun}s after ${secs}, so the screen is empty. Create them in Form_Load, such as `
          + (is3d ? `Set player = ${gameDef.name}.AddObject("player", "cube:1:red", 0, 0.5, 0).` : `Set player = ${gameDef.name}.AddSprite("player", "sprite:hero", 400, 500).`) });
      }
      return result();
    }
    now = [...now, ...await camera()];
    const canvas = t.box.querySelector<HTMLElement>(`[data-control-id="${gameDef.id}"] canvas`);
    const send = (detail: Record<string, unknown>) => canvas?.dispatchEvent(new CustomEvent('vbuseraction', { bubbles: true, detail }));
    // a program that steers in Form_KeyDown / Form_KeyUp gets the key there too
    const formKeys = /\bSub\s+Form_Key(?:Down|Up)\s*\(/i.test(form.code);
    for (const k of keys) {
      if (o.signal?.aborted || t.ended()) return null;
      send({ verb: 'key', code: k.code, down: 1, shift: 0 });
      if (formKeys) await t.session.fire(form.name, 'Form_KeyDown', [new VBRef(k.code), new VBRef(0)]).catch(() => {});
      await settle(holdMs);
      send({ verb: 'key', code: k.code, down: 0, shift: 0 });
      if (formKeys) await t.session.fire(form.name, 'Form_KeyUp', [new VBRef(k.code), new VBRef(0)]).catch(() => {});
      await settle(60);
      const held = `Held ${k.key} for ${holdMs / 1000} s`;
      if (k === keys[keys.length - 1]) take(`The game right after ${held.toLowerCase()}`);
      const failed = error();
      if (failed) { lines.push(`${held}: ${failed.text}`); problems.push(failed); break; }
      const after = [...await sprites(), ...await camera()];
      const moved = after.filter(s => now.some(b => b.name === s.name && reacted(b, s, k.dir)));
      if (moved.length) lines.push(`${held}: ${listed(moved)} ${is3d ? 'moved or turned' : `moved ${k.dir}`}.`);
      else if (/false/i.test(await t.session.immediate(`? ${g}.Running`).catch(() => ''))) {
        // a game over a second or two after the start is a bug (live 2026-12-07: platforms made Fixed, so not Solid, and the hero
        // fell through the floor three times: Game Over before the player could do anything)
        lines.push(`${held}: the game had stopped (Running = False).`);
        problems.push({ key: 'stopped', text: `The game stopped by itself (${gameDef.name}.Running = False) within ${((o.warmupMs ?? PLAY_WARMUP_MS) + holdMs * (keys.indexOf(k) + 1)) / 1000} s of the start, while only ${k.key} was held:`
          + ' something ends it at once. Look for a player that falls through the floor (a Fixed sprite is not Solid: platforms must not be Fixed), a life lost every tick, or a game over test that is true at the start.' });
        break;
      }
      else if (is3d) {
        lines.push(`${held}: no object moved or turned, and neither did the camera.`);
        const code = `vbKey${k.key}`;
        const sideways = k.dir === 'right' || k.dir === 'left';
        const sign = k.dir === 'right' || k.dir === 'up' ? '' : '-';
        const how = sideways ? `player.Turn ${sign}120 * DeltaTime` : `player.Move ${sign}6 * DeltaTime`;
        problems.push({ key: `key|${k.dir}`, text: `Holding ${k.key} for ${holdMs / 1000} s moved and turned nothing. Read the keys in ${gameDef.name}_Tick, such as If ${gameDef.name}.KeyDown(${code}) Then ${how}.` });
      }
      else {
        lines.push(`${held}: no sprite moved ${k.dir}${after.length ? ` (${listed(after.slice(0, 3))})` : ''}.`);
        const code = `vbKey${k.key}`;
        const axis = k.dir === 'right' || k.dir === 'left' ? 'VX' : 'VY';
        const sign = k.dir === 'right' || k.dir === 'down' ? '' : '-';
        problems.push({ key: `key|${k.dir}`, text: `Holding ${k.key} for ${holdMs / 1000} s moved no sprite ${k.dir}. Read the keys in ${gameDef.name}_Tick, such as If ${gameDef.name}.KeyDown(${code}) Then player.${axis} = ${sign}250 (and ${axis} = 0 when no key is held).` });
      }
      now = after;
    }
    return result();
  } finally { t.dispose(); }
}

/** How far `b` went from `a` in direction `d` (px). */
const step = (a: Seen, b: Seen, d: Dir): number => (d === 'right' ? b.x - a.x : d === 'left' ? a.x - b.x : d === 'down' ? b.y - a.y : a.y - b.y);

/** A request about an error (English and Norwegian). */
const ERROR_WORDS = /\b(?:error\w*|crash\w*|feil\w*|krasj\w*)\b/iu;

/** The problems of `after` that are the answer's: all but a run-time error that `before` (the game without the answer) stopped with
 *  too, when `request` is not about an error. The keys and an empty game are what the request asked for, so they always count. */
export const newProblems = (after: PlayResult, before: PlayResult | null, request: string): PlayProblem[] =>
  after.problems.filter(x => !x.key.startsWith('error|') || ERROR_WORDS.test(request) || !before?.problems.some(y => y.key === x.key));

/** What the model hears when the game, run with its answer, has `problems`. */
export function playComplaint(r: PlayResult, problems: PlayProblem[]): string {
  return [`When VibeBasic ran a copy of the game with your change (${r.game}):`, ...r.lines.map(l => `- ${l}`),
    'Problems:', ...problems.map(x => `- ${x.text}`), 'Fix them in your answer.'].join('\n');
}

/** What the preview says when the game ran without problems. */
export const playNote = (r: PlayResult): string => `VibeBasic ran the game with this change: ${r.lines.join(' ')}`;
