// The instruments and drums of the note language: each renders a sound that is finite, in range, deterministic and of its kind.
import { expect, test } from 'vitest';
import { DRUM_LETTERS, DRUMS, INSTRUMENTS, INSTRUMENT_NAMES, renderDrum, renderInstrument } from '../../src/audio/instruments';

const RATE = 22050;
const peak = (s: Float32Array) => s.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
const finite = (s: Float32Array) => s.every(x => Number.isFinite(x) && x >= -1 && x <= 1);
/** Sign changes a second over [from, to) seconds. */
const crossings = (s: Float32Array, from = 0, to = s.length / RATE) => {
  let n = 0;
  for (let i = Math.floor(from * RATE) + 1; i < Math.min(s.length, to * RATE); i++) if ((s[i - 1] < 0) !== (s[i] < 0)) n++;
  return n / (to - from);
};
const energy = (s: Float32Array, from: number, to: number) => {
  let e = 0;
  for (let i = Math.floor(from * RATE); i < Math.min(s.length, to * RATE); i++) e += s[i] * s[i];
  return e;
};

test.each(INSTRUMENT_NAMES)('%s renders a finite, audible note with a tail', name => {
  const s = renderInstrument(name, 220, 0.5, 0.8, RATE, 1);
  expect(finite(s)).toBe(true);
  expect(peak(s)).toBeGreaterThan(0.1);
  expect(s.length).toBeGreaterThan(0.5 * RATE);   // rings on after the note
  expect(INSTRUMENTS[name].about).toBeTruthy();
});

test.each(DRUMS)('drum %s renders a finite, audible hit', name => {
  const s = renderDrum(name, 0.8, RATE, 1);
  expect(finite(s)).toBe(true);
  expect(peak(s)).toBeGreaterThan(0.1);
});

test('the same note gives the same samples', () => {
  expect(renderInstrument('guitar', 330, 0.3, 0.7, RATE, 5)).toEqual(renderInstrument('guitar', 330, 0.3, 0.7, RATE, 5));
  expect(renderDrum('snare', 0.7, RATE, 3)).toEqual(renderDrum('snare', 0.7, RATE, 3));
});

test('the drum letters name the drums', () => {
  expect(DRUM_LETTERS).toMatchObject({ K: 'kick', S: 'snare', H: 'hihat', X: 'openhat', C: 'crash', Y: 'ride', Q: 'clap', U: 'hightom', J: 'lowtom' });
});

test('a kick is low and a hi-hat is high', () => {
  expect(crossings(renderDrum('kick', 0.8, RATE, 1), 0.02, 0.2)).toBeLessThan(300);
  expect(crossings(renderDrum('hihat', 0.8, RATE, 1), 0, 0.03)).toBeGreaterThan(4000);
});

test('pitched instruments play the note asked for', () => {
  for (const name of ['flute', 'organ', 'guitar', 'piano'] as const) {
    const s = renderInstrument(name, 440, 0.6, 0.8, RATE, 1);
    // zero crossings of the fundamental: two per period (harmonics add a few)
    expect(crossings(s, 0.1, 0.4) / 2, name).toBeGreaterThan(400);
    expect(crossings(s, 0.1, 0.4) / 2, name).toBeLessThan(1000);
  }
});

test('a plucked note dies away; an organ holds', () => {
  const guitar = renderInstrument('guitar', 196, 2, 0.8, RATE, 1), organ = renderInstrument('organ', 196, 2, 0.8, RATE, 1);
  expect(energy(guitar, 1.5, 1.9)).toBeLessThan(energy(guitar, 0.05, 0.45) / 4);
  expect(energy(organ, 1.5, 1.9)).toBeGreaterThan(energy(organ, 0.05, 0.45) * 0.7);
});

test('the distortion guitar is brighter than the clean one', () => {
  const bright = (s: Float32Array) => crossings(s, 0.05, 0.4);
  expect(bright(renderInstrument('distortion', 110, 0.5, 0.8, RATE, 1))).toBeGreaterThan(bright(renderInstrument('guitar', 110, 0.5, 0.8, RATE, 1)));
});
