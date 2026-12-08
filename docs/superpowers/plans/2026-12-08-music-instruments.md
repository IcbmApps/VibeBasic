# Real instruments and drums for VibeBasic music

Date: 2026-12-08. Approach A (approved): better synthesis, no samples.

## Why

The user: the music sounds too thin; they want real instruments and drums. Today every voice of the note language
(`src/audio/notes.ts`) is one bare wave (square, saw, triangle, sine, noise) with a fixed envelope, and drums are noise blips,
so even "rock music for an action game" comes out as chiptune.

## Design

- **Instruments** (`src/audio/instruments.ts`, pure and deterministic like `synth.ts`): `I name` in a voice picks one.
  piano (additive, inharmonic partials that decay, hammer noise), epiano (FM), organ (drawbars, slight vibrato),
  guitar (Karplus-Strong pluck), distortion (rock guitar: a plucked power chord, root + fifth + octave, overdriven and
  cabinet-filtered), bass (plucked electric bass with a sine under it), synthbass (saw through a closing filter),
  strings (five detuned saws, slow attack, vibrato), pad (soft detuned saws, very slow attack), brass (saws with an opening
  filter and a pitch scoop), lead (square + saw, delayed vibrato), bell (FM, long ring), flute (sine, breath noise, vibrato).
  A note keeps ringing naturally after its length ends (release tail per instrument).
- **Drums**: `Idrums` makes the voice a drum voice. Its letters are hits: K kick, S snare, H closed hi-hat, X open hi-hat,
  C crash, Y ride, Q clap, U high tom, J low tom; R rest; a length and dots as for notes. `+` between hits plays them
  together ("K+H8 H8 S+H8 H8"). Each hit is synthesized (kick: falling sine + click; snare: tone + noise; hats and cymbals:
  high-passed noise and metallic squares; toms: falling sine).
- **Room**: a song that uses an instrument or drums gets a light reverb (Freeverb-style: 4 combs, 2 all-passes) on the mix.
- **Loops**: tails (reverb, ringing notes) would put a gap or a cut into a loop, since a loop repeats the whole buffer.
  `renderSound(text, rate, { loop })` and `renderSong(..., { loop })`: a loop is exactly the song's length, its tail folded back
  onto the start; a one-shot keeps its tail. The SoundFX control renders PlayLoop and looped PlayNotes with `loop: true`
  (cache key includes it).
- **Voices**: up to 8 (`MAX_VOICES`), so melody, chords, bass and two drum voices fit.
- **Backward compatible**: a voice without `I` sounds exactly as before (W waves).
- **Songs**: the ready-made songs use instruments and drums; new songs `rock` (action) and `adventure`.
- **AI**: the music request (`src/ai/soundPrompt.ts`) and the program notes (`src/ai/soundNotes.ts`) teach I, the instruments,
  the drum letters and `+`, with the songs as examples; checks and repair keep working through `parseNotes`.

## Tasks

1. `instruments.ts`: instrument and drum renderers. Tests: every instrument and drum renders finite, non-silent samples
   within [-1, 1]; same input gives the same samples; the kick's energy is low and the hi-hat's high (zero-crossing rate);
   a note's pitch is right (zero crossings of a sine-like instrument); the distortion guitar is louder in harmonics than the
   clean one.
2. `notes.ts`: `I` command (unknown name: error with the nearest name and the list), drum voices with letters and `+`,
   MAX_VOICES 8, Note gets `instrument` / `drum`, `renderSong` uses them, reverb, `loop` folding; `sound.ts` and
   `soundControl.ts` pass `loop`. Tests: parsing, errors, `+` timing, loop length equals the song length, old songs without
   I render as before.
3. Songs: the five songs get instruments and drums; add `rock` and `adventure`. Test: every song parses without warnings.
4. AI: prompt and notes texts; examples. Tests: the music system prompt names the instruments and drum letters.
5. Docs: README and CHANGELOG. Render each song to a WAV for the user to listen to. Full suite, one fresh review, push.
