# Sprite Generator Implementation Plan

**Goal:** Pixel-art sprites that a local AI (and the user) can make without any picture files, in the same spirit as SoundFX: the AI writes a short **sprite recipe** in a GameView look string, and VibeBasic draws the pixels. It also comes with a sprite designer, and a PNG export so a sprite can be used in a PictureBox or Image too.

**Core idea:** The AI never draws pixels with code. It writes `"sprite:alien:color=green,seed=3"`: it picks a word from a list and changes a few named tweaks. A deterministic generator turns this into a small sprite sheet. Someone who wants a shape of their own can write a small character grid, `pixels:...`, with a palette. Everything the AI writes is checked, so a wrong recipe gives a clear message instead of a sprite showing the recipe as text.

**Tech stack:** TypeScript, Vitest. No new dependencies: a small PNG encoder (stored deflate blocks, CRC32, Adler-32) like `src/audio/wav.ts`.

---

## Decisions

| Question | Decision | Why |
|---|---|---|
| Control or look string? | A new kind of **GameView look**: `sprite:` and `pixels:`. No new control. | Chosen by the user. The AI already writes looks in `AddSprite`, so it needs only a few new words. The existing look check and repair loop cover it. |
| How are sprites made? | About 20 **presets** made from seeded, mirrored templates, plus a **`pixels:` grid** with a palette. | Chosen by the user. Presets suit small models; the grid gives full control. |
| Deterministic? | Yes: same recipe, same pixels. `seed=` picks a variant (default: from the recipe text). | Testable; a sprite the user liked stays the same. Many enemies with `seed=1..5` look related but different. |
| Animation? | Each preset makes a sheet with its frames (walk, fly, flicker, spin). The sprite gets `SetFrames` by itself and starts its idle animation. `Animate "walk"` names a preset's frames; `Animate "0-3", 8` still works. The effects that play once (`explosion`, `spark`) remove themselves when they end, unless the program called `Animate` on them. | One line gives a living sprite, and a small model never has to clean up its explosions. |
| How is it drawn? | The generator gives a PNG data URL at 1 px per pixel. GameView draws it scaled with smoothing off for these images, even when `PixelArt` is False. | Crisp pixels, a small image, and the existing image path (`useImage`, `GameImages`) unchanged. |
| Files? | `Game1.SaveSprite look, path, [Scale]` writes the whole sheet as a PNG; `LoadSprite(look, [Frame], [Scale])` gives one frame as a Picture for `Picture1.Picture`. Scale defaults to the recipe's size. The designer exports PNG and sprite sheets. | Works with other controls and in Make App builds. |
| Original art | The presets are generic shapes made for VibeBasic (ship, slime, knight), never copies of characters from existing games. | Same rule as the Agent figures. |

---

## The recipe language

### Presets: `sprite:preset[:key=value,...]`

Case-insensitive, like sound recipes. Plain words a model tends to write are aliases (`player` → `hero`, `enemy` → `alien`, `monster` → `slime`, `spaceship` → `ship`, `money` → `coin`).

| Group | Presets | Frames |
|---|---|---|
| Characters | `hero`, `knight`, `robot`, `ghost`, `slime`, `alien`, `bat`, `fish` | idle 2, walk / fly / swim 4 |
| Vehicles | `ship`, `ufo`, `car`, `rocket` | flame / lights 2 |
| Items | `coin`, `gem`, `heart`, `key`, `star`, `potion` | spin / shine 4 |
| Scenery | `tree`, `rock`, `cloud`, `brick`, `grass`, `crate` | 1 (`brick` and `grass` tile seamlessly) |
| Effects | `bullet`, `spark`, `explosion` | 1 / 4 / 6 (`explosion` plays once) |

A preset is a template grid (cells: always empty, maybe body, maybe edge, always solid, eye, accent), mirrored left to right (vehicles: top to bottom as well), filled by the seed, then coloured with a light-to-dark ramp of the main colour and given a dark outline. Frames are small changes to the template: legs, wings, a flame, a squash.

### Tweaks

| Key | Meaning | Range |
|---|---|---|
| `color` | main colour (CSS name, `#rgb`, `#rrggbb` or a VB colour number) | |
| `color2` | accent colour (eyes, windows, belt) | |
| `size` | how big each pixel is drawn (the sprite's Width and Height follow) | 1 to 8 (default 2; 3 for items) |
| `seed` | which variant | integer |
| `outline` | outline colour or `none` | |
| `shade` | how strong the light-to-dark ramp is | 0 to 1 |
| `flip` | `x`, `y` or `xy` | |
| `detail` | how much of the "maybe" cells fill: 0 sparse to 1 full | 0 to 1 |
| `speed` | frames per second of its own animation | 0 to 30 |

Numbers may carry units (`3x`, `3px`), and other key names are understood (`colour`, `scale`, `variant`). Out-of-range numbers are clamped with a warning. An unknown preset or key is an error with the closest valid name ("Unknown sprite preset `allien`: did you mean `alien`?").

### Pixel grid: `pixels:rows[:palette][:key=value,...]`

```
"pixels:..rr..|.rRRr.|rRwwRr|.rRRr.|..rr..:r=red,R=darkred,w=white"
```

- Rows are split by `|`; `.` is transparent. Spaces around a row are left out (`..rr.. | .rrrr.` is fine). Every row must have the same length (a short row is an error that names the row, because this is the mistake small models make).
- The palette maps one character to a colour. Without a palette, built-in letters work: `r` red, `g` green, `b` blue, `y` yellow, `w` white, `k` black, `o` orange, `p` purple, `c` cyan, `n` brown, `s` grey, upper case is darker.
- Frames: `||` starts the next frame (each the same size).
- Tweaks: `size`, `outline` (none by default here), `flip`, `speed`.
- At most 64 x 64 pixels and 16 frames.

---

## What VB code sees

```vb
Set p = Game1.AddSprite("hero", "sprite:knight:color=steelblue", 100, 300)
p.Animate "walk"                  ' a preset's frames by name; idle runs by itself
Set e = Game1.AddSprite("alien", "sprite:alien:seed=" & i & ",color=lime", 60 * i, 40)
Set c = Game1.AddSprite("coin", "sprite:coin", 400, 200)   ' spins by itself
Set h = Game1.AddSprite("heart", "pixels:.r.r.|rrrrr|.rrr.|..r..:size=4", 20, 20)
Game1.SaveSprite "sprite:ship:color=cyan", App.Path & "\ship.png"
Set Picture1.Picture = Game1.LoadSprite("sprite:tree:seed=2")
```

`Width` and `Height` are the drawn size (pixels x `size`); `Scale` still works on top.

---

## Tasks

### Task 1: Generator core (pure, no DOM)
**Files:** create `src/sprite/recipe.ts` (parse, aliases, clamp, did-you-mean), `src/sprite/presets.ts` (templates and frame rules), `src/sprite/generate.ts` (recipe → `{ w, h, frames, pixels: Uint32Array, anims }`), `src/sprite/pixels.ts` (the `pixels:` grid), `src/sprite/png.ts` (RGBA → PNG bytes → data URL). Tests in `tests/sprite/`.
- [x] Parser: preset + tweaks, errors with suggestions, warnings for clamping; uses `closest` from `src/audio/recipe.ts`. Colours without a browser: `src/sprite/colors.ts` has the CSS names.
- [x] Every preset makes a sheet: no empty frame, not one solid block, inside 64 x 64, outline closed (only outline pixels touch the frame's edge).
- [x] Same recipe twice gives identical pixels; `seed` changes the shape, `color` only the colours. The default seed is 1 (not a hash of the text), so adding `color=` keeps the shape.
- [x] `pixels:` errors: uneven rows, unknown palette letter, bad palette colour, too big, frames of different sizes, preset-only settings.
- [x] PNG checked: the signature, IHDR, every CRC, and the pixels read back from the stored blocks with their Adler-32.
- [x] Contact sheet of all 27 presets at seeds 1 to 8 with every frame, judged by eye: slime eyes and explosion smoke were redone after the first look.

### Task 2: In GameView
**Files:** `src/model/game.ts` (`parseLook` gives `kind: image` with `recipe` set; `lookProblem` runs the recipe parser), `src/run/objects/gameControl.ts` (generated images cached per recipe, frames and the idle animation set at once, named animations in `Animate`, `SaveSprite`, `LoadSprite`), `src/controls/gameView.ts` (smoothing off for generated images), `src/ide/intellisense/catalog/controls.ts`.
- [x] Sprites with the same recipe share one image: a cache of generated sheets per run (`spriteOf`, 128 recipes) and one GameImages entry per sheet; no `imageSize` round trip.
- [x] A bad recipe at run time raises VB error 5 with the did-you-mean text, so Run, Test and Fix with AI sees it. The AI answer check (`gameCheck.ts`) reports wrong recipe literals through `lookProblem`.
- [x] `Animate "walk"` on a sprite without that animation: error 5 naming the animations it has.
- [x] Sharp pixels: frame flag `FLAG.pixel` turns smoothing off for that sprite only, whatever `PixelArt` says.
- [x] `SaveSprite` writes through the session's `saveBytes` like `SaveWav`; `LoadSprite` returns a `PictureObject` with a PNG data URL (a test sets it on a PictureBox from VB code).
- [x] Checked in the browser pane with the GameView demo (`dev/game.html`): 59 FPS, only palette colours in the drawn ship (no smoothing), the explosion plays and removes itself.
- [ ] Not checked yet: a Make App build on Windows, and SaveSprite to a real file in the Tauri app.

### Task 3: Sprite designer
**Files:** `src/ide/spriteDesigner.ts` (+ css), opened from Tools > Sprite Designer... and from the code window's menu (Edit Sprite...: edits the string at the cursor, or inserts one; without a code window OK copies the look). No Sprites tab: looks live in code, not in properties.
- [x] Preset picker, colour pickers, seed with a "next" button, size, detail, shade; the recipe text box kept in sync both ways; the animation played large.
- [x] **Variants:** a 4 x 4 grid of seeds to pick from (the quickest way to a good enemy).
- [x] **Pixel editor** for `pixels:` looks: a grid with a palette, pencil, fill, mirror, frames; it writes the `pixels:` text. "Convert to pixels" turns a preset into an editable grid.
- [x] Copy look (to paste in code), Export PNG / sprite sheet.
- [x] **Describe with AI:** "a small purple bat with big eyes" → 3 recipes to choose from (presets first; a `pixels:` grid only when no preset fits). A tiny prompt, as `soundPrompt.ts`.
- Done: variants are 2 rows of 8 with More; the look text is the one source of truth; Describe with AI is tested with a mocked server only, not a live model yet.

### Task 4: AI integration
**Files:** `src/ai/context.ts` (a few lines in `GAME_NOTES`, or `SPRITE_NOTES` sent with GameView projects if the budget test needs it), `src/ai/gameCheck.ts`, `src/ai/wizardPlan.ts`, `src/ai/wizardDialog.ts`, `src/ai/askDialog.ts`, new `src/ai/spritePrompt.ts`.
- [x] Notes: the preset list, the tweak table in short form, the `pixels:` rule (same length rows), and the game example uses `sprite:` looks instead of plain boxes.
- [x] Wizard: an option **"Pixel-art sprites"** (on by default for games): "Give every sprite a `sprite:` look from the preset list". Ask AI: a checkbox the same way.
- [x] Answer checks: string literals that are looks go through the recipe parser (already done for looks by `gameCheck.ts`); errors go to the repair loop.
- [x] Budget: the system prompt for projects without GameView does not grow.
- Done: `src/ai/spriteNotes.ts` (SPRITE_NOTES inside GAME_NOTES, SPRITE_INSTRUCTION); the example game uses sprite:hero (walk/idle), sprite:coin and sprite:spark.
  The wizard ticks "Pixel-art sprites" for a game like "Sound effects"; Ask AI has "Pixel-art sprites (GameView)" (off in code without a GameView).
  Either one sends the GameView notes even before a form has a GameView (RequestOptions.game). shade and detail are left out of the notes (budget).
  Not checked yet: a live model's answers with the sprite notes.

### Task 5: Docs and examples
- [x] README: sprite looks in the GameView section and the AI section; a screenshot of the sprite designer.
- [x] The GameView demo (`src/dev/gameDemo.ts`) uses sprite looks: a ship, rocks, grass tiles, stars and an explosion.
- [x] The space shooter wizard example uses sprite looks.
- [x] CHANGELOG entry.
- Done: README (GameView controls line, AI section, sprite designer screenshot, a new GameView screenshot of the pixel-art demo, now captioned Rock Dodge), three CHANGELOG entries, and the space shooter example in pixel art (it ticks Sound effects and Pixel-art sprites).

---

## Review focus
1. A recipe a 7B model is likely to get slightly wrong (`Allien`, `size=3x`, `colour=Green`, a `pixels:` row one character short) gives an error that names the fix.
2. Generated sprites look good enough to keep: judge every preset at seeds 1 to 8 on a contact sheet before Task 2.
3. Hundreds of sprites with a few recipes: one image per recipe, no stutter.
4. No preset looks like a character from an existing game.

## Order
Task 1 first (with the contact sheet), then 2, which gives a usable feature. 3 and 4 can run side by side after 2. 5 last.
