// Instruments, drum voices, the room and loops in the note language.
import { expect, test } from 'vitest';
import { MAX_VOICES, parseNotes, renderNotes, SONGS } from '../../src/audio/notes';
import { renderSound } from '../../src/audio/sound';
import { SOUND_NOTES } from '../../src/ai/soundNotes';
import { buildMusicRequest } from '../../src/ai/soundPrompt';

const RATE = 22050;
const energy = (s: Float32Array, from: number, to: number) => { let e = 0; for (let i = from; i < to; i++) e += s[i] * s[i]; return e; };

test('I picks an instrument for the notes after it; W goes back to a wave', () => {
  const r = parseNotes('notes:Ipiano C D Wsine E');
  expect(r.errors).toEqual([]);
  expect(r.song!.notes.map(n => n.instrument)).toEqual(['piano', 'piano', undefined]);
  expect(parseNotes('notes:I guitar C').song!.notes[0].instrument).toBe('guitar');
});

test('an unknown instrument names the nearest and the list', () => {
  const r = parseNotes('notes:Ipiaon C');
  expect(r.errors[0]).toContain('Did you mean "piano"?');
  expect(r.errors[0]).toContain('drums');
  expect(parseNotes('notes:I').errors[0]).toContain('needs an instrument name');
});

test('a drum voice plays hits; + plays them together', () => {
  const r = parseNotes('notes:T120 Idrums K+H8 H8 S+H8 H8');
  expect(r.errors).toEqual([]);
  const notes = r.song!.notes.map(n => `${n.drum}@${n.start}`);
  expect(notes).toEqual(expect.arrayContaining(['kick@0', 'hihat@0', 'hihat@0.25', 'snare@0.5', 'hihat@0.5', 'hihat@0.75']));
  expect(notes).toHaveLength(6);
  expect(r.song!.length).toBeCloseTo(1);
  expect(parseNotes('notes:Idrums K + H4 R4').song!.notes).toHaveLength(2);
});

test('a drum voice refuses notes and unknown hits, and says what it plays', () => {
  expect(parseNotes('notes:Idrums K4 E4').errors[0]).toContain('is not a drum');
  expect(parseNotes('notes:Idrums K4 Z4').errors[0]).toContain('Unknown note command "Z"');
  expect(parseNotes('notes:Idrums K+').errors[0]).toContain('K kick');
});

test(`up to ${MAX_VOICES} voices play together`, () => {
  expect(MAX_VOICES).toBe(8);
  expect(parseNotes(`notes:${Array(8).fill('C').join('&')}`).warnings).toEqual([]);
  expect(parseNotes(`notes:${Array(9).fill('C').join('&')}`).warnings[0]).toContain('At most 8');
});

test('a song without instruments sounds exactly as before', () => {
  const s = renderNotes('notes:T150 L8 V60 O4 CEGE & Wtriangle O2 L4 CG & Wnoise MS O7 L8 CRCR', RATE);
  let a = 0; for (const x of s) a += Math.abs(x);
  expect(s.length).toBe(18743);
  expect(a).toBeCloseTo(2894.455023, 3);
  expect(s[1000]).toBeCloseTo(-0.3153123, 6);
});

test('instruments and drums render within range, and ring out after the song', () => {
  const text = 'notes:T120 Ipiano L4 CEGE & Ibass O2 C1 & Idrums K4 S4 K4 S4';
  const s = renderNotes(text, RATE);
  expect(s.every(x => Number.isFinite(x) && Math.abs(x) <= 1)).toBe(true);
  expect(s.length).toBeGreaterThan(2 * RATE);   // the room rings on
  expect(energy(s, 0, RATE / 2)).toBeGreaterThan(1);
});

test('a loop is exactly the song long, its tail folded onto the start', () => {
  const text = 'notes:T120 Ipad C1';
  const once = renderNotes(text, RATE), loop = renderNotes(text, RATE, { loop: true });
  expect(loop.length).toBe(2 * RATE);
  expect(once.length).toBeGreaterThan(2 * RATE);
  // the pad fades in from silence; in the loop its release and the room are heard there
  expect(energy(loop, 0, RATE / 50)).toBeGreaterThan(energy(once, 0, RATE / 50) * 10);
});

test('renderSound loops a song to its exact length', () => {
  const r = renderSound('song:calm', RATE, { loop: true });
  expect(r.samples!.length).toBe(Math.round(parseNotes(SONGS.calm.notes).song!.length * RATE));
});

test.each(Object.keys(SONGS))('the song %s plays its instruments without a problem', name => {
  const r = parseNotes(SONGS[name].notes);
  expect(r.errors).toEqual([]);
  expect(r.warnings).toEqual([]);
  expect(r.song!.notes.some(n => n.instrument)).toBe(true);
});

test('a minute of very fast ringing notes renders in good time', () => {
  const fast = (ins: string) => `T255 ${ins} L64 ${'C'.repeat(4000)}`;
  const t0 = performance.now();
  renderNotes(`notes:${fast('Ipad')} & ${fast('Idrums')}`, 44100, { loop: true });
  // about 0.5 s on a Mac; GitHub's Windows runner took 4.2 s. Without the ring limits it took far longer and ran out of memory.
  expect(performance.now() - t0).toBeLessThan(10000);
});

test('I takes the longest instrument name the letters start with', () => {
  expect(parseNotes('notes:IpianoCEG').song!.notes.map(n => n.instrument)).toEqual(['piano', 'piano', 'piano']);
  expect(parseNotes('notes:IsynthbassC').song!.notes[0].instrument).toBe('synthbass');
  expect(parseNotes('notes:IdrumsK+H8').song!.notes.map(n => n.drum)).toEqual(['kick', 'hihat']);
});

test('a length before + says where the length goes', () => {
  expect(parseNotes('notes:Idrums K8+H8').errors[0]).toContain('K+H8');
});

test('the AI is taught the instruments and the drum letters, with examples that parse', () => {
  const system = buildMusicRequest('rock for a boss fight')[0].content;
  for (const text of [system, SOUND_NOTES]) {
    for (const w of ['piano', 'distortion', 'strings', 'Idrums', 'K kick', 'up to 8']) expect(text).toContain(w);
  }
  const examples = [...system.matchAll(/: "(T\d+[^"]*)"/g)].map(m => m[1]);
  expect(examples.length).toBeGreaterThan(2);
  for (const e of examples) expect(parseNotes(e).errors).toEqual([]);
  const example = /"(notes:[^"]*)"/.exec(SOUND_NOTES.slice(SOUND_NOTES.indexOf('Example:')))![1];
  expect(parseNotes(example).errors).toEqual([]);
});
