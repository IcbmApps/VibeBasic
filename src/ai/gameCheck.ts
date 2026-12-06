// Checks of the GameView code in an AI answer, for the mistakes small local models made in the live game tasks. Each would be a run-time
// error or a game that silently shows nothing, so it goes back to the model as a problem instead:
// - ScreenWidth / ScreenHeight in twips (the form description's Width=9600 copied into the game's pixels);
// - a look literal that would quietly show as text ("triangle:20:red", "circle:big:red");
// - a Sprite property that does not exist and is never assigned (s.Position), with the closest real one;
// - a Sprite variable that is used but never Set (no AddSprite in Form_Load: error 91 in the first Tick);
// - the camera added to a mouse position, which is already in the world (cameraCheck.ts).
// Looks and names made at run time (variables, concatenations) are not checked.
import { closest } from '../audio/recipe';
import { cameraMouseProblems } from './cameraCheck';
import { gameScreen, lookProblem } from '../model/game';
import { lookName, namedLook, unknownSpriteText } from '../sprite/library';
import { twipsToPx } from '../model/twips';
import type { ControlDef, FormDef } from '../model/types';
import { codeLines } from './soundCheck';

/** A ScreenWidth or ScreenHeight above this is twips by mistake (the largest common game screens are 1920 x 1080). */
export const MAX_SCREEN_PX = 4000;

/** The Sprite members as the notes spell them (the run time knows them in lower case: SPRITE_PROPS, SPRITE_METHODS; a test keeps them equal). */
export const SPRITE_MEMBERS = [
  'Name', 'Tag', 'Value', 'X', 'Y', 'VX', 'VY', 'AX', 'AY', 'Speed', 'Direction', 'Angle', 'Spin', 'Scale', 'Alpha', 'Visible', 'FlipX', 'FlipY', 'Fixed', 'Layer',
  'Width', 'Height', 'Left', 'Top', 'Right', 'Bottom', 'Color', 'Text', 'Size', 'Frame', 'FrameCount', 'Removed', 'Moving',
  'Remove', 'MoveTo', 'Stop', 'PointTo', 'Animate', 'DistanceTo', 'AngleTo', 'Overlaps', 'Touching', 'SetFrames', 'BringToFront', 'SendToBack',
];
const KNOWN = new Map(SPRITE_MEMBERS.map(m => [m.toLowerCase(), m]));

/** The arguments of a call written after its name: `("a", "b, c", f(1, 2))` or ` "a", x` -> ['"a"', '"b, c"', 'f(1, 2)']. */
function callArgs(rest: string): string[] {
  let s = rest.trim();
  const paren = s.startsWith('(');
  if (paren) s = s.slice(1);
  const out: string[] = [];
  let depth = 0, inStr = false, cur = '';
  for (const ch of s) {
    if (inStr) { cur += ch; if (ch === '"') inStr = false; continue; }
    if (ch === '"') { inStr = true; cur += ch; continue; }
    if (ch === '(') depth++;
    if (ch === ')') { if (depth === 0) { if (paren) break; } else depth--; }
    if (ch === ',' && depth === 0) { out.push(cur.trim()); cur = ''; continue; }
    if (ch === ':' && depth === 0 && !paren) break;   // the next statement on the line
    cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

/** A plain string literal ("abc", "a""b") as its text; null for anything else (a variable, a concatenation). */
function literal(arg: string | undefined): string | null {
  const m = /^"((?:[^"]|"")*)"$/.exec((arg ?? '').trim());
  return m ? m[1].replace(/""/g, '"') : null;
}

const screenPx = (c: ControlDef): [number, number] =>
  gameScreen(0, 0, twipsToPx(Number(c.props.Width) || 0), twipsToPx(Number(c.props.Height) || 0)).map(Math.round) as [number, number];

const twipsHint = (c: ControlDef): string => {
  const [w, h] = screenPx(c);
  return `the game is in pixels, not twips (${c.name} shows ${w} x ${h} px). Use pixels such as 800 x 600, or leave ScreenWidth and ScreenHeight at 0 for ${w} x ${h}.`;
};

/** The problems of the GameView code of `form` (null: a module) in `code`; `allCode` (default `code`) is where declarations,
 *  assignments and Set statements are looked for, so that the rest of the file counts. */
/** `named`: the project's sprites, so that a look "@name" the project has no sprite by is a problem. */
export function gameProblems(form: FormDef | null, code: string, allCode = code, named?: Readonly<Record<string, string>>): string[] {
  const games = new Map((form?.controls ?? []).filter(c => c.type === 'GameView').map(c => [c.name.toLowerCase(), c]));
  if (!games.size) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  const report = (m: string) => { if (!seen.has(m)) { seen.add(m); out.push(m); } };

  // ScreenWidth / ScreenHeight in twips: as set in the form (form mode) ...
  for (const c of games.values()) {
    for (const k of ['ScreenWidth', 'ScreenHeight']) {
      const n = Number(c.props[k]) || 0;
      if (n > MAX_SCREEN_PX) report(`${c.name}.${k} = ${n}: ${twipsHint(c)}`);
    }
  }

  const all = codeLines(allCode), mine = codeLines(code);
  // the Sprite variables: declared As Sprite (Dim, Private, Public, Static, Global; parameters are set by the caller), and For Each loop variables
  const declared = new Set<string>(), sprites = new Set<string>(), setNames = new Set<string>(), assigned = new Set<string>();
  const DECL = /^\s*(?:Dim|Private|Public|Static|Global)\b(.*)$/i;
  const AS_SPRITE = /\b([A-Za-z]\w*)\s*(?:\(\s*\))?\s+As\s+(?:New\s+)?Sprite\b/gi;
  const PARAM = /\b([A-Za-z]\w*)\s+As\s+Sprite\b/gi;
  const SUB = /^\s*(?:(?:Public|Private|Friend|Static)\s+)*(?:Sub|Function|Property\s+\w+)\s+\w+\s*\((.*)\)/i;
  for (const line of all) {
    const d = DECL.exec(line);
    if (d && !/^\s*(?:Private|Public)\s+(?:Sub|Function|Property|Declare|Enum|Type|Const|Event)\b/i.test(line)) {
      for (const m of d[1].matchAll(AS_SPRITE)) { declared.add(m[1].toLowerCase()); sprites.add(m[1].toLowerCase()); }
    }
    const sub = SUB.exec(line);
    if (sub) for (const m of sub[1].matchAll(PARAM)) sprites.add(m[1].toLowerCase());
    for (const m of line.matchAll(/\bSet\s+([A-Za-z]\w*)\s*(?:\([^)]*\))?\s*=/gi)) setNames.add(m[1].toLowerCase());
    for (const m of line.matchAll(/\bFor\s+Each\s+([A-Za-z]\w*)\s+In\s+([A-Za-z]\w*)\s*\.\s*Sprites\b/gi)) {
      setNames.add(m[1].toLowerCase());
      if (games.has(m[2].toLowerCase())) sprites.add(m[1].toLowerCase());
    }
    for (const m of line.matchAll(/\bFor\s+Each\s+([A-Za-z]\w*)\s+In\b/gi)) setNames.add(m[1].toLowerCase());
    // `s.Health = 3` (a statement, so at the start of the line or after a colon or Then / Else) makes Health a property of the program's own
    for (const m of line.matchAll(/(?:^|:|\bThen\b|\bElse\b)\s*([A-Za-z]\w*)\s*\.\s*([A-Za-z]\w*)\s*=/gi)) assigned.add(m[2].toLowerCase());
    for (const m of line.matchAll(/(?:^|:|\bThen\b|\bElse\b)\s*\.\s*([A-Za-z]\w*)\s*=/gi)) assigned.add(m[1].toLowerCase());   // in a With block
  }

  const used = new Set<string>();
  for (const line of mine) {
    // ... and as code sets them
    for (const m of line.matchAll(/\b([A-Za-z]\w*)\s*\.\s*(ScreenWidth|ScreenHeight)\s*=\s*(\d+(?:\.\d+)?)\b/gi)) {
      const c = games.get(m[1].toLowerCase());
      if (c && Number(m[3]) > MAX_SCREEN_PX) report(`${m[1]}.${m[2]} = ${m[3]}: ${twipsHint(c)}`);
    }
    // looks written as literals
    for (const m of line.matchAll(/\b([A-Za-z]\w*)\s*\.\s*AddSprite\b/gi)) {
      if (!games.has(m[1].toLowerCase())) continue;
      const look = literal(callArgs(line.slice(m.index! + m[0].length))[1]);
      const name = look === null ? null : lookName(look);
      const problem = look === null ? null : name !== null
        ? (namedLook(named, name) === undefined ? `${unknownSpriteText(name)} The project's sprites: ${Object.keys(named ?? {}).map(n => `@${n}`).join(', ') || 'none'}.` : null)
        : lookProblem(look);
      if (problem) report(`${m[1]}.AddSprite: ${problem}`);
    }
    // members of Sprite variables
    for (const m of line.matchAll(/(?<![\w.])([A-Za-z]\w*)\s*\.\s*([A-Za-z]\w*)\b/g)) {
      const v = m[1].toLowerCase(), member = m[2].toLowerCase();
      if (!sprites.has(v)) continue;
      used.add(v);
      if (KNOWN.has(member) || assigned.has(member)) continue;
      const near = closest(member, [...KNOWN.keys()]);
      report(`${m[1]}.${m[2]}: a Sprite has no property ${m[2]}${near ? `. Did you mean ${m[1]}.${KNOWN.get(near)}?` : ' (one of your own must be assigned before it is read, such as s.' + m[2] + ' = 0).'}`);
    }
  }
  for (const v of used) {
    if (!declared.has(v) || setNames.has(v)) continue;
    const name = [...allCode.matchAll(new RegExp(`\\b(${v})\\b`, 'gi'))][0]?.[1] ?? v;
    const game = [...games.values()][0].name;
    report(`${name} is used but never Set, so it is Nothing (run-time error 91). Create it first, such as Set ${name} = ${game}.AddSprite("${name}", "box:32:white", 100, 100) in Form_Load.`);
  }
  for (const m of cameraMouseProblems([...games.values()], code, allCode)) report(m);
  return out;
}
