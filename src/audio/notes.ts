// Music for the SoundFX control: a small note language in the style of QBasic's PLAY, written after "notes:" wherever a recipe
// goes (`Sfx1.PlayLoop "notes:T140 L8 CEG>C"`) or given to PlayNotes. parseNotes turns it into timed notes and renderNotes into
// samples, each note rendered by synth.ts. Like recipes, the parser is strict about letters (an unknown command is an error
// that says what is allowed) and forgiving about numbers (out of range is clamped with a warning), as small models write it.
//
//   T n  tempo, quarter notes a minute (32 to 255, start 120)     O n  octave (0 to 7, start 4); < and > go down and up one
//   L n  note length: 1 whole, 2 half, 4 quarter ... 64 (start 4) V n  volume (0 to 100, start 80)
//   A-G  a note, then # or + (sharp) or - (flat), a length, dots  R n or P n  a rest, with a length and dots
//   N n  note number 1 to 84 (N0 is a rest)                       W name  wave: square, saw, triangle, sine, noise
//   MS MN ML  staccato, normal, legato                            spaces and | (bar lines) are ignored
//   I name  instrument (instruments.ts): piano, guitar, strings ...; W goes back to a bare wave
//   Idrums  makes the voice a drum voice: K kick, S snare, H hi-hat, X open hi-hat, C crash, Y ride, Q clap, U high tom,
//           J low tom, R rest, each with a length and dots; + plays hits together ("K+H8 H8 S+H8 H8")
//   &  starts another voice that plays at the same time (up to 8: "melody & chords & bass & drums")
// A song with an instrument or drums gets a light room reverb. A looped song is exactly its length: the ringing tails of its
// last notes are folded onto its start, so the loop neither stops short nor clicks.
import { DRUM_LETTERS, drumSeconds, INSTRUMENT_NAMES, INSTRUMENTS, renderDrum, renderInstrument, type DrumName, type InstrumentName } from './instruments';
import { closest, presetSpec, WAVES, type SoundSpec, type Wave } from './recipe';
import { renderSpec, SAMPLE_RATE } from './synth';

/** The longest song: anything after it is cut with a warning. */
export const MAX_SONG_SECONDS = 60;

/** A note on `wave`, or on `instrument` when it has one, or a hit of `drum`. */
export interface Note { start: number; length: number; freq: number; wave: Wave; volume: number; instrument?: InstrumentName; drum?: DrumName; voice?: number }
export interface Song { notes: Note[]; length: number }
export interface ParsedNotes { song: Song | null; errors: string[]; warnings: string[] }

const PREFIX = /^\s*notes\s*:/i;
/** Whether a sound text is music ("notes:..."), not a recipe. */
export const isNotes = (text: string): boolean => PREFIX.test(String(text ?? ''));

/**
 * Ready-made music, so a model that cannot write a melody need not: `PlayNotes "song:arcade", 40, True`, or "song:calm" in Sounds
 * or Play. The loops end on a full bar, so they loop without a stumble.
 */
export const SONGS: Readonly<Record<string, { about: string; notes: string }>> = {
  arcade: { about: 'cheerful, bouncy game music (loop)', notes: 'T150 Ilead V55 L8 O4 CEGECEGO5C | O3AO4CECO3AO4CEC | O3FAO4CO3A GBO4DO3B | O4CEGO5C4.R4'
    + ' & Iepiano V35 O4 L1 C | C | C2 D2 | C'
    + ' & Iepiano V35 O4 L1 E | E | F2 G2 | E'
    + ' & Ibass V75 O2 L4 CGCG | AEAE | FCGD | CGC2'
    + ' & Idrums V70 L8 K+H H S+H H K+H K+H S+H H | K+H H S+H H K+H K+H S+H H | K+H H S+H H K+H K+H S+H H | K+H H S+H H K S U J' },
  calm: { about: 'slow, peaceful (menus, puzzles; loop)', notes: 'T90 L4 Iflute V50 O5 EGAG | EDC2 | DEGE | D2.R4'
    + ' & Ipad V35 O4 L2 ED | EF | ED | D1'
    + ' & Ipad V35 O3 L2 GB | AA | GB | B1'
    + ' & Ibass V55 O2 C2G2 | A2F2 | C2G2 | G1' },
  chase: { about: 'fast and tense (danger, a timer running out; loop)', notes: 'T170 Isynthbass V60 L16 O2 EEO3EO2E EEO3EO2E GGO3GO2G F#F#O3F#O2F# | EEO3EO2E EEO3EO2E AAO3AO2A GGO3GO2G'
    + ' & Idistortion V40 MS O2 L8 EEREG4F#4 | EEREA4G4'
    + ' & Istrings V35 O4 B1 | O5 C1'
    + ' & Idrums V75 L8 K+H H S+H K+H K+H H S+H H | K+H H S+H K+H K+H H S S16 S16' },
  spooky: { about: 'slow and eerie (night, a haunted house; loop)', notes: 'T70 L4 Ibell V45 O4 AO5CED# | DCO4BG# | A2E2 | A1'
    + ' & Ipad V35 O3 E1 | E1 | C1 | E1'
    + ' & Istrings V40 O2 A1 | E1 | A1 | A1'
    + ' & Idrums V45 L2 J R | J R | J U | J R' },
  victory: { about: 'a short fanfare when the game is won (not a loop)', notes: 'T140 Ibrass V65 O4 L8 GGGO5C2 O4AB O5C2.'
    + ' & Ibrass V50 O4 L8 EEEG2 FG G2.'
    + ' & Ibass V70 O2 L8 CCCC2 FGC2.'
    + ' & Idrums V70 L8 S S S K+C2 S S K+C2.' },
  rock: { about: 'driving rock with distorted guitar (action, a boss fight; loop)', notes: 'T140 Idistortion V50 MS O2 L8 EEREGRA4 | EEREB-AR4 | EEREGRA4 | GGAAB4B4'
    + ' & Ilead V40 O4 L4 R1 | R1 | E8G8A8B8 O5 D4 O4 B4 | A8G8E8D8 E2'
    + ' & Ibass V70 O1 L8 EEEEGGAA | EEEEB-B-AA | EEEEGGAA | GGAABBBB'
    + ' & Idrums V75 L8 K+C H S+H H K+H K+H S+H H | K+H H S+H H K+H K+H S+H H | K+H H S+H H K+H K+H S+H H | K+H H S+H H K S U J' },
  adventure: { about: 'bold and heroic (exploring, a quest; loop)', notes: 'T110 Ibrass V50 O4 L4 C8E8G4 O5 C4. O4 B8 | B4G4D2 | C8D8E4A4G8E8 | F4A4G2'
    + ' & Istrings V35 O4 L1 E | D | C | C'
    + ' & Istrings V35 O3 L1 G | B | A | A'
    + ' & Ibass V65 L8 O2 CCCCCCCC | O1 GGGGGGGG | AAAAAAAA | O2 FFFFFFFF'
    + ' & Idrums V65 L8 K+Y Y S+Y Y K+Y K+Y S+Y Y | K+Y Y S+Y Y K+Y K+Y S+Y Y | K+Y Y S+Y Y K+Y K+Y S+Y Y | K+Y Y S+Y Y U U J J' },
};
export const SONG_NAMES: readonly string[] = Object.keys(SONGS);

const SONG = /^\s*song\s*:\s*(.*)$/i;
/** Whether a sound text is a ready-made song ("song:arcade"). */
export const isSong = (text: string): boolean => SONG.test(String(text ?? ''));

/** The notes of "song:name" (or a bare song name), or an error that names the songs. */
export function songNotes(text: string): { notes: string | null; error: string } {
  const m = SONG.exec(String(text ?? ''));
  const name = (m ? m[1] : String(text ?? '')).trim().toLowerCase().replace(/[\s_-]+/g, '');
  if (SONGS[name]) return { notes: SONGS[name].notes, error: '' };
  const near = closest(name, SONG_NAMES);
  return { notes: null, error: `Unknown song "${name}".${near ? ` Did you mean "${near}"?` : ''} Songs: ${SONG_NAMES.join(', ')}.` };
}

const OFFSET: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const COMMANDS = 'notes A to G, R (rest), T (tempo), O (octave), < >, L (length), V (volume), W (wave), I (instrument), N (note number), MS/MN/ML';
/** What `I` takes: the instruments, and drums. */
export const INSTRUMENT_CHOICES: readonly string[] = [...INSTRUMENT_NAMES, 'drums'];
const DRUM_HELP = `${Object.entries(DRUM_LETTERS).map(([k, d]) => `${k} ${d}`).join(', ')}, R rest; join hits with +, such as K+H8`;

/** Most voices played at once ("melody & chords & bass & drums"). */
export const MAX_VOICES = 8;

/** Parses a note text, with or without its "notes:" prefix. Voices are separated by & and play together; each starts at the
 *  first voice's tempo (its own T changes it) and otherwise as a fresh voice (O4, L4, V80, square). */
export function parseNotes(text: string): ParsedNotes {
  const parts = String(text ?? '').replace(PREFIX, '').split('&');
  const errors: string[] = [], warnings: string[] = [];
  if (parts.length > MAX_VOICES) {
    warnings.push(`At most ${MAX_VOICES} voices play together; the voices after the ${MAX_VOICES}th were left out.`);
    parts.length = MAX_VOICES;
  }
  const notes: Note[] = [];
  let length = 0, tempo = 120;
  parts.forEach((part, k) => {
    if (parts.length > 1 && !part.trim()) { errors.push(`Voice ${k + 1} is empty: write notes on both sides of &.`); return; }
    const v = parseVoice(part, tempo);
    if (k === 0) tempo = v.firstTempo;
    const tag = parts.length > 1 ? `Voice ${k + 1}: ` : '';
    errors.push(...v.errors.map(e => tag + e));
    warnings.push(...v.warnings.map(w => tag + w));
    notes.push(...v.notes.map(n => ({ ...n, voice: k })));
    length = Math.max(length, v.length);
  });
  if (!errors.length && parts.length > 1) {
    const lens = parts.map(p => parseVoice(p, tempo).length);
    const short = lens.findIndex(l => Math.abs(l - length) > 0.01);
    if (short >= 0) warnings.push(`Voice ${short + 1} is ${(length - lens[short]).toFixed(2)} s shorter than the longest; make every voice the same number of bars so the music loops well.`);
  }
  if (!errors.length && !notes.length) errors.push('There are no notes: write notes A to G, such as "notes:T120 L8 CDEC".');
  notes.sort((a, b) => a.start - b.start);
  return { song: errors.length ? null : { notes, length }, errors, warnings };
}

/** One voice: its notes, length, and the tempo it started with once its first T was read (the tempo the other voices start at). */
function parseVoice(src: string, startTempo: number): { notes: Note[]; length: number; firstTempo: number; errors: string[]; warnings: string[] } {
  const errors: string[] = [], warnings: string[] = [];
  let firstTempo = 0;
  let tempo = startTempo, octave = 4, len = 4, volume = 80, wave: Wave = 'square', art = 7 / 8;
  let instrument: InstrumentName | undefined, drums = false;
  let t = 0, i = 0, cut = false;
  const notes: Note[] = [];

  const number = (): number | null => {
    const m = /^\d+/.exec(src.slice(i));
    if (!m) return null;
    i += m[0].length;
    return Number(m[0]);
  };
  const ranged = (cmd: string, v: number, min: number, max: number): number => {
    if (v >= min && v <= max) return v;
    const c = Math.max(min, Math.min(max, v));
    warnings.push(`${cmd}${v} is outside ${min} to ${max}; ${cmd}${c} was used.`);
    return c;
  };
  const needed = (cmd: string, example: string, min: number, max: number): number | null => {
    const v = number();
    if (v === null) { errors.push(`"${cmd}" needs a number, such as ${example}.`); return null; }
    return ranged(cmd, v, min, max);
  };
  /** The seconds of a note or rest: its length number (or L) and dots. */
  const duration = (): number => {
    const n = number();
    const l = n === null ? len : ranged('length ', n, 1, 64);
    let d = (4 / l) * (60 / tempo), add = d / 2;
    while (src[i] === '.') { d += add; add /= 2; i++; }
    return d;
  };
  const add = (semis: number | null, d: number) => {
    if (cut) return;
    if (t + d > MAX_SONG_SECONDS + 1e-9) {
      cut = true;
      warnings.push(`The song is longer than ${MAX_SONG_SECONDS} seconds; the rest was cut.`);
      return;
    }
    if (semis !== null) {
      const s = Math.max(0, Math.min(95, semis));
      notes.push({ start: t, length: d * art, freq: 440 * 2 ** ((s - 57) / 12), wave, volume, ...instrument ? { instrument } : {} });
    }
    t += d;
  };
  const spaces = () => { while (src[i] === ' ' || src[i] === '\t') i++; };
  /** Drum hits joined by + ("K+H"), then their length: they all start now. */
  const hits = (first: DrumName) => {
    const group = [first];
    for (;;) {
      const back = i;
      spaces();
      if (src[i] !== '+') { i = back; break; }
      i++; spaces();
      const d = DRUM_LETTERS[(src[i] ?? '').toUpperCase()];
      if (!d) { errors.push(`"+" at position ${i} needs a drum after it: ${DRUM_HELP}.`); return; }
      group.push(d); i++;
    }
    const d = duration();
    spaces();
    if (src[i] === '+') { errors.push(`The length goes after the whole group of hits joined by +, such as K+H8 (not K8+H8), at position ${i + 1}.`); return; }
    if (cut || t + d > MAX_SONG_SECONDS + 1e-9) { add(null, d); return; }
    for (const drum of group) notes.push({ start: t, length: d, freq: 0, wave, volume, drum });
    t += d;
  };

  while (i < src.length && errors.length < 3) {
    const at = i;
    const ch = src[i++].toUpperCase();
    if (/[\s|,;]/.test(ch)) continue;
    if (ch === 'I') {
      spaces();
      const m = /^[a-z]+/i.exec(src.slice(i));
      const letters = m?.[0].toLowerCase() ?? '';
      // the longest name the letters start with, so "IpianoCEG" is piano and then notes
      const w = [...INSTRUMENT_CHOICES, 'drum'].filter(n => letters.startsWith(n)).sort((a, b) => b.length - a.length)[0] ?? letters;
      i += w.length;
      if (w === 'drums' || w === 'drum') { drums = true; instrument = undefined; }
      else if ((INSTRUMENT_NAMES as readonly string[]).includes(w)) { drums = false; instrument = w as InstrumentName; }
      else {
        const near = closest(w, INSTRUMENT_CHOICES);
        errors.push(w ? `Unknown instrument "${w}" after I.${near ? ` Did you mean "${near}"?` : ''} Instruments: ${INSTRUMENT_CHOICES.join(', ')}.`
          : `"I" needs an instrument name, such as Ipiano (${INSTRUMENT_CHOICES.join(', ')}).`);
      }
    } else if (drums && DRUM_LETTERS[ch]) hits(DRUM_LETTERS[ch]);
    else if (drums && (ch in OFFSET || ch === 'N' || ch === 'O' || ch === '<' || ch === '>')) {
      errors.push(`"${src[at]}" at position ${at + 1} is not a drum: a drum voice (Idrums) plays ${DRUM_HELP}. Write I and an instrument to play notes again.`);
    } else if (ch in OFFSET) {
      let semis = octave * 12 + OFFSET[ch];
      if (src[i] === '#' || src[i] === '+') { semis++; i++; } else if (src[i] === '-') { semis--; i++; }
      add(semis, duration());
    } else if (ch === 'R' || ch === 'P') add(null, duration());
    else if (ch === 'N') {
      const n = needed('N', 'N40', 0, 84);
      if (n !== null) add(n === 0 ? null : n - 1, duration());
    } else if (ch === 'T') { const v = needed('T', 'T120', 32, 255); if (v !== null) { tempo = v; if (!firstTempo && !notes.length) firstTempo = v; } }
    else if (ch === 'O') { const v = needed('O', 'O4', 0, 7); if (v !== null) octave = v; }
    else if (ch === 'L') { const v = needed('L', 'L8', 1, 64); if (v !== null) len = v; }
    else if (ch === 'V') { const v = needed('V', 'V80', 0, 100); if (v !== null) volume = v; }
    else if (ch === '<') { if (octave > 0) octave--; else warnings.push('< below octave 0 was left out.'); }
    else if (ch === '>') { if (octave < 7) octave++; else warnings.push('> above octave 7 was left out.'); }
    else if (ch === 'W') {
      const m = /^[a-z]+/i.exec(src.slice(i));
      const w = m?.[0].toLowerCase() ?? '';
      i += w.length;
      if ((WAVES as readonly string[]).includes(w)) { wave = w as Wave; instrument = undefined; drums = false; }
      else {
        const near = closest(w, WAVES);
        errors.push(w ? `Unknown wave "${w}" after W.${near ? ` Did you mean "${near}"?` : ''} Waves: ${WAVES.join(', ')}.` : `"W" needs a wave name, such as Wsine (${WAVES.join(', ')}).`);
      }
    } else if (ch === 'M') {
      const k = (src[i++] ?? '').toUpperCase();
      if (k === 'S') art = 3 / 4;
      else if (k === 'N') art = 7 / 8;
      else if (k === 'L') art = 1;
      else if (k !== 'B' && k !== 'F') errors.push(`Unknown "M${k}" at position ${at + 1}: use MS (staccato), MN (normal) or ML (legato).`);
    } else errors.push(`Unknown note command "${src[at]}" at position ${at + 1}. Use ${COMMANDS}.`);
  }
  return { notes, length: t, firstTempo: firstTempo || startTempo, errors, warnings };
}

/** How long the room keeps ringing after the music stops. */
const ROOM_TAIL = 1.5;
/** How much of the room is heard against the dry music. */
const ROOM_WET = 0.2;

/**
 * A small room (Freeverb-style: four damped combs in parallel, then two all-passes), added in place over `out`. The bass is
 * kept out of the room so it stays clear.
 */
function addRoom(out: Float32Array, rate: number): void {
  const k = rate / 44100;
  const combs = [1116, 1188, 1277, 1356].map(n => ({ buf: new Float32Array(Math.max(1, Math.round(n * k))), at: 0, lp: 0 }));
  const alls = [556, 441].map(n => ({ buf: new Float32Array(Math.max(1, Math.round(n * k))), at: 0 }));
  const feedback = 0.8, damping = 0.3, hp = 1 - Math.exp(-2 * Math.PI * 200 / rate);
  let low = 0;
  for (let j = 0; j < out.length; j++) {
    low += hp * (out[j] - low);
    const x = (out[j] - low) * 0.25;
    let y = 0;
    for (const c of combs) {
      const d = c.buf[c.at];
      c.lp = d * (1 - damping) + c.lp * damping;
      c.buf[c.at] = x + c.lp * feedback;
      c.at = (c.at + 1) % c.buf.length;
      y += d;
    }
    for (const a of alls) {
      const d = a.buf[a.at];
      a.buf[a.at] = y + d * 0.5;
      a.at = (a.at + 1) % a.buf.length;
      y = d - y;
    }
    out[j] += ROOM_WET * y;
  }
}

/** A note rings on under at most this many later notes of its voice; then it fades out over CUT_FADE. */
const RING_UNDER = 4;
const CUT_FADE = 0.03;

/**
 * Seconds each note may ring: until the RING_UNDER-th later onset of its voice (and a short fade), so a minute of very fast
 * notes on a long-ringing instrument costs a few times the song, not a full tail for each note.
 */
function ringLimits(notes: readonly Note[]): number[] {
  const onsets = new Map<number, number[]>();
  for (const n of notes) { const v = onsets.get(n.voice ?? -1) ?? []; if (v[v.length - 1] !== n.start) v.push(n.start); onsets.set(n.voice ?? -1, v); }
  return notes.map(n => {
    const v = onsets.get(n.voice ?? -1)!, at = v.indexOf(n.start);
    return at + RING_UNDER < v.length ? v[at + RING_UNDER] - n.start + CUT_FADE : Infinity;
  });
}

/** How long a note sounds, rung out: its instrument's or drum's tail, or a wave note's own length. */
function noteSeconds(n: Note): number {
  if (n.drum) return drumSeconds(n.drum);
  if (n.instrument) return Math.max(0.02, n.length) + INSTRUMENTS[n.instrument].tail;
  return Math.max(0.02, n.length);
}

/** One note's samples (at most `max` seconds): on its instrument or drum, or as an envelope-shaped tone of its wave shaped by `voice`. */
function renderNote(n: Note, k: number, rate: number, voice: Partial<SoundSpec>, max = Infinity): Float32Array {
  if (n.drum) return renderDrum(n.drum, n.volume / 100, rate, k + 1, max);
  if (n.instrument) return renderInstrument(n.instrument, n.freq, Math.max(0.02, n.length), n.volume / 100, rate, k + 1, max);
  const spec = { ...presetSpec('tone'), ...voice, wave: n.wave, freq: n.freq, length: Math.max(0.02, n.length), slide: 0, steps: [], arp: 0, vibrato: voice.vibrato ?? 0,
    attack: 0.005, decay: Math.min(0.08, n.length / 4), sustain: 0.6, release: Math.min(0.06, n.length / 3), repeat: 1, volume: n.volume / 100, seed: k + 1 };
  return renderSpec(spec, rate);
}

/**
 * The samples of a song: each note on its instrument, drum or wave, added together; `voice` sets the tone of every wave note
 * (vibrato, duty, filters, crush). With `loop` the song is exactly its length, the tails of its last notes folded onto its start;
 * otherwise it rings out.
 */
export function renderSong(song: Song, rate = SAMPLE_RATE, voice: Partial<SoundSpec> = {}, o: { loop?: boolean } = {}): Float32Array {
  const room = song.notes.some(n => n.instrument || n.drum);
  const limits = ringLimits(song.notes);
  const songN = Math.max(1, Math.round(song.length * rate));
  let ring = Math.ceil((song.length + 0.05) * rate);
  song.notes.forEach((n, k) => { ring = Math.max(ring, Math.round(n.start * rate) + Math.ceil(Math.min(noteSeconds(n), limits[k]) * rate) + 1); });
  let out = new Float32Array(Math.max(1, ring + (room ? Math.ceil(ROOM_TAIL * rate) : 0)));
  song.notes.forEach((n, k) => {   // mixed one at a time, so only the song is held, not every note
    const at = Math.round(n.start * rate), s = renderNote(n, k, rate, voice, limits[k]);
    for (let j = 0; j < s.length && at + j < out.length; j++) out[at + j] += s[j];
  });
  if (room) {
    addRoom(out, rate);
    if (!o.loop) {   // the room's silence after its tail is cut
      let end = out.length;
      while (end > ring && Math.abs(out[end - 1]) < 1e-4) end--;
      out = out.slice(0, end);
    }
  }
  if (o.loop && (room || out.length > songN)) {
    const folded = new Float32Array(songN);
    for (let j = 0; j < out.length; j++) folded[j % songN] += out[j];
    out = folded;
  }
  let peak = 0;
  for (let j = 0; j < out.length; j++) peak = Math.max(peak, Math.abs(out[j]));
  if (room) {
    // instruments and drums: turned down to at most 1.5, then rounded off softly, so a loud beat is not squashed flat
    const g = peak > 1.5 ? 1.5 / peak : 1;
    for (let j = 0; j < out.length; j++) out[j] = Math.tanh(out[j] * g);
  } else if (peak > 1) for (let j = 0; j < out.length; j++) out[j] /= peak;   // voices past full scale are turned down together
  return out;
}

/**
 * The samples of a tune preset (win, lose) played as the recipe `spec` says: its frequency against the preset's transposes the
 * tune, its length stretches it, wave and volume replace the notes', repeat plays it again, and vibrato, duty, the filters and
 * crush shape every note.
 */
export function renderTune(tune: string, spec: SoundSpec, preset: SoundSpec, rate = SAMPLE_RATE): Float32Array {
  const song = parseNotes(tune).song;
  if (!song) throw new Error(`The tune "${tune}" is wrong.`);
  const ratio = spec.freq / preset.freq, scale = spec.length / song.length, level = preset.volume ? spec.volume / preset.volume : 1;
  const one = renderSong({
    length: song.length * scale,
    notes: song.notes.map(n => ({ start: n.start * scale, length: n.length * scale, freq: Math.max(20, Math.min(8000, n.freq * ratio)), wave: spec.wave, volume: Math.min(100, n.volume * level) })),
  }, rate, { duty: spec.duty, vibrato: spec.vibrato, vibratoRate: spec.vibratoRate, lowpass: spec.lowpass, highpass: spec.highpass, crush: spec.crush });
  if (spec.repeat <= 1) return one;
  const pass = Math.round(song.length * scale * rate), out = new Float32Array(pass * (spec.repeat - 1) + one.length);
  for (let k = 0; k < spec.repeat; k++) for (let j = 0; j < one.length; j++) out[k * pass + j] = Math.max(-1, Math.min(1, out[k * pass + j] + one[j]));
  return out;
}

/** The samples of a note text; throws an Error with the first problem when it is wrong. */
export function renderNotes(text: string, rate = SAMPLE_RATE, o: { loop?: boolean } = {}): Float32Array {
  const r = parseNotes(text);
  if (!r.song) throw new Error(r.errors[0]);
  return renderSong(r.song, rate, {}, o);
}
