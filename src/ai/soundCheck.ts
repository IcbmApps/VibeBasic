// Checks of the sounds in an AI answer: the Sounds lines of each SoundFX on the form, and the sound names and recipes the code passes
// to its Play, PlayLoop, PlayNotes, IsPlaying, Stop, SaveWav and Define as string literals. A wrong one would be run-time error 5, so it goes
// back to the model as a problem (with the closest valid name) instead. Sound names made at run time (variables) are not checked.
import { closest, closestPreset, presetOf, PRESET_NAMES } from '../audio/recipe';
import { checkSound, playNotesText } from '../audio/sound';
import { soundsOf } from '../run/objects/soundControl';
import { namedSound, soundRef, unknownSoundText } from '../audio/library';
import type { FormDef } from '../model/types';

/** Code without comments and with each string kept (VB has no escapes but ""). */
export const codeLines = (code: string): string[] =>
  code.split(/\r\n|\n|\r/).map(line => {
    let inStr = false;
    for (let i = 0; i < line.length; i++) {
      if (line[i] === '"') inStr = !inStr;
      else if (line[i] === '\'' && !inStr) return line.slice(0, i);
    }
    return line;
  });

const PLAY = /\b([A-Za-z]\w*)\s*\.\s*(Play|PlayLoop|IsPlaying|Stop|SaveWav)\b\s*\(?\s*"([^"]*)"/gi;
const NOTES = /\b([A-Za-z]\w*)\s*\.\s*PlayNotes\b\s*\(?\s*"([^"]*)"/gi;
const DEFINE = /\b([A-Za-z]\w*)\s*\.\s*Define\b\s*\(?\s*"([^"]*)"\s*,\s*"([^"]*)"/gi;

/** The problems of the sounds of `form` (null: a module) and of `code`; `allCode` (default `code`) is where Define is looked for.
 *  `sounds`: the project's sounds and music, which "@name" plays. */
export function soundProblems(form: FormDef | null, code: string, allCode = code, sounds?: Readonly<Record<string, string>>): string[] {
  /** The problem of a sound text: an unknown "@name", or what checkSound finds. */
  const problem = (text: string): string | null => {
    const n = soundRef(text);
    if (n !== null) return namedSound(sounds, n) === undefined ? unknownSoundText(sounds, n) : null;
    const r = checkSound(text);
    return r.ok ? null : r.errors[0];
  };
  const sfx = (form?.controls ?? []).filter(c => c.type === 'SoundFX');
  if (!sfx.length) return [];
  const out: string[] = [];
  const named = new Map<string, Set<string>>();   // control (lower case) -> its sound names (lower case)
  for (const c of sfx) {
    const names = new Set<string>();
    for (const line of Array.isArray(c.props.Sounds) ? c.props.Sounds as string[] : []) {
      if (typeof line !== 'string' || !line.trim()) continue;
      if (!line.includes('|')) { out.push(`${c.name}.Sounds line "${line}" needs a name and a recipe separated by |, such as "coin|coin".`); continue; }
      const why = problem(line.slice(line.indexOf('|') + 1));
      if (why) out.push(`${c.name}.Sounds line "${line}": ${why}`);
    }
    for (const n of soundsOf(c.props.Sounds).keys()) names.add(n);
    named.set(c.name.toLowerCase(), names);
  }
  for (const line of codeLines(allCode)) {
    for (const m of line.matchAll(DEFINE)) named.get(m[1].toLowerCase())?.add(m[2].trim().toLowerCase());
  }
  const seen = new Set<string>();
  const report = (m: string) => { if (!seen.has(m)) { seen.add(m); out.push(m); } };
  for (const line of codeLines(code)) {
    for (const m of line.matchAll(DEFINE)) {
      if (!named.has(m[1].toLowerCase())) continue;
      const why = problem(m[3]);
      if (why) report(`${m[1]}.Define "${m[2]}", "${m[3]}": ${why}`);
    }
    for (const m of line.matchAll(NOTES)) {
      if (!named.has(m[1].toLowerCase())) continue;
      const why = problem(soundRef(m[2]) !== null ? m[2] : playNotesText(m[2]));
      if (why) report(`${m[1]}.PlayNotes "${m[2]}": ${why}`);
    }
    for (const m of line.matchAll(PLAY)) {
      const names = named.get(m[1].toLowerCase());
      // "crash:pitch=" & p: the value comes at run time, so the last setting is checked without it (live 2026-12-07: two
      // rounds were asked to fix a pitch that was there)
      const joined = /^\s*&/.test(line.slice((m.index ?? 0) + m[0].length));
      const s = joined ? m[3].trim().replace(/[,:]?[A-Za-z]+=$/, '') : m[3].trim();
      if (joined && /^@\w*$/.test(s)) continue;   // "@" & name: a project sound named at run time
      if (!names || !s || names.has(s.toLowerCase())) continue;
      // PlayNotes plays under the name "music" (soundControl.ts): Stop "music" and IsPlaying("music") are right (live
      // 2026-12-07: a round of Improve went to adding a "music" sound to the bank so the check would let Stop "music" pass)
      if (/^(?:Stop|IsPlaying)$/i.test(m[2]) && s.toLowerCase() === 'music') continue;
      const call = `${m[1]}.${m[2]} "${m[3]}"`;
      if (soundRef(s) !== null) {
        const why = problem(s);
        if (why) report(`${call}: ${why}`);
        continue;
      }
      if (s.includes(':') || presetOf(s)) {
        const r = checkSound(s);
        if (!r.ok) report(`${call}: ${r.errors[0]}`);
        continue;
      }
      const near = closest(s.toLowerCase(), [...names]) ?? closestPreset(s);
      report(`${call}: there is no sound "${s}" in ${m[1]}.Sounds and it is not a preset${near ? `. Did you mean "${near}"?` : `; add "${s}|<recipe>" to ${m[1]}.Sounds or use a preset (${PRESET_NAMES.join(', ')}).`}`);
    }
  }
  return out;
}
