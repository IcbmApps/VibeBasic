// The instruments and drums of the music notes (`I name` in notes.ts). Every note and hit is synthesized, no samples:
// plucked strings (Karplus-Strong) for guitars and bass, FM for the electric piano and the bell, decaying partials for the
// piano, drawbar harmonics for the organ, detuned band-limited saws through a filter for strings, pads, brass and leads;
// drums from falling sines, filtered noise and metallic squares. Pure and deterministic like synth.ts: the same note and
// seed always give the same samples.
import { seededRandom } from './synth';

export const INSTRUMENT_NAMES = [
  'piano', 'epiano', 'organ', 'guitar', 'distortion', 'bass', 'synthbass', 'strings', 'pad', 'brass', 'lead', 'bell', 'flute',
] as const;
export type InstrumentName = typeof INSTRUMENT_NAMES[number];

export const DRUMS = ['kick', 'snare', 'hihat', 'openhat', 'crash', 'ride', 'clap', 'hightom', 'lowtom'] as const;
export type DrumName = typeof DRUMS[number];

/** The letters of a drum voice (`Idrums`). */
export const DRUM_LETTERS: Readonly<Record<string, DrumName>> = {
  K: 'kick', S: 'snare', H: 'hihat', X: 'openhat', C: 'crash', Y: 'ride', Q: 'clap', U: 'hightom', J: 'lowtom',
};

const TAU = 2 * Math.PI;
/** Samples a one-cycle wavetable holds. */
const TABLE = 2048;
/** Every sound ends with a fade this long, so the tail never clicks. */
const END_FADE = 0.005;
/** A note cut short (it rang under too many later notes) fades out over this long. */
const CUT_FADE = 0.03;

type Rnd = () => number;
type Render = (o: Float32Array, f: number, len: number, rate: number, rnd: Rnd) => void;

const clamp = (x: number, lo: number, hi: number) => x < lo ? lo : x > hi ? hi : x;
const onePole = (fc: number, rate: number) => 1 - Math.exp(-TAU * Math.min(fc, rate * 0.45) / rate);
/** A pitch factor for vibrato: `depth` semitones at `hz`, faded in after `delay` seconds. */
const vibrato = (t: number, hz: number, depth: number, delay = 0) =>
  2 ** (depth * clamp((t - delay) / 0.3, 0, 1) * Math.sin(TAU * hz * t) / 12);

/** Rises over `attack`, holds until `len`, then falls to silence over `release`. */
function ahr(t: number, len: number, attack: number, release: number): number {
  const up = (x: number) => attack > 0 ? Math.min(1, x / attack) : 1;
  if (t < len) return up(t);
  const u = (t - len) / release;
  return u >= 1 ? 0 : up(len) * (1 - u) * (1 - u);
}

/** Damps `o` from `len` seconds on, falling by e every `tau` seconds (a damper, a lifted finger). */
function damp(o: Float32Array, len: number, rate: number, tau: number): void {
  const r = Math.exp(-1 / (rate * tau));
  let g = 1;
  for (let i = Math.round(len * rate); i < o.length; i++) { g *= r; o[i] *= g; }
}

/** Adds amp·e^(−t/τ)·sin(2πft), as a damped resonator: two multiplies a sample. */
function addDecaying(o: Float32Array, f: number, tau: number, amp: number, rate: number, from = 0): void {
  if (f >= rate * 0.45) return;
  const w = TAU * f / rate, r = Math.exp(-1 / (rate * tau)), c = 2 * r * Math.cos(w), r2 = r * r;
  const n = Math.min(o.length - from, Math.ceil(Math.log(1e-5 / amp) / Math.log(r)));
  let y2 = 0, y1 = amp * r * Math.sin(w);
  if (n > 1) o[from + 1] += y1;
  for (let i = 2; i < n; i++) { const y = c * y1 - r2 * y2; o[from + i] += y; y2 = y1; y1 = y; }
}

/** One cycle of the harmonics `harm` (amplitudes from the fundamental up), leaving out those above the audible range. */
function wavetable(harm: readonly number[], f: number, rate: number): Float32Array {
  const t = new Float32Array(TABLE + 1);
  harm.forEach((a, k) => {
    if (!a || (k + 1) * f > rate * 0.45) return;
    for (let i = 0; i <= TABLE; i++) t[i] += a * Math.sin(TAU * (k + 1) * i / TABLE);
  });
  return t;
}
const look = (t: Float32Array, ph: number) => { const x = ph * TABLE, i = x | 0, fr = x - i; return t[i] + (t[i + 1] - t[i]) * fr; };

/** Smooths the jump of a band-limited saw or square (polyBLEP). */
function blep(t: number, dt: number): number {
  if (t < dt) { t /= dt; return t + t - t * t - 1; }
  if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; }
  return 0;
}

/** A band-limited oscillator. */
class Osc {
  constructor(public ph = 0) {}
  private step(dt: number) { this.ph += dt; if (this.ph >= 1) this.ph -= 1; }
  saw(dt: number): number { const p = this.ph; this.step(dt); return 2 * p - 1 - blep(p, dt); }
  square(dt: number): number { const p = this.ph; this.step(dt); return (p < 0.5 ? 1 : -1) + blep(p, dt) - blep((p + 0.5) % 1, dt); }
}

/** A state-variable filter (topology-preserving): low, band and high pass at once, stable while its cutoff moves. */
class Svf {
  low = 0; band = 0; high = 0;
  private ic1 = 0; private ic2 = 0; private k = 1; private a1 = 0; private a2 = 0; private a3 = 0;
  constructor(private rate: number) {}
  set(fc: number, q: number): this {
    const g = Math.tan(Math.PI * clamp(fc, 20, this.rate * 0.45) / this.rate);
    this.k = 1 / q; this.a1 = 1 / (1 + g * (g + this.k)); this.a2 = g * this.a1; this.a3 = g * this.a2;
    return this;
  }
  run(v0: number): number {
    const v3 = v0 - this.ic2, v1 = this.a1 * this.ic1 + this.a2 * v3, v2 = this.ic2 + this.a2 * this.ic1 + this.a3 * v3;
    this.ic1 = 2 * v1 - this.ic1; this.ic2 = 2 * v2 - this.ic2;
    this.low = v2; this.band = v1; this.high = v0 - this.k * v1 - v2;
    return v2;
  }
}

/**
 * Adds a plucked string (Karplus-Strong): a burst of filtered noise one period long circles a delay line, losing its highs
 * each turn. It rings down by 60 dB in `t60` seconds, in `t60off` once the note ends. `bright` is the burst's cutoff.
 */
function pluck(o: Float32Array, f: number, len: number, rate: number, rnd: Rnd, t60: number, t60off: number, bright: number, gain = 1): void {
  const period = rate / f, n0 = Math.max(2, Math.round(period));
  const burst = new Float32Array(n0);
  const a = onePole(bright, rate);
  let lp = 0, mean = 0, peak = 0;
  for (let i = 0; i < n0; i++) { lp += a * (rnd() * 2 - 1 - lp); burst[i] = lp; mean += lp / n0; }
  const pick = Math.max(1, Math.round(n0 * 0.13));   // where the pick strikes the string
  for (let i = n0 - 1; i >= 0; i--) { burst[i] -= mean + (i >= pick ? burst[i - pick] - mean : 0); peak = Math.max(peak, Math.abs(burst[i])); }
  const y = new Float32Array(o.length);
  const d = period - 0.5;   // the two-sample average adds half a sample to the loop
  const read = (p: number) => { if (p < 0) return 0; const j = p | 0, fr = p - j; return y[j] + (y[j + 1] - y[j]) * fr; };
  const gOn = 10 ** (-3 / (f * t60)), gOff = 10 ** (-3 / (f * t60off)), off = Math.round(len * rate);
  for (let i = 0; i < y.length; i++) {
    const fb = 0.5 * (read(i - d) + read(i - d - 1));
    y[i] = (i < n0 ? burst[i] / (peak || 1) : 0) + (i < off ? gOn : gOff) * fb;
    o[i] += gain * y[i];
  }
}

/** Saws detuned by `cents` around `f`, their phases from `rnd`, summed. */
function detunedSaws(cents: readonly number[], rnd: Rnd) {
  const osc = cents.map(() => new Osc(rnd())), mul = cents.map(c => 2 ** (c / 1200));
  return (f: number, rate: number) => { let s = 0; for (let j = 0; j < osc.length; j++) s += osc[j].saw(f * mul[j] / rate); return s / osc.length; };
}

interface Instrument { readonly about: string; readonly tail: number; readonly level: number; readonly render: Render }

export const INSTRUMENTS: Readonly<Record<InstrumentName, Instrument>> = {
  piano: {
    about: 'acoustic grand piano', tail: 0.35, level: 0.55,
    render(o, f, len, rate, rnd) {
      const base = 1.8 * Math.sqrt(261.6 / f);
      for (let k = 1; k <= 10; k++) {
        const fk = k * f * Math.sqrt(1 + 0.0004 * k * k), amp = 1 / k ** 1.4, tau = clamp(base / k ** 0.8, 0.12, 8);
        if (k <= 3) { addDecaying(o, fk * 0.9996, tau, amp / 2, rate); addDecaying(o, fk * 1.0004, tau, amp / 2, rate); }
        else addDecaying(o, fk, tau, amp, rate);
      }
      const a = onePole(f * 6, rate);
      let lp = 0;
      for (let i = 0; i < Math.min(o.length, rate * 0.02); i++) { lp += a * (rnd() * 2 - 1 - lp); o[i] += 0.3 * lp * Math.exp(-i / rate / 0.004); }
      damp(o, len, rate, 0.09);
    },
  },
  epiano: {
    about: 'electric piano', tail: 0.4, level: 0.6,
    render(o, f, len, rate) {
      const decay = 2.2 * (261.6 / f) ** 0.3, tine = 14 * f < rate * 0.45;
      for (let i = 0; i < o.length; i++) {
        const t = i / rate, index = 1.6 * Math.exp(-t / 0.25) + 0.35;
        o[i] = (Math.sin(TAU * f * t + index * Math.sin(TAU * f * t)) + (tine ? 0.2 * Math.sin(TAU * 14 * f * t) * Math.exp(-t / 0.02) : 0))
          * Math.exp(-t / decay) * Math.min(1, t / 0.002);
      }
      damp(o, len, rate, 0.1);
    },
  },
  organ: {
    about: 'drawbar organ', tail: 0.08, level: 0.35,
    render(o, f, len, rate, rnd) {
      const table = wavetable([1, 0.55, 0.35, 0.28, 0, 0.15, 0, 0.12], f, rate);
      let ph = 0;
      for (let i = 0; i < o.length; i++) {
        const t = i / rate;
        ph += f * vibrato(t, 6.2, 0.05) / rate; ph -= ph | 0;
        o[i] = (look(table, ph) + (t < 0.01 ? 0.2 * (rnd() * 2 - 1) * Math.exp(-t / 0.002) : 0)) * ahr(t, len, 0.006, 0.07);
      }
    },
  },
  guitar: {
    about: 'clean electric guitar, plucked', tail: 0.3, level: 0.9,
    render(o, f, len, rate, rnd) { pluck(o, f, len, rate, rnd, 3.5, 0.08, Math.min(f * 12, 9000)); },
  },
  distortion: {
    about: 'distorted rock guitar playing a power chord (root, fifth, octave)', tail: 0.25, level: 0.5,
    render(o, f, len, rate, rnd) {
      pluck(o, f, len, rate, rnd, 8, 0.06, 6000, 1);
      pluck(o, f * 2 ** (7 / 12), len, rate, rnd, 8, 0.06, 6000, 0.8);
      pluck(o, f * 2, len, rate, rnd, 8, 0.06, 6000, 0.6);
      const cab1 = new Svf(rate).set(3400, 0.8), cab2 = new Svf(rate).set(5200, 0.7), hp = onePole(110, rate);
      let low = 0;
      for (let i = 0; i < o.length; i++) {
        low += hp * (o[i] - low);
        o[i] = cab2.run(cab1.run(Math.tanh(4 * (o[i] - low))));
      }
    },
  },
  bass: {
    about: 'electric bass guitar', tail: 0.12, level: 0.9,
    render(o, f, len, rate, rnd) {
      pluck(o, f, len, rate, rnd, 2.5, 0.07, Math.min(f * 5, 2000), 0.7);
      addDecaying(o, f, 0.9, 0.5, rate);
      damp(o, len, rate, 0.04);
      const a = onePole(1500, rate);
      let lp = 0;
      for (let i = 0; i < o.length; i++) { lp += a * (o[i] - lp); o[i] = lp; }
    },
  },
  synthbass: {
    about: 'synth bass with a resonant filter', tail: 0.08, level: 0.65,
    render(o, f, len, rate, rnd) {
      const saws = detunedSaws([-7, 7], rnd), flt = new Svf(rate);
      for (let i = 0; i < o.length; i++) {
        const t = i / rate;
        if (i % 16 === 0) flt.set(f * 1.5 + 2600 * Math.exp(-t / 0.09), 2.2);
        o[i] = flt.run(saws(f, rate)) * ahr(t, len, 0.003, 0.06) * (0.75 + 0.25 * Math.exp(-t / 0.15));
      }
    },
  },
  strings: {
    about: 'string section', tail: 0.4, level: 1.3,
    render(o, f, len, rate, rnd) {
      const saws = detunedSaws([-12, -6, 0, 6, 12], rnd), flt = new Svf(rate).set(Math.min(f * 6, 5000), 0.7);
      for (let i = 0; i < o.length; i++) {
        const t = i / rate;
        o[i] = flt.run(saws(f * vibrato(t, 5, 0.1, 0.25), rate)) * ahr(t, len, 0.18, 0.4);
      }
    },
  },
  pad: {
    about: 'soft synth pad', tail: 0.9, level: 1.4,
    render(o, f, len, rate, rnd) {
      const saws = detunedSaws([-15, -5, 5, 15], rnd), flt = new Svf(rate);
      for (let i = 0; i < o.length; i++) {
        const t = i / rate;
        if (i % 32 === 0) flt.set(f * (2.5 + 0.8 * Math.sin(TAU * 0.3 * t)), 0.8);
        o[i] = flt.run(saws(f, rate)) * ahr(t, len, 0.5, 0.9);
      }
    },
  },
  brass: {
    about: 'brass section', tail: 0.12, level: 0.75,
    render(o, f, len, rate, rnd) {
      const saws = detunedSaws([-5, 0, 5], rnd), flt = new Svf(rate);
      for (let i = 0; i < o.length; i++) {
        const t = i / rate;
        if (i % 16 === 0) flt.set(f * (1.5 + 5 * Math.min(1, t / 0.06) * (0.6 + 0.4 * Math.exp(-t / 0.3))), 0.9);
        o[i] = flt.run(saws(f * 2 ** (-0.6 * Math.exp(-t / 0.03) / 12), rate)) * ahr(t, len, 0.03, 0.12);
      }
    },
  },
  lead: {
    about: 'synth lead', tail: 0.1, level: 0.4,
    render(o, f, len, rate) {
      const sq = new Osc(), saw = new Osc(0.25), flt = new Svf(rate).set(Math.min(f * 8, 8000), 1.2);
      for (let i = 0; i < o.length; i++) {
        const t = i / rate, g = f * vibrato(t, 5.5, 0.2, 0.25) / rate;
        o[i] = flt.run(sq.square(g) * 0.6 + saw.saw(g * 1.003) * 0.5) * ahr(t, len, 0.005, 0.1);
      }
    },
  },
  bell: {
    about: 'bell / glockenspiel', tail: 1.2, level: 0.55,
    render(o, f, len, rate) {
      for (let i = 0; i < o.length; i++) {
        const t = i / rate;
        o[i] = Math.sin(TAU * f * t + (3 * Math.exp(-t / 0.6) + 0.4) * Math.sin(TAU * 1.4 * f * t)) * Math.exp(-t / 1.6) * Math.min(1, t / 0.001);
      }
      damp(o, len, rate, 0.5);
    },
  },
  flute: {
    about: 'flute', tail: 0.1, level: 0.45,
    render(o, f, len, rate, rnd) {
      const table = wavetable([1, 0.18, 0.06], f, rate), breath = new Svf(rate).set(Math.min(f * 2, 9000), 1.5);
      let ph = 0;
      for (let i = 0; i < o.length; i++) {
        const t = i / rate;
        ph += f * vibrato(t, 5, 0.12, 0.15) / rate; ph -= ph | 0;
        breath.run(rnd() * 2 - 1);
        o[i] = (look(table, ph) + 0.5 * breath.band * (0.3 + 0.7 * Math.exp(-t / 0.08))) * ahr(t, len, 0.06, 0.1);
      }
    },
  },
};

/** Scales by `gain`, fades the last few milliseconds and keeps every sample within [-1, 1]. */
function finish(o: Float32Array, gain: number, rate: number, fadeSeconds = END_FADE): Float32Array {
  const fade = Math.min(o.length, Math.round(fadeSeconds * rate));
  for (let i = 0; i < o.length; i++) {
    const k = o.length - i;
    const y = o[i] * gain * (k < fade ? k / fade : 1);
    o[i] = y > 1 ? 1 : y < -1 ? -1 : y;
  }
  return o;
}

/** A note of `len` seconds at `freq` Hz on an instrument, with the instrument's ringing tail after it. `volume` is 0 to 1. */
export function renderInstrument(name: InstrumentName, freq: number, len: number, volume: number, rate: number, seed: number, maxSeconds = Infinity): Float32Array {
  const ins = INSTRUMENTS[name];
  const full = len + ins.tail, o = new Float32Array(Math.max(1, Math.ceil(Math.min(full, maxSeconds) * rate)));
  ins.render(o, clamp(freq, 20, rate * 0.45), len, rate, seededRandom(seed));
  return finish(o, ins.level * volume, rate, maxSeconds < full ? CUT_FADE : END_FADE);
}

/** Squares at the odd, unrelated frequencies of a cymbal's metal, their phases from `rnd`. */
function metal(rnd: Rnd, rate: number, k = 1) {
  const hz = [205.3, 304.4, 369.6, 522.7, 540, 800].map(h => h * k / rate), ph = hz.map(() => rnd());
  return () => { let s = 0; for (let j = 0; j < hz.length; j++) { ph[j] += hz[j]; ph[j] -= ph[j] | 0; s += ph[j] < 0.5 ? 1 : -1; } return s / hz.length; };
}

/** A falling sine (kick, toms): `hi` Hz falling to `lo` over about `drop` seconds, dying away over `tau`. */
function thump(o: Float32Array, rate: number, lo: number, hi: number, drop: number, tau: number): void {
  let ph = 0;
  for (let i = 0; i < o.length; i++) {
    const t = i / rate;
    ph += (lo + (hi - lo) * Math.exp(-t / drop)) / rate;
    o[i] += Math.sin(TAU * ph) * Math.exp(-t / tau) * Math.min(1, t / 0.001);
  }
}

interface Drum { readonly length: number; readonly level: number; render(o: Float32Array, rate: number, rnd: Rnd): void }

/** Rings of noise and metal through a high-pass at `hp` Hz, dying away over `tau`. */
function cymbal(o: Float32Array, rate: number, rnd: Rnd, hp: number, tau: number, metalMix: number): void {
  const m = metal(rnd, rate, 1.7), flt = new Svf(rate).set(hp, 0.7);
  for (let i = 0; i < o.length; i++) {
    const t = i / rate;
    flt.run((rnd() * 2 - 1) * (1 - metalMix) + m() * metalMix);
    o[i] = flt.high * Math.exp(-t / tau) * Math.min(1, t / 0.0005);
  }
}

const DRUM_SOUNDS: Readonly<Record<DrumName, Drum>> = {
  kick: {
    length: 0.45, level: 0.95,
    render(o, rate, rnd) {
      thump(o, rate, 45, 165, 0.03, 0.3);
      const a = onePole(3000, rate);
      let lp = 0;
      for (let i = 0; i < Math.min(o.length, rate * 0.01); i++) { lp += a * (rnd() * 2 - 1 - lp); o[i] += 0.6 * lp * Math.exp(-i / rate / 0.0015); }
      for (let i = 0; i < o.length; i++) o[i] = Math.tanh(1.4 * o[i]);
    },
  },
  snare: {
    length: 0.3, level: 0.45,
    render(o, rate, rnd) {
      const hp = new Svf(rate).set(1200, 0.7), a = onePole(9000, rate);
      let lp = 0;
      for (let i = 0; i < o.length; i++) {
        const t = i / rate;
        hp.run(rnd() * 2 - 1); lp += a * (hp.high - lp);
        o[i] = (0.5 * Math.sin(TAU * 185 * t) + 0.3 * Math.sin(TAU * 330 * t)) * Math.exp(-t / 0.05) + 1.1 * lp * Math.exp(-t / 0.11);
      }
    },
  },
  hihat: { length: 0.15, level: 0.5, render(o, rate, rnd) { cymbal(o, rate, rnd, 7000, 0.035, 0.4); } },
  openhat: { length: 0.7, level: 0.45, render(o, rate, rnd) { cymbal(o, rate, rnd, 6500, 0.22, 0.4); } },
  crash: { length: 2.2, level: 0.5, render(o, rate, rnd) { cymbal(o, rate, rnd, 3500, 0.8, 0.3); } },
  ride: {
    length: 1.6, level: 0.5,
    render(o, rate, rnd) {
      cymbal(o, rate, rnd, 6000, 0.9, 0.6);
      for (let i = 0; i < o.length; i++) o[i] *= 0.5;
      for (const h of [1, 1.48, 2.13, 2.69]) addDecaying(o, 2350 * h, 0.8, 0.22, rate);
    },
  },
  clap: {
    length: 0.4, level: 0.9,
    render(o, rate, rnd) {
      const bp = new Svf(rate).set(1300, 1.2);
      for (let i = 0; i < o.length; i++) {
        const t = i / rate;
        let env = t >= 0.03 ? 0.8 * Math.exp(-(t - 0.03) / 0.09) : 0;
        for (const at of [0, 0.011, 0.022]) if (t >= at) env = Math.max(env, Math.exp(-(t - at) / 0.006));
        bp.run(rnd() * 2 - 1);
        o[i] = 2.5 * bp.band * env;
      }
    },
  },
  hightom: {
    length: 0.6, level: 0.85,
    render(o, rate, rnd) { thump(o, rate, 190, 260, 0.04, 0.22); for (let i = 0; i < rate * 0.02 && i < o.length; i++) o[i] += 0.1 * (rnd() * 2 - 1) * Math.exp(-i / rate / 0.01); },
  },
  lowtom: {
    length: 0.8, level: 0.85,
    render(o, rate, rnd) { thump(o, rate, 115, 160, 0.05, 0.32); for (let i = 0; i < rate * 0.02 && i < o.length; i++) o[i] += 0.1 * (rnd() * 2 - 1) * Math.exp(-i / rate / 0.01); },
  },
};

/** How long a drum hit rings. */
export const drumSeconds = (name: DrumName): number => DRUM_SOUNDS[name].length;

/** One drum hit, rung out (at most `maxSeconds`). `volume` is 0 to 1. */
export function renderDrum(name: DrumName, volume: number, rate: number, seed: number, maxSeconds = Infinity): Float32Array {
  const d = DRUM_SOUNDS[name];
  const o = new Float32Array(Math.max(1, Math.ceil(Math.min(d.length, maxSeconds) * rate)));
  d.render(o, rate, seededRandom(seed));
  return finish(o, d.level * volume, rate, maxSeconds < d.length ? CUT_FADE : END_FADE);
}
