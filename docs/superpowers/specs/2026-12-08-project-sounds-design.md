# Project sounds and music, like project sprites

Date: 2026-12-08. Approach A (chosen by the user): sounds and music become project assets the way sprites are.

## Why

Sprites made in the Sprite Designer are project assets: they show in the Project Explorer, code uses them as `"@player"`, and
every AI request gets the list, so the AI uses them. Sounds and music are not: they hide in one SoundFX control's Sounds
property, have no place in the Explorer, and the AI never gets a list of them (it sees them only in the current form's
description, joined with `|` so names and recipes run together, and not at all from a module or another form). Nothing tells the
AI to use the sounds that exist; it makes new ones. The user wants what they make (sprites, sounds, music) to be easy to find
and to be used by the AI.

## Approaches

- **A, project assets like sprites (chosen):** one model for everything made; builds on what works for sprites.
- B, AI context only (a clear list of every SoundFX's sounds): little work, but the sounds stay hard to find.
- C, an asset panel with thumbnails, play buttons, drag into code and `@` completion: the nicest, but largest, and needs A
  underneath. Can come later.

## Design

- **Storage:** `Project.sounds?: Record<string, string>`: name -> sound text (a recipe such as `explosion:length=1`, `notes:...`
  or `song:rock`). A text that is music (`isMusic`) is music, everything else a sound. Saved in the project file and checked when
  read, like sprites (`validSprites`). Names follow the sprite rule (a letter, then letters, digits and _, at most 40) and are
  not case-sensitive. **One name space with sprites:** a sound cannot take a sprite's name or the other way round, so `@name`
  always means one thing (in Ask AI too).
- **Code:** `"@name"` works wherever a SoundFX takes a sound: `Sfx1.Play "@boom"`, `Sfx1.PlayLoop "@alarm"`,
  `Sfx1.PlayNotes "@theme", 40, True`, `Sfx1.Define "zap", "@boom"`, `Sfx1.SaveWav "@boom", ...`, and in a Sounds line
  (`boom|@boom`). The run session gives the SoundFX the project's sounds (as it gives `spriteLook`). An unknown `@name` is
  run-time error 5 that names the nearest project sound and the list. Changing the sound in the designer changes it everywhere,
  without touching code.
- **Project Explorer:** folders **Sounds** and **Music** after Sprites, rows `@name`, a tooltip with how to use it
  (`Sfx1.Play "@boom"` / `Sfx1.PlayNotes "@theme", 40, True`). Double-click opens the Sound Designer on that sound. Right-click:
  Play, Open in Sound Designer, Use in Ask AI..., Rename, Delete (what sprite rows offer, plus Play).
- **Making them:** Tools > Sound Designer edits the project's sounds and music (the designer the Sounds property opens, with the
  project's list instead of one control's): new sound, new music, presets, songs, Describe with AI, Export WAV. Saving is one undo
  step. The designer opened from a SoundFX's Sounds gets **Copy to project** for the selected sound, so old projects can move
  their sounds over. Renaming in the designer or the Explorer does not rewrite code (as for sprites); the Explorer warns when the
  old name is used in code.
- **AI:**
  - Every request with a project context gets "Project sounds" and "Project music" sections when the project has any: one line
    each, `- @boom: explosion:length=1`; music as `- @theme: music, 3 voices, 8 s, loops` (the song name for `song:`), not its
    notes. With the rule: play them with `Sfx1.Play "@name"` / `Sfx1.PlayNotes "@name", 40, True`; use them when they fit what
    is needed instead of making new ones; when the request names one (`@name`), use exactly it; never copy their recipe or notes.
  - The SoundFX notes go with a request when the project has project sounds (so the AI adds a SoundFX to play them), and when
    the request names a project sound.
  - The sound checks flag an unknown `@name` with the nearest one, so the repair round fixes it.
  - The sprite instruction gets the same rule for sprites: use the project's sprites when they fit, before making new looks.
  - "Use in Ask AI..." opens Ask AI with `Play @boom when ` (music: `Play @theme as background music`).
  - The form description lists a SoundFX's Sounds one per line (`boom = explosion:length=1`), so names and recipes no longer run
    together.

## Non-goals

- The AI does not create project sounds itself; new sounds it makes still go in a SoundFX's Sounds list (the designer can copy
  them to the project).
- Old Sounds lists are not moved automatically.
- Pictures (`Project.assets`) and the asset panel (C) are out of scope.

## Left to the builder

The Explorer icons, the order of the context menu, how the designer shows which list it edits, and the exact wording of texts.
