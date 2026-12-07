# 3D variety: 640 x 480, generated models, a few new low-poly shapes, vary=

Date: 2026-12-07. Status: proposed.

## Why

3D games that a local AI makes in VibeBasic look samey and blocky: every tree, rock and house is the same ready-made model or the
same handful of boxes, because a small model cannot work out dozens of part positions by hand (`DefineModel` needs six numbers a
part). The user wants more variety and a less blocky look, while the games keep their PlayStation 1 character: low-poly, chunky,
affine textures, dither. They also want a sharper picture: 640 x 480 instead of 320 x 240.

## Goals

- New Game3DView controls render at 640 x 480 by default.
- A forest, a village or a herd looks varied with almost no work from the AI: one short look per object, different each time.
- A few new shapes so models need not be built only from boxes: still clearly low-poly.
- Any model can vary a little per object, so twenty soldiers or houses are not identical.
- The AI is told about all of it in a few lines, and VibeBasic's game checks catch wrong generator names and settings.

## Non-goals

- Lathe or extrude parts, meshes from files, smooth (high-poly) shapes, perspective-correct textures.
- Animation of models (walking legs and so on).
- Changing existing projects: a saved Game3DView keeps its ScreenWidth / ScreenHeight (the props are saved in full).

## Anti-goals

- Rounded, smooth, modern-looking models. Curved shapes stay at about 8 to 12 segments; nothing goes above the sphere's present
  detail (12 around).
- A frame rate that drops noticeably at 640 x 480.

## Approaches considered

1. **Generators** (`gen:tree`, `gen:rock` ...): VibeBasic builds a varied model from a few settings and a seed. Most variety, least
   for the AI to write; covers only the kinds we write generators for.
2. **Rounder shapes in the engine**: new primitive shapes and finer curves. Helps every model, but gives no variety by itself.
3. **Profiles (lathe and extrude)**: true custom shapes, but number-heavy again, which is what small models fail at.

Picked (by the user): 1 and 2 together, with a `vary=` setting on all models, and with roundness kept modest (PS1 look). 3 is left
out for now.

## Design

### Resolution

- Game3DView's ScreenWidth / ScreenHeight defaults become 640 x 480 (model/controls.ts), and every text that says 320 x 240 for
  the 3D view says 640 x 480 (the control's comment, the AI's Game3DView notes in ai/context.ts, gameProbe's fallback).
- Before the default changes, measure a typical scene (ground, 30 to 60 objects, fog, a few models) at 640 x 480 in the browser.
  If a frame takes noticeably longer than at 320 x 240 in a way that would drop below about 30 fps on this Mac, find the cost in
  raster3d.ts and fix it before switching; report the numbers either way.
- Screen coordinates (DrawText, the mouse) follow ScreenWidth / ScreenHeight as they do now; nothing else changes.

### New shapes (low-poly)

Four new shapes, usable as object looks ("wedge:2x1x3:gray") and as model parts ("wedge 2 1 3 0 0 0 main"):

- **wedge**: a box whose top slopes from full height at the back to nothing at the front (ramps, roofs, noses, blades). 5 faces.
- **dome**: a half sphere on its flat side (roofs, helmets, shells, bushes), 12 around x 3 rings.
- **capsule**: a cylinder with half spheres at the ends (limbs, bodies, tree branches, pipes), 8 around.
- **bevel**: a box with its edges cut once at 45 degrees (rocks, bodies, furniture): 26 faces, a chunky "rounded" box.

They get new SHAPE numbers (7 to 10), meshes in raster3d.ts, and the same box for collisions and ObjectAt as other shapes. Their
names go into the shape lists the AI and the checks know.

### Generated models: `gen:kind:settings`

A look `"gen:tree"`, `"gen:tree:kind=pine,height=8,seed=3,color=#2f6b2f"` adds an object built by a generator, like a ready-made
model (an invisible root with parts riding on it, one box for collisions). A generator returns the same `Def` that DefineModel
makes, so the run session, the renderer and `size=` / `color=` / `color2=` work as for `model:` looks.

- **Seed**: `seed=n` gives the same model every time; without it each AddObject gets a new random seed, so a loop of AddObject
  "gen:tree" makes a varied forest.
- Generators (first set):
  - `tree`: kind = pine, oak, palm, dead, birch; height.
  - `rock`: kind = boulder, flat, pile, crystal; size.
  - `plant`: kind = bush, grass, flower, mushroom, cactus.
  - `house`: floors, width, depth, roof = gable, flat, hip, dome; chimney, porch, windows (on / off).
  - `creature`: legs (0, 2, 4, 6), size, neck, tail, wings, horns, eyes; for monsters, animals and aliens.
  - `vehicle`: kind = car, truck, cart, buggy, hover; wheels.
- Each generator keeps within MAX_MODEL_PARTS (60) and typically uses 8 to 30 parts, mixing the new shapes where they help (dome
  roofs and bushes, capsule limbs and branches, wedge roofs and noses, bevel rocks and bodies).
- A wrong kind or setting is an error that names the right ones, like the model errors today (VB run-time error 5).

### `vary=`

`vary=0.2` on any `model:` or `gen:` look scales the whole object by up to that fraction, stretches its height by up to half of
it, and shifts its colours a little in brightness and hue, from the object's seed. 0 (the default for `model:`) changes nothing;
generators vary by themselves and take `vary=` as more of it.

### The AI

- The Game3DView notes get one line on `gen:` (the kinds and their settings, "seed= for the same one, none for a new one each
  time") and the new shapes beside the old ones; the model instruction (modelNotes.ts) says to use generators for nature,
  buildings and creatures and `vary=` for crowds, and DefineModel only for what no generator or model covers.
- gameCheck.ts checks `gen:` looks and the new shapes like it checks `model:` and shapes today (with the closest name).

### Tests

- Each generator: valid Def within the part limit, for many seeds and all kinds; the same seed gives the same model; different
  seeds differ.
- parseModel / the look parser accept the new shapes, `gen:` and `vary=`, and reject wrong ones with a useful message.
- Meshes of the new shapes: closed, normals outward, triangle counts as above.
- The run session adds a `gen:` object with its parts; gameCheck reports a wrong generator.
- The default screen of a new Game3DView is 640 x 480.

## Left to the builder

The exact proportions and colours of each generator kind, the part recipes, the random number generator (any small seeded one),
and how the notes are worded, as long as they stay short.
