// The sound designer's "Describe with AI": a small request that turns a description ("a heavy door slamming") into a few sound
// recipes to listen to. Short enough for a local model with a 4k context: the system prompt is the recipe language only, and the
// answer is a little JSON array. A wrong recipe gets one repair round with the parser's messages (repairSoundRequest).
// Music ("Compose music") is the same kind of request in the note language of audio/notes.ts: [{name, notes}].
import { INSTRUMENT_NAMES, INSTRUMENTS } from '../audio/instruments';
import { KEYS, PRESETS } from '../audio/recipe';
import { parseNotes, SONGS } from '../audio/notes';
import { checkSound } from '../audio/sound';
import { stripThinking } from './clean';
import type { EffortLevel, TextMessage, Thinking } from './types';

export const SOUND_VARIANTS = 3;

/** What an Effort level changes about a sound or music request: thinking, budget, how many ideas, and what is asked for. */
export interface SoundEffort { thinking?: Thinking; maxTokens: number; variants: number; sound: string; music: string;
  /** Thinking for music, when it differs: a long think about a tune gave no better notes (live: 238 s and 70k tokens on Maximum),
   *  and the parser checks the bar lengths anyway. */
  musicThinking?: Thinking }
export const SOUND_EFFORT: Record<EffortLevel, SoundEffort> = {
  quick: { maxTokens: 8192, variants: 3, sound: 'Be quick: change only a setting or two of a preset.',
    music: 'Be quick: a short tune of 4 to 8 bars: a melody on an instrument & drums.' },
  normal: { maxTokens: 16384, variants: 3, sound: '', music: 'Write 8 to 16 bars on instruments: a melody & a bass & drums.' },
  thorough: { thinking: 'medium', maxTokens: 32768, variants: 4, sound: 'Take care: shape each variant with several settings so it really fits.',
    music: 'Take care with the melody: 16 to 24 bars with a clear theme that comes back, a contrasting middle part, and a fitting tempo and instruments;'
      + ' four or five voices on instruments: melody & chord voices & bass & drums.' },
  max: { thinking: 'high', musicThinking: 'medium', maxTokens: 65536, variants: 4, sound: 'Make each variant as good as you can, with every setting that helps.',
    music: 'Make it as good as you can: 16 to 32 bars with a theme, a variation and a contrasting part, changes of octave and length for'
      + ' movement, and an ending that leads back to the start when it loops; five to eight voices on instruments (melody, a counter-melody, chord voices, bass, drums).'
      + ' Keep every bar of every voice the same length.' },
};
/** The thinking a request of this kind asks for. */
export const soundThinking = (e: SoundEffort, music: boolean): Thinking | undefined => (music && e.musicThinking) || e.thinking;
export const SOUND_EFFORT_HINTS: Record<EffortLevel, string> = {
  quick: 'Short and simple, the AI hardly thinks: the fastest.',
  normal: 'A good balance of time and care.',
  thorough: 'Thinks more and makes longer, richer results. Slower.',
  max: 'Thinks the most and makes the longest results. The slowest.',
};

const SYSTEM = [
  'You design short sound effects for a game. Each sound is a recipe: a preset, then optionally a colon and settings separated by commas.',
  `Presets: ${Object.entries(PRESETS).map(([n, p]) => `${n} (${p.about})`).join(', ')}.`,
  `Settings: ${KEYS.map(k => `${k.key} (${k.help}${k.field === 'wave' || k.field === 'steps' ? '' : `, ${k.min} to ${k.max}`})`).join(', ')}.`,
  'Examples: "coin", "laser:pitch=0.7,slide=-36", "explosion:length=1.4,lowpass=600", "tone:wave=sine,freq=660,length=0.15,arp=12".',
  'Start from the closest preset and change only what the description needs. pitch above 1 is higher and smaller, below 1 deeper and bigger.',
  'Answer with ONLY a JSON array, no prose: [{"name": "door", "recipe": "explosion:pitch=0.5,length=0.6,lowpass=900"}].',
  'name: one short lower-case word (letters and digits). Make each variant clearly different.',
].join('\n');

const nameHint = (name?: string): string => (name?.trim() ? ` Name them ${name.trim()}1, ${name.trim()}2 ...` : '');

/** The request for `count` variants of the sound `description` (the name is a hint for the names). */
export function buildSoundRequest(description: string, count = SOUND_VARIANTS, name?: string, effort: EffortLevel = 'normal'): TextMessage[] {
  const extra = SOUND_EFFORT[effort].sound;
  return [{ role: 'system', content: SYSTEM },
    { role: 'user', content: `Make ${count} variants of this sound: ${description.trim()}.${nameHint(name)}${extra ? `\n${extra}` : ''}` }];
}

const MUSIC_SYSTEM = [
  'You compose short game music in a note language like QBasic PLAY. Each voice plays one note at a time; & starts another voice'
    + ' that plays at the same time (up to 8), such as "melody & chords & bass & drums".',
  'Commands: A to G a note, then # or + for sharp or - for flat, then an optional length and dots (C, C#8, E-4., G2). R rest (R4, R8.).',
  'T tempo in quarter notes a minute (32 to 255). O octave 0 to 7 (O4 holds middle C); < and > go down and up one octave.',
  'L default length: 1 whole, 2 half, 4 quarter, 8 eighth, 16 sixteenth. V volume 0 to 100.',
  `I picks a real instrument for the voice: ${INSTRUMENT_NAMES.map(n => `I${n} (${INSTRUMENTS[n].about})`).join(', ')}.`
    + ' Use instruments: they sound full and real. Idistortion plays a power chord by itself, so give it one low note (O2) per chord.',
  'Idrums makes the voice a drum kit: K kick, S snare, H closed hi-hat, X open hi-hat, C crash, Y ride, Q clap, U high tom, J low tom, R rest,'
    + ' each with a length and dots like a note (K4, H8); + plays hits at the same time (K+H8). A rock bar in L8: "K+H H S+H H K+H K+H S+H H".',
  'W wave instead of an instrument, for chiptune: Wsquare, Wsaw, Wtriangle, Wsine, Wnoise.',
  'MS staccato, MN normal, ML legato. Spaces and | (bar lines) are ignored; use | between bars so they are easy to check.',
  `At most 60 seconds. Examples: ${['arcade', 'calm', 'rock', 'adventure'].map(n => `${n} (${SONGS[n].about}): "${SONGS[n].notes}"`).join('; ')}.`,
  'Pick a tempo, instruments and key that fit the mood: piano, epiano, flute, strings, pad and bell are soft; brass is bold and heroic;',
  'distortion, synthbass, lead and drums drive action. Keep every bar the same length (in 4/4 with L8, eight eighths a bar).',
  'Music that loops must end on a full bar that leads back to the start.',
  'Voices: every voice after & starts fresh (O4, L4, V80, Wsquare) at the first voice\'s tempo, so give each its own I, O, L and V. Every voice',
  'must have the same number of bars. A chord is several voices on the same instrument, one chord tone each. A bass: Ibass or Isynthbass,',
  'O1 or O2, on the chord roots. Drums: Idrums, V60 to V80. Keep the melody loudest (V50 to V70) and chords softer (V30 to V40).',
  'Answer with ONLY a JSON array, no prose: [{"name": "theme", "notes": "T120 L8 O4 CEGE CEGE | FAO5CO4A GBO5DO4B | O4C2.R4"}].',
  'name: one short lower-case word (letters and digits). Make each variant clearly different in melody, rhythm or tone.',
].join('\n');

/** The request for `count` pieces of music for `description`. */
export function buildMusicRequest(description: string, count = SOUND_VARIANTS, name?: string, effort: EffortLevel = 'normal'): TextMessage[] {
  const extra = SOUND_EFFORT[effort].music;
  return [{ role: 'system', content: MUSIC_SYSTEM },
    { role: 'user', content: `Compose ${count} variants of this music: ${description.trim()}.${nameHint(name)}${extra ? `\n${extra}` : ''}` }];
}

export interface SoundIdea { name: string; recipe: string; warnings: string[] }
export interface SoundReply { sounds: SoundIdea[]; problems: string[] }

/** The JSON of a reply: a ```json fence, else the outermost [ ] (or { } holding a "sounds" array). */
function jsonOf(reply: string): unknown {
  const text = stripThinking(reply);
  const fence = /```(?:json)?\s*\n([\s\S]*?)```/i.exec(text);
  if (fence) return JSON.parse(fence[1]);
  const a = text.indexOf('['), b = text.lastIndexOf(']');
  if (a >= 0 && b > a) return JSON.parse(text.slice(a, b + 1));
  const c = text.indexOf('{'), d = text.lastIndexOf('}');
  if (c >= 0 && d > c) return JSON.parse(text.slice(c, d + 1));
  throw new Error('no JSON');
}

const cleanName = (v: unknown, i: number): string => {
  const n = typeof v === 'string' ? v.toLowerCase().replace(/[^a-z0-9]/g, '') : '';
  return /^[a-z]/.test(n) ? n.slice(0, 24) : `sound${i + 1}`;
};

/** The sounds of a reply (a "recipe", or music as "notes"), each checked by the parser; problems are what the repair round is told. */
export function parseSoundReply(reply: string): SoundReply {
  let json: unknown;
  try { json = jsonOf(reply); } catch {
    return { sounds: [], problems: ['The answer was not a JSON array. Answer with only [{"name": "...", "recipe": "..."}].'] };
  }
  const list = Array.isArray(json) ? json : (json && typeof json === 'object' && Array.isArray((json as { sounds?: unknown }).sounds)) ? (json as { sounds: unknown[] }).sounds : [json];
  const sounds: SoundIdea[] = [], problems: string[] = [];
  const used = new Set<string>();
  list.forEach((item, i) => {
    const o = (item && typeof item === 'object' ? item : { recipe: item }) as { name?: unknown; recipe?: unknown; notes?: unknown };
    const notes = typeof o.notes === 'string' ? o.notes.trim().replace(/^notes\s*:\s*/i, '') : '';
    const recipe = notes ? `notes:${notes}` : typeof o.recipe === 'string' ? o.recipe.trim() : '';
    if (!recipe) { problems.push(`Item ${i + 1} has no "recipe" or "notes" string.`); return; }
    const r = checkSound(recipe);
    if (!r.ok) { problems.push(`"${recipe.length > 60 ? `${recipe.slice(0, 57)}...` : recipe}": ${r.errors[0]}`); return; }
    let name = cleanName(o.name, i);
    for (let k = 2; used.has(name); k++) name = `${cleanName(o.name, i)}${k}`;
    used.add(name);
    sounds.push({ name, recipe, warnings: r.warnings });
  });
  if (!sounds.length && !problems.length) problems.push('The answer had no sounds.');
  return { sounds, problems };
}

/** The repair round: the conversation so far, the reply, and what was wrong with it. */
export function repairSoundRequest(first: TextMessage[], reply: string, problems: string[]): TextMessage[] {
  return [...first, { role: 'assistant', content: stripThinking(reply) },
    { role: 'user', content: `Fix these and answer with the whole JSON array again:\n${problems.map(p => `- ${p}`).join('\n')}` }];
}

/**
 * The Sound Designer step of Ask AI and the AI Wizard: the sounds an answer added or changed, designed again by the sound
 * designer's own prompts (the recipe language and the note language) for the program they belong to. The names stay, so the
 * code still plays them; a sound effect stays a sound effect and music stays music (`mergeDesigned`).
 */
export function buildDesignPassRequest(program: string, sounds: readonly { name: string; recipe: string; music: boolean }[], effort: EffortLevel = 'normal'): TextMessage[] {
  const hasMusic = sounds.some(x => x.music), hasSfx = sounds.some(x => !x.music);
  const e = SOUND_EFFORT[effort];
  const system = [
    'You are the sound designer of a small VibeBasic program: you make its sound effects and music fit it well.',
    ...(hasSfx ? ['SOUND EFFECTS', SYSTEM.split('\n').slice(0, -2).join('\n')] : []),
    ...(hasMusic ? ['MUSIC', MUSIC_SYSTEM.split('\n').slice(0, -2).join('\n')] : []),
    'Answer with ONLY a JSON array, one item per sound, keeping every name exactly: [{"name": "jump", "recipe": "..."}'
      + `${hasMusic ? ', {"name": "theme", "notes": "..."}' : ''}]. A sound effect gets a "recipe"${hasMusic ? ', music gets "notes"' : ''}.`,
  ].join('\n');
  const list = sounds.map(x => `- ${x.name} (${x.music ? 'music' : 'sound effect'}), now: ${x.recipe}`).join('\n');
  const user = `The program:\n${program.trim().slice(0, 1500)}\n\nDesign these sounds so each fits what it is for in this program`
    + ` (its name says what it is). Make them clearly different from each other.\n${list}`
    + `${e.sound && hasSfx ? `\n${e.sound}` : ''}${e.music && hasMusic ? `\n${e.music}` : ''}`;
  return [{ role: 'system', content: system }, { role: 'user', content: user }];
}

/** Sounds lines with the designed sounds put in by name; a designed sound of the other kind (music for an effect) is left out. */
export function mergeDesigned(lines: readonly string[], designed: readonly SoundIdea[]): { lines: string[]; changed: string[] } {
  const byName = new Map(designed.map(d => [d.name.toLowerCase(), d.recipe]));
  const changed: string[] = [];
  const out = lines.map(line => {
    const i = line.indexOf('|');
    if (i < 0) return line;
    const name = line.slice(0, i).trim(), old = line.slice(i + 1).trim();
    const got = byName.get(name.toLowerCase().replace(/[^a-z0-9]/g, ''));
    if (!got || got === old || isMusicText(got) !== isMusicText(old)) return line;
    changed.push(name);
    return `${name}|${got}`;
  });
  return { lines: out, changed };
}
const isMusicText = (t: string): boolean => /^\s*(notes|song)\s*:/i.test(t);

/** The session log's lines for a designer result: each sound with its recipe or notes, and for music its voices, length and
 *  warnings; then what was left out and why. */
export function soundLogLines(sounds: readonly SoundIdea[], problems: readonly string[]): string[] {
  const lines = sounds.map(x => {
    if (!/^\s*notes\s*:/i.test(x.recipe)) return `  ${x.name}: ${x.recipe}${x.warnings.length ? ` [warnings: ${x.warnings.join(' ')}]` : ''}`;
    const r = parseNotes(x.recipe);
    const voices = x.recipe.split('&').length;
    const head = r.song ? `${voices} voice${voices === 1 ? '' : 's'}, ${r.song.length.toFixed(1)} s, ${r.song.notes.length} notes` : 'wrong';
    return `  ${x.name} (${head})${r.warnings.length ? ` [warnings: ${r.warnings.join(' ')}]` : ''}: ${x.recipe}`;
  });
  return [...lines, ...problems.map(p => `  left out: ${p}`)];
}
