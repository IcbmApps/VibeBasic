// The sound designer: the Property Pages dialog of a SoundFX's Sounds ("(Custom)..." in the Properties window). It lists the named
// sounds ("name|recipe" lines) and edits the selected one with a preset, sliders and the recipe text, kept in step both ways; Play
// renders it (audio/synth.ts) and plays it here, the waveform shows it, Randomize and Mutate make variations, Export WAV writes
// it. "Describe with AI" asks the configured AI for a few recipes (ai/soundPrompt.ts) to listen to and use. OK applies every
// change as one undo step. Tools > Sound Designer opens it as a studio for the project's sounds and music (projectSounds.ts;
// "@name" in code): sound effects and music side by side, music edited as notes (audio/notes.ts) or picked from the ready-made songs, and
// the AI asked for either, with an Effort choice and live numbers while it works, as in the sprite designer.
import type { Backend } from '../backend/backend';
import type { FileSystemApi } from '../lang/fileio/fsApi';
import { SilentOut, WebAudioOut, type AudioOut, type Voice } from '../audio/output';
import {
  KEYS, mutateSpec, parseRecipe, presetSpec, PRESET_NAMES, PRESETS, randomRecipe, recipePreset, specRecipe, WAVES, type SoundSpec, type Wave,
} from '../audio/recipe';
import { isSong, SONG_NAMES, SONGS, songNotes } from '../audio/notes';
import { checkSound, isMusic, renderSound, type SoundCheck } from '../audio/sound';
import { namedSound, soundRef, unknownSoundText } from '../audio/library';
import { renderSpec, SAMPLE_RATE } from '../audio/synth';
import { encodeWav } from '../audio/wav';
import { loadAiSettings } from '../ai/settings';
import { EFFORT_LABELS, EFFORT_LEVELS } from '../ai/effortLevels';
import { answerProgress } from '../ai/progress';
import { askSmall, smallBudget, type SmallTune } from '../ai/smallRequest';
import { buildMusicRequest, buildSoundRequest, parseSoundReply, repairSoundRequest, SOUND_EFFORT, SOUND_EFFORT_HINTS, soundLogLines, soundThinking, type SoundIdea } from '../ai/soundPrompt';
import { StreamLog } from '../ai/streamLog';
import type { EffortLevel } from '../ai/types';
import { pingOnce, statsPanel, StreamStats } from '../ai/waitStats';
import { addControlsCmd, compositeCmd, setPropertyCmd, type Command } from '../model/commands';
import { projectCopier } from './projectSounds';
import { CONTROL_TYPES, newControl } from '../model/controls';
import type { IdeState } from './ideState';
import { sessionLog } from './sessionLog';
import { messageBox98, showDialog98 } from '../ui98/dialogs';
import { h } from '../ui98/dom';
import type { CustomEditor, CustomEditorEnv } from './imageListEditor';
import './soundDesigner.css';

const VB_OK_EXCL = 48;

/** What Describe with AI makes (a sound effect or music) and its Effort, kept between designers and sessions. */
const ASK_KEY = 'vibebasic.soundDesigner.ask';
type AskKind = 'sound' | 'music';
interface AskChoice { kind: AskKind; effort: EffortLevel }
function loadAskChoice(): AskChoice {
  try {
    const v = JSON.parse(localStorage.getItem(ASK_KEY) ?? '{}') as Partial<AskChoice>;
    return { kind: v.kind === 'music' ? 'music' : 'sound', effort: EFFORT_LEVELS.includes(v.effort!) ? v.effort! : 'normal' };
  } catch { return { kind: 'sound', effort: 'normal' }; }
}
function saveAskChoice(c: AskChoice): void { try { localStorage.setItem(ASK_KEY, JSON.stringify(c)); } catch { /* storage unavailable */ } }

/** A slider of the designer: a setting, its range, and whether it moves on a log scale. */
interface SliderDef { key: string; label: string; min: number; max: number; log?: boolean; step?: number }
export const SLIDERS: readonly SliderDef[] = [
  { key: 'pitch', label: 'Pitch', min: 0.25, max: 4, log: true },
  { key: 'length', label: 'Length', min: 0.02, max: 3, log: true },
  { key: 'slide', label: 'Slide', min: -48, max: 48, step: 1 },
  { key: 'attack', label: 'Attack', min: 0, max: 0.5 },
  { key: 'release', label: 'Release', min: 0, max: 2 },
  { key: 'vibrato', label: 'Vibrato', min: 0, max: 12 },
  { key: 'lowpass', label: 'Lowpass', min: 100, max: 20000, log: true },
  { key: 'crush', label: 'Crush', min: 0, max: 1 },
  { key: 'volume', label: 'Volume', min: 0, max: 1 },
];
const TUNE_UNSUPPORTED = new Set(['slide', 'attack', 'release']);
const STEPS = 1000;
const toPos = (d: SliderDef, v: number): number => {
  const t = d.log ? Math.log(v / d.min) / Math.log(d.max / d.min) : (v - d.min) / (d.max - d.min);
  return Math.round(Math.max(0, Math.min(1, t)) * STEPS);
};
const fromPos = (d: SliderDef, pos: number): number => {
  const t = pos / STEPS;
  const v = d.log ? d.min * (d.max / d.min) ** t : d.min + (d.max - d.min) * t;
  return d.step ? Math.round(v / d.step) * d.step : Number(v.toPrecision(3));
};
const fieldOf = (key: string): keyof SoundSpec => (KEYS.find(k => k.key === key)?.field ?? key) as keyof SoundSpec;

/** A slider's value in `spec` (pitch: relative to the preset). */
export function sliderValue(d: SliderDef, spec: SoundSpec, preset: string): number {
  return d.key === 'pitch' ? spec.freq / presetSpec(preset).freq : spec[fieldOf(d.key)] as number;
}

/** `spec` with a slider set to `v`. */
export function withSlider(d: SliderDef, spec: SoundSpec, preset: string, v: number): SoundSpec {
  return d.key === 'pitch' ? { ...spec, freq: presetSpec(preset).freq * v } : { ...spec, [fieldOf(d.key)]: v };
}

export interface Item { name: string; recipe: string }

/** The problem with the list when OK is pressed, or null. */
export function listProblem(items: readonly Item[], check: (text: string) => SoundCheck = checkSound): string | null {
  const seen = new Set<string>();
  for (const it of items) {
    const n = it.name.trim();
    if (!n) return 'Every sound needs a name.';
    if (/[|:]/.test(n)) return `The name "${n}" cannot contain | or :.`;
    if (seen.has(n.toLowerCase())) return `There are two sounds named "${n}".`;
    seen.add(n.toLowerCase());
    const r = check(it.recipe);
    if (!r.ok) return `${n}: ${r.errors[0]}`;
  }
  return null;
}

/** The sounds of Sounds lines, names as written ("name|recipe"; blank lines and lines without a name or recipe are left out). */
export function itemsOf(lines: readonly string[]): Item[] {
  const out: Item[] = [];
  for (const line of lines) {
    const i = line.indexOf('|');
    const name = i < 0 ? '' : line.slice(0, i).trim(), recipe = i < 0 ? '' : line.slice(i + 1).trim();
    if (name && recipe) out.push({ name, recipe });
  }
  return out;
}

/** A name not used in `items`, from `base` ("sound", "sound2" ...). */
const freeName = (items: readonly Item[], base: string): string => {
  const used = new Set(items.map(i => i.name.toLowerCase()));
  if (!used.has(base.toLowerCase())) return base;
  for (let k = 2; ; k++) if (!used.has(`${base}${k}`.toLowerCase())) return `${base}${k}`;
};

/** The Properties window row of Sounds: "(Custom)..." opens the designer. */
export function soundsEditor(env: CustomEditorEnv): CustomEditor | null {
  if (env.type !== 'SoundFX' || env.def.name !== 'Sounds') return null;
  const open = () => { void editSounds(env, { ...projectCopier(env.project), projectSounds: env.project.sounds ?? {} }); };
  const n = Array.isArray(env.value) ? env.value.filter(l => typeof l === 'string' && l.trim()).length : 0;
  const btn = h('button', { type: 'button', class: 'pw98-btn pw98-wide', title: '(Custom)...' }, '(Custom)...');
  btn.addEventListener('mousedown', e => e.preventDefault());   // the row keeps the focus
  btn.addEventListener('click', open);
  env.cell.replaceChildren(h('span', { class: 'pw98-valtext' }, n ? `(${n} ${n === 1 ? 'sound' : 'sounds'})` : '(None)'), btn);
  return { focus: null, open, close: () => {} };
}

/** Plays sounds in the IDE: Web Audio when there is any, silent otherwise. One sound at a time. */
class Preview {
  private ctx: AudioContext | null = null;
  private out: AudioOut | null = null;
  private voice: Voice | null = null;
  play(samples: Float32Array): void {
    if (!this.out) {
      try {
        const Ctx = (globalThis as { AudioContext?: typeof AudioContext }).AudioContext;
        if (Ctx) this.ctx = new Ctx();
      } catch { /* no sound */ }
      this.out = this.ctx ? new WebAudioOut(this.ctx) : new SilentOut();
    }
    this.stop();
    this.voice = this.out.play(samples, { volume: 1, pan: 0, loop: false }, () => { this.voice = null; });
  }
  stop(): void { this.voice?.stop(); this.voice = null; }
  close(): void {
    this.stop();
    this.out?.close();
    void this.ctx?.close().catch(() => { /* closed */ });
    this.ctx = null; this.out = null;
  }
}

let explorerPreview: Preview | null = null;
/** Plays a sound text in the IDE (Play in the Project Explorer), one at a time; false when it cannot be played. */
export function previewSound(text: string): boolean {
  const s = renderSound(text).samples;
  if (!s) return false;
  (explorerPreview ??= new Preview()).play(s);
  return true;
}

/** Draws `samples` as a waveform (the loudest point of each column). */
function drawWave(canvas: HTMLCanvasElement, samples: Float32Array | null): void {
  const g = canvas.getContext?.('2d');
  if (!g) return;
  const { width: w, height: hgt } = canvas;
  g.fillStyle = '#000000'; g.fillRect(0, 0, w, hgt);
  g.strokeStyle = '#004000'; g.beginPath(); g.moveTo(0, hgt / 2); g.lineTo(w, hgt / 2); g.stroke();
  if (!samples?.length) return;
  g.strokeStyle = '#00ff00'; g.beginPath();
  const per = samples.length / w;
  for (let x = 0; x < w; x++) {
    let lo = 0, hi = 0;
    for (let i = Math.floor(x * per), end = Math.min(samples.length, Math.floor((x + 1) * per) + 1); i < end; i++) {
      if (samples[i] < lo) lo = samples[i];
      if (samples[i] > hi) hi = samples[i];
    }
    g.moveTo(x + 0.5, hgt / 2 - hi * hgt / 2); g.lineTo(x + 0.5, hgt / 2 - lo * hgt / 2 + 1);
  }
  g.stroke();
}

/** Writes bytes to a file through the backend's file system. */
async function writeFile(backend: Backend, path: string, bytes: Uint8Array): Promise<void> {
  const fs = backend as unknown as FileSystemApi;
  const { id } = await fs.fioOpen(path, 'output', '');
  try { await fs.fioWrite(id, 0, bytes); } finally { await fs.fioClose(id); }
}

/** What the designer edits, when it is not a Sounds property: the project's sounds open on `select`, with their own name rule. */
export interface SoundsDesignerOptions {
  title?: string;
  /** The sound to start on (its name). */
  select?: string;
  /** A further problem with the names when OK is pressed (the project's rule: names shared with sprites). */
  nameProblem?: (items: readonly Item[]) => string | null;
  /** Copy to project: copies the selected sound to the project's sounds; returns what to say. */
  copyToProject?: (item: Item) => string;
  /** The project's sounds, which a SoundFX's Sounds line may play ("hit|@boom"); none: "@name" is refused (the project's own list). */
  projectSounds?: Readonly<Record<string, string>>;
  /** Commands that go with OK in the same undo step (the copies to the project). */
  extra?: () => Command[];
}

export async function editSounds(env: Pick<CustomEditorEnv, 'doc' | 'backend' | 'value' | 'apply'>, o: SoundsDesignerOptions = {}): Promise<void> {
  const { doc, backend } = env;
  const oldLines = Array.isArray(env.value) ? env.value.map(String) : [];
  const items: Item[] = itemsOf(oldLines);
  const start = o.select ? items.findIndex(i => i.name.toLowerCase() === o.select!.toLowerCase()) : -1;
  let sel = start >= 0 ? start : items.length ? 0 : -1;
  /** The sound a recipe plays: a project sound ("@boom") put in for its name. */
  const textOf = (recipe: string): string => { const n = soundRef(recipe); return n === null ? recipe : namedSound(o.projectSounds, n) ?? recipe; };
  /** checkSound, with "@name" right when the project has that sound. */
  const check = (recipe: string): SoundCheck => {
    const n = soundRef(recipe);
    if (n === null || !o.projectSounds) return checkSound(recipe);
    return namedSound(o.projectSounds, n) === undefined ? { ok: false, errors: [unknownSoundText(o.projectSounds, n)], warnings: [] } : { ok: true, errors: [], warnings: [] };
  };
  const preview = new Preview();

  // the list
  const list = h('div', { class: 'sd98-list', tabindex: '0', role: 'listbox', 'aria-label': 'Sounds' });
  const add = h('button', { type: 'button', title: 'Add a sound effect' }, 'Add');
  const addMusic = h('button', { type: 'button', title: 'Add music (a ready-made song to start from)' }, 'Music');
  const remove = h('button', { type: 'button' }, 'Remove');
  const name = h('input', { type: 'text', class: 'sd98-name', 'aria-label': 'Name' });

  // the editor of the selected sound
  const preset = h('select', { 'aria-label': 'Preset' }, ...PRESET_NAMES.map(n => h('option', { value: n, title: PRESETS[n].about }, n)));
  const wave = h('select', { 'aria-label': 'Wave' }, ...WAVES.map(w => h('option', { value: w }, w)));
  const recipe = h('input', { type: 'text', class: 'sd98-recipe', 'aria-label': 'Recipe', spellcheck: false });
  const message = h('div', { class: 'sd98-message', role: 'status' });
  const sliders = SLIDERS.map(d => {
    const input = h('input', { type: 'range', min: '0', max: String(STEPS), step: '1', 'aria-label': d.label });
    const value = h('span', { class: 'sd98-value' });
    return { d, input, value, el: h('label', { class: 'sd98-slider' }, h('span', {}, d.label), input, value) };
  });
  const canvas = h('canvas', { class: 'sd98-wave', width: '300', height: '60' }) as HTMLCanvasElement;
  const play = h('button', { type: 'button', title: 'Play the sound (Space in the list)' }, 'Play');
  const randomize = h('button', { type: 'button', title: 'A random preset with random settings' }, 'Randomize');
  const mutate = h('button', { type: 'button', title: 'Change the settings a little' }, 'Mutate');
  const stop = h('button', { type: 'button', title: 'Stop playing' }, 'Stop');
  const exportWav = h('button', { type: 'button' }, 'Export WAV...');
  // music: the notes, or a ready-made song
  const songSel = h('select', { 'aria-label': 'Song' }, h('option', { value: '' }, '(own notes)'),
    ...SONG_NAMES.map(n => h('option', { value: n, title: SONGS[n].about }, n))) as HTMLSelectElement;
  const notesBox = h('textarea', { class: 'sd98-notes', rows: '6', spellcheck: false, 'aria-label': 'Notes',
    title: 'T tempo, O octave, < >, L length, V volume, W wave, A-G notes (# sharp, - flat), R rest, MS/MN/ML, | bar lines, & another voice at the same time (melody & bass & drums)' }) as HTMLTextAreaElement;
  const soundPanel = h('div', { class: 'sd98-panel' });
  const musicPanel = h('div', { class: 'sd98-panel', hidden: true },
    h('div', { class: 'sd98-row' }, h('label', { title: 'Pick a ready-made song, or (own notes) to write or change the notes' }, 'Song: ', songSel)),
    h('label', { class: 'sd98-col' }, 'Notes:', notesBox));

  // Describe with AI
  const describe = h('textarea', { class: 'sd98-describe', rows: '3', 'aria-label': 'Describe the sound' }) as unknown as HTMLInputElement;
  const ask = h('button', { type: 'button' }, 'Ask AI');
  const askChoice = loadAskChoice();
  const kindSel = h('select', { 'aria-label': 'Make' }, h('option', { value: 'sound' }, 'Sound effect'), h('option', { value: 'music' }, 'Music')) as HTMLSelectElement;
  const effortSel = h('select', { 'aria-label': 'Effort' }, ...EFFORT_LEVELS.map(e => h('option', { value: e, title: SOUND_EFFORT_HINTS[e] }, EFFORT_LABELS[e]))) as HTMLSelectElement;
  kindSel.value = askChoice.kind; effortSel.value = askChoice.effort;
  const askNote = h('div', { class: 'sd98-ai-note' });
  const showAskNote = () => {
    const e = effortSel.value as EffortLevel;
    describe.placeholder = kindSel.value === 'music' ? 'calm forest music for a puzzle level' : 'a heavy metal door slamming';
    askNote.textContent = `${SOUND_EFFORT_HINTS[e]} ${SOUND_EFFORT[e].variants} ideas.`;
  };
  for (const el of [kindSel, effortSel]) el.addEventListener('change', () => { saveAskChoice({ kind: kindSel.value as AskKind, effort: effortSel.value as EffortLevel }); showAskNote(); });
  showAskNote();
  // while the AI works: a moving bar, live numbers (waitStats.ts) and what it writes
  const busy = h('div', { class: 'sd98-busy', hidden: true }, h('div', {}));
  const panel = statsPanel();
  const streamBox = h('div', { class: 'sd98-stream', 'aria-readonly': 'true' });
  const live = h('div', { class: 'sd98-live', hidden: true }, busy, panel.el,
    h('details', { class: 'sd98-stream-row' }, h('summary', {}, 'What the AI writes'), streamBox));
  const aiStatus = h('div', { class: 'sd98-ai-status', role: 'status', 'aria-live': 'polite' });
  const ideas = h('div', { class: 'sd98-ideas' });
  let asking: AbortController | null = null;

  const current = (): Item | undefined => items[sel];
  /** The selected sound's spec, or null when its recipe is wrong. */
  const specOf = (): SoundSpec | null => (current() ? parseRecipe(current()!.recipe).spec : null);
  /** The recipe's explicit seed, kept when sliders rewrite it. */
  const seedOf = (text: string): number | undefined => {
    const m = /(?:^|[:,;])\s*seed\s*=\s*(\d+)/i.exec(text);
    return m ? Number(m[1]) : undefined;
  };

  const renderList = () => {
    list.replaceChildren(...items.map((it, i) => h('div', { class: `sd98-item${i === sel ? ' sel' : ''}`, role: 'option', 'aria-selected': String(i === sel),
      onclick: () => { sel = i; show(); }, ondblclick: () => playCurrent() }, it.name || '(no name)')));
  };
  /** Shows the selected sound in every field (`keepText`: the recipe box is being typed in). */
  const show = (keepText = false) => {
    renderList();
    const it = current();
    const music = !!it && isMusic(it.recipe);
    for (const el of [name, recipe, play, exportWav, remove]) (el as HTMLInputElement).disabled = !it;
    for (const el of [preset, wave, randomize, mutate, ...sliders.map(s => s.input)]) (el as HTMLInputElement).disabled = !it || music;   // music: notes only
    soundPanel.hidden = music; musicPanel.hidden = !music;
    if (!it) { name.value = ''; recipe.value = ''; message.textContent = 'Add a sound or music to start.'; drawWave(canvas, null); return; }
    name.value = it.name;
    if (!keepText) { recipe.value = it.recipe; notesBox.value = it.recipe; }
    // a line that plays a project sound ("hit|@boom"): it is changed in Tools > Sound Designer, not here
    const ref = o.projectSounds ? soundRef(it.recipe) : null;
    if (ref !== null) {
      for (const el of [preset, wave, randomize, mutate, ...sliders.map(s => s.input)]) (el as HTMLInputElement).disabled = true;
      const c = check(it.recipe);
      message.textContent = c.ok ? `Plays the project's ${isMusic(textOf(it.recipe)) ? 'music' : 'sound'} @${ref}: change it in Tools > Sound Designer.` : c.errors[0];
      message.classList.toggle('sd98-error', !c.ok);
      drawWave(canvas, c.ok ? renderSound(textOf(it.recipe), 8000).samples : null);
      return;
    }
    if (music) {
      const c = check(it.recipe);
      const song = isSong(it.recipe) ? it.recipe.replace(/^\s*song\s*:\s*/i, '').trim().toLowerCase() : '';
      songSel.value = SONGS[song] ? song : '';
      // a ready-made song shows its notes, read-only: (own notes) makes them the item's own to change
      notesBox.readOnly = !!SONGS[song];
      if (SONGS[song] && !keepText) notesBox.value = `notes:${SONGS[song].notes}`;
      const r = c.ok ? renderSound(textOf(it.recipe), 8000).samples : null;
      const secs = r ? ` ${(r.length / 8000).toFixed(1)} s.` : '';
      message.textContent = c.ok ? (c.warnings.join(' ') || (song ? `The song "${song}": pick (own notes) to change its notes.` : 'Music: edit the notes below.')) + secs : c.errors[0];
      message.classList.toggle('sd98-error', !c.ok);
      drawWave(canvas, r);
      return;
    }
    const r = parseRecipe(it.recipe);
    message.textContent = r.spec ? r.warnings.join(' ') : r.errors[0];
    message.classList.toggle('sd98-error', !r.spec);
    if (!r.spec) return;
    const p = recipePreset(it.recipe) || 'tone';
    preset.value = p;
    wave.value = r.spec.wave;
    for (const s of sliders) {
      s.input.disabled = PRESETS[p].notes !== undefined && TUNE_UNSUPPORTED.has(s.d.key);
      const v = sliderValue(s.d, r.spec, p);
      s.input.value = String(toPos(s.d, v));
      s.value.textContent = String(Number(v.toPrecision(3)));
    }
    drawWave(canvas, renderSound(textOf(it.recipe), 8000).samples);
  };
  /** Sets the selected sound's recipe from a spec (the sliders, Wave, Mutate). */
  const setSpec = (spec: SoundSpec) => {
    const it = current();
    if (!it) return;
    it.recipe = specRecipe(preset.value, spec, seedOf(it.recipe));
    show();
  };
  const playCurrent = () => {
    const it = current();
    const s = it ? renderSound(textOf(it.recipe), SAMPLE_RATE).samples : null;
    if (s) preview.play(s);
  };

  list.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!items.length) return; sel = Math.max(0, Math.min(items.length - 1, sel + (e.key === 'ArrowDown' ? 1 : -1))); show(); }
    else if (e.key === ' ') { e.preventDefault(); playCurrent(); }
  });
  addMusic.addEventListener('click', () => {
    items.splice(sel + 1, 0, { name: freeName(items, 'music'), recipe: 'song:arcade' });
    sel++;
    show();
    name.focus(); name.select();
  });
  songSel.addEventListener('change', () => {
    const it = current();
    if (!it) return;
    // a song: its name; (own notes): the notes of the song it was, to change
    if (songSel.value) it.recipe = `song:${songSel.value}`;
    else if (isSong(it.recipe)) it.recipe = `notes:${songNotes(it.recipe).notes ?? 'T120 L8 CDEC'}`;
    show();
    if (!songSel.value) notesBox.focus();
  });
  notesBox.addEventListener('input', () => { const it = current(); if (it) { it.recipe = notesBox.value.trim(); show(true); } });
  notesBox.addEventListener('keydown', e => e.stopPropagation());   // Enter is a new line, not OK
  stop.addEventListener('click', () => preview.stop());
  add.addEventListener('click', () => {
    items.splice(sel + 1, 0, { name: freeName(items, 'sound'), recipe: 'coin' });
    sel++;
    show();
    name.focus(); name.select();
  });
  remove.addEventListener('click', () => { if (sel < 0) return; items.splice(sel, 1); sel = Math.min(sel, items.length - 1); show(); });
  name.addEventListener('input', () => {
    const it = current();
    if (!it) return;
    it.name = name.value.trim();
    const row = list.children[sel];
    if (row) row.textContent = it.name || '(no name)';
  });
  preset.addEventListener('change', () => { const it = current(); if (it) { it.recipe = preset.value; show(); playCurrent(); } });
  wave.addEventListener('change', () => { const s = specOf(); if (s) { setSpec({ ...s, wave: wave.value as Wave }); playCurrent(); } });
  recipe.addEventListener('input', () => { const it = current(); if (it) { it.recipe = recipe.value.trim(); show(true); } });
  for (const s of sliders) {
    s.input.addEventListener('input', () => { const spec = specOf(); if (spec) setSpec(withSlider(s.d, spec, preset.value, fromPos(s.d, Number(s.input.value)))); });
    s.input.addEventListener('change', playCurrent);
  }
  play.addEventListener('click', playCurrent);
  randomize.addEventListener('click', () => { const it = current(); if (it) { it.recipe = randomRecipe(); show(); playCurrent(); } });
  mutate.addEventListener('click', () => { const s = specOf(); if (s) { setSpec(mutateSpec(s)); playCurrent(); } });
  exportWav.addEventListener('click', () => { void (async () => {
    const it = current();
    const samples = it ? renderSound(textOf(it.recipe)).samples : null;
    if (!it || !samples) return;
    try {
      const path = await backend.showSaveDialog([{ name: 'WAV sound', extensions: ['wav'] }], 'Export WAV', '', `${it.name || 'sound'}.wav`);
      if (!path) return;
      await writeFile(backend, path, encodeWav(samples));
      message.textContent = `Saved ${path}.`;
    } catch (e) { message.textContent = `Could not save the file: ${e instanceof Error ? e.message : String(e)}`; }
  })(); });

  const showIdeas = (found: SoundIdea[]) => {
    ideas.replaceChildren(...found.map(idea => {
      const playIdea = h('button', { type: 'button' }, 'Play');
      const use = h('button', { type: 'button', title: 'Add it to the list' }, 'Use');
      playIdea.addEventListener('click', () => { const s = renderSound(idea.recipe).samples; if (s) preview.play(s); });
      use.addEventListener('click', () => {
        items.splice(sel + 1, 0, { name: freeName(items, idea.name), recipe: idea.recipe });
        sel++;
        show();
      });
      return h('div', { class: 'sd98-idea' }, h('span', { class: 'sd98-idea-name' }, idea.name), h('code', { title: idea.recipe }, idea.recipe), playIdea, use);
    }));
  };
  ask.addEventListener('click', () => { void (async () => {
    if (asking) { asking.abort(); return; }
    const text = describe.value.trim();
    const music = kindSel.value === 'music';
    if (!text) { aiStatus.textContent = `Describe the ${music ? 'music' : 'sound'} first.`; describe.focus(); return; }
    const settings = await loadAiSettings(backend);
    if (!settings.model.trim()) { aiStatus.textContent = 'Set up the AI first: Help > Get Started with AI.'; return; }
    const ctrl = new AbortController();
    asking = ctrl;
    ask.textContent = 'Stop';
    const effort = effortSel.value as EffortLevel;
    const profile = SOUND_EFFORT[effort];
    aiStatus.textContent = `Asking ${settings.model} (${music ? 'music' : 'sound effect'}, ${EFFORT_LABELS[effort]})...`;
    sessionLog.write('Sound Designer', `${music ? 'Music' : 'Sound effect'} request, ${settings.model} at ${settings.baseUrl}, Effort ${effort}: ${text}`);
    ideas.replaceChildren();
    // the live numbers: a fresh count for each request (the repair round and the retry start again), the text goes on in one box
    const log = new StreamLog();
    log.attach(streamBox);
    let stats = new StreamStats(Date.now());
    const tune: SmallTune = {
      ...(soundThinking(profile, music) ? { thinking: soundThinking(profile, music) } : {}), maxTokens: profile.maxTokens,
      onDelta: (kind, t) => { log.add(kind, t); stats.add(kind, Date.now(), t); },
      onUsage: u => { stats.usage = u; },
    };
    const info = { baseUrl: settings.baseUrl, maxTokens: smallBudget(settings, tune) };
    let ping: number | null | undefined;
    void pingOnce(`${settings.baseUrl.trim()}|${settings.model.trim()}`, () => backend.aiListModels(settings.baseUrl, settings.apiKey)).then(ms => { ping = ms; }, () => {});
    let ended: { now: string; answer: string } | null = null;
    const refresh = () => {
      const rows = stats.lines(Date.now(), info, ping, ended ? null : answerProgress(log.answer()));
      panel.update(ended ? rows.flatMap(r => r[0] === 'Now:' ? [r, ['Answer:', ended!.answer] as [string, string]] : [r])
        .map(r => (r[0] === 'Now:' ? ['Now:', ended!.now] : r)) : rows);
    };
    live.hidden = false; busy.hidden = false;
    refresh();
    const ticker = setInterval(refresh, 250);
    const again = (line: string) => { refresh(); log.separator(line); stats = new StreamStats(Date.now()); };
    const t0 = Date.now();
    let tokens = 0;
    // each request in the log: its time and tokens (thinking and answer), so a cut-off or a repair round shows what it cost
    let rounds = 0;
    const count = (why: string) => {
      const used = stats.usage?.completionTokens ?? stats.thinking + stats.answer;
      tokens += used;
      sessionLog.write('Sound Designer', `Request ${++rounds} ${why}: ${((Date.now() - stats.t0) / 1000).toFixed(1)} s, ${used.toLocaleString('en-US')} tokens (~${stats.thinking.toLocaleString('en-US')} thinking, ~${stats.answer.toLocaleString('en-US')} answer)`);
    };
    const retry = () => { aiStatus.textContent = 'The AI thought too long; asking it to answer at once...'; count('was cut off (thought too long); asking again at the server\'s default thinking'); again('--- Asking again without long thinking ---'); };
    try {
      // the selected item's name is a hint for the names when it is the same kind
      const it = current();
      const hint = it && isMusic(it.recipe) === music ? it.name : undefined;
      const first = (music ? buildMusicRequest : buildSoundRequest)(text, profile.variants, hint, effort);
      let reply = await askSmall(backend, settings, first, ctrl.signal, retry, tune);
      let got = parseSoundReply(reply);
      if (!got.sounds.length && got.problems.length) {
        aiStatus.textContent = `Fixing the answer: ${got.problems[0]}`;
        count(`gave nothing usable (${got.problems.join(' ')}); asking for a fix`); again('--- Fixing the answer ---');
        reply = await askSmall(backend, settings, repairSoundRequest(first, reply, got.problems), ctrl.signal, retry, tune);
        got = parseSoundReply(reply);
      }
      count('answered');
      showIdeas(got.sounds);
      const n = got.sounds.length;
      ended = { now: 'Done', answer: n ? `${n} ${n === 1 ? 'idea' : 'ideas'}` : 'nothing usable' };
      const took = `${((Date.now() - t0) / 1000).toFixed(1)} s, ${tokens.toLocaleString('en-US')} tokens`;
      sessionLog.write('Sound Designer', [n ? `${n} ideas (${took}):` : `Nothing usable (${took}):`, ...soundLogLines(got.sounds, got.problems)].join('\n'));
      aiStatus.textContent = n ? `${n} ${n === 1 ? 'idea' : 'ideas'} (${took}): Play to listen, Use to add one.`
        : `Nothing usable (${took}): ${got.problems[0] ?? 'empty answer'}`;
    } catch (e) {
      const m = e instanceof Error ? e.message : String(e);
      const stopped = ctrl.signal.aborted || m === 'cancelled';
      ended = { now: stopped ? 'Stopped' : 'Failed', answer: '-' };
      aiStatus.textContent = stopped ? 'Stopped.' : `The AI request failed: ${m}`;
      sessionLog.write('Sound Designer', stopped ? 'Stopped' : `Failed: ${m}`);
    } finally {
      clearInterval(ticker);
      refresh();
      log.detach();
      busy.hidden = true;
      asking = null; ask.textContent = 'Ask AI';
    }
  })(); });
  describe.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); e.stopPropagation(); ask.click(); } });

  // a SoundFX's sounds: the selected one can go to the project's sounds (Project Explorer, "@name")
  const copyToProject = o.copyToProject;
  const copyBtn = copyToProject ? h('button', { type: 'button', title: 'Copy the sound to the project\'s sounds, to play as "@name" from any form' }, 'Copy to project') : null;
  copyBtn?.addEventListener('click', () => {
    const it = current();
    if (!it) return;
    const r = check(it.recipe);
    message.textContent = r.ok ? copyToProject!({ name: it.name, recipe: textOf(it.recipe) }) : `Fix the sound first: ${r.errors[0]}`;
  });

  show();
  // three columns: the sounds, the selected one, and the AI
  const content = h('div', { class: 'sd98' },
    h('div', { class: 'sd98-left' }, list, h('div', { class: 'sd98-btns' }, add, addMusic, remove), h('label', { class: 'sd98-row' }, 'Name:', name)),
    h('div', { class: 'sd98-right' }, soundPanel, musicPanel, message, canvas,
      h('div', { class: 'sd98-btns sd98-wrap' }, play, stop, randomize, mutate, exportWav, ...(copyBtn ? [copyBtn] : []))),
    h('fieldset', { class: 'sd98-ai' }, h('legend', {}, 'Describe with AI'),
      h('div', { class: 'sd98-row' }, h('label', { title: 'What the AI makes' }, 'Make: ', kindSel), h('label', { title: 'How hard the AI works on it' }, 'Effort: ', effortSel)),
      describe, h('div', { class: 'sd98-row sd98-end' }, ask), askNote, aiStatus, ideas, live));
  soundPanel.append(
    h('div', { class: 'sd98-row' }, h('label', {}, 'Preset: ', preset), h('label', {}, 'Wave: ', wave)),
    h('label', { class: 'sd98-row' }, 'Recipe:', recipe),
    h('div', { class: 'sd98-sliders' }, ...sliders.map(s => s.el)));

  try {
    for (;;) {
      const r = await showDialog98(doc, { title: o.title ?? 'Property Pages - Sounds', content, placeKey: 'soundDesigner', buttons: [
        { label: 'OK', value: 'ok', default: true }, { label: 'Cancel', value: 'cancel', cancel: true }] });
      if (r !== 'ok') return;
      const problem = listProblem(items, check) ?? o.nameProblem?.(items) ?? null;
      if (problem) { await messageBox98(doc, { prompt: problem, title: 'VibeBasic', buttons: VB_OK_EXCL }); continue; }
      break;
    }
  } finally {
    (asking as AbortController | null)?.abort();   // a request still running when the dialog closes
    preview.close();
  }
  const lines = items.map(i => `${i.name.trim()}|${i.recipe.trim()}`);
  const extra = o.extra?.() ?? [];
  if (extra.length) env.apply(lines, extra);
  else if (JSON.stringify(lines) !== JSON.stringify(oldLines)) env.apply(lines);
}
