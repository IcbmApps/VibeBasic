# Ask AI that can actually fix behaviour bugs

## Why

Case: RTSVB (a GameView RTS). Unit selection stopped working and many Ask AI rounds (deepseek-flash, Normal effort) never fixed it.

- The GameView already gives `MouseDown` / `MouseUp` / `MouseMove` X, Y and `MouseX` / `MouseY` in **world** coordinates
  (`gameControl.ts:805`: `camX + mouse.x / zoom`).
- The AI wrote `PickWorldX = gCamX + sx / z`, so every pick was shifted by the camera (about 1280 px at the start).
  A drag box adds the camera up to four times (MouseDown, EndMarquee, SelectUnitsInRect).
- Each later round trusted the AI's own earlier comment "GameView1.CameraX / CameraY stay 0 in this project",
  although `GameView1_Tick` sets `CameraX = gCamX` on every frame. Three stacked "===== picking fix" headers show the patches piling up.

Four gaps, one per part below, plus the model choice:

1. The context says "Mouse in game px" (`context.ts:145`) and never says the event X, Y are world coordinates.
2. No check catches a mistake that is mechanical to spot.
3. Ask AI never sees the program run: a behaviour bug with no run-time error gives it no feedback at all.
4. Every Ask AI starts fresh: it doesn't know that the same fix already failed, and old AI comments read as facts.
5. A cheap, fast model stays on a stubborn bug forever.

Order: 1 → 2 → 4 → 5 → 3. Parts 1 and 2 are small and independent. Part 3 is the biggest and builds on `runAndFix.ts`.
Each part is its own commit, on its own branch off `main` (not `sprite-ai-drawing`, which has uncommitted sprite work).

---

## Part 1: Say what the coordinates are (context)

**Files:** `src/ai/context.ts` (GAME_NOTES), `src/ide/propertyInfo.ts` (check that it agrees), `tests/ai/context.test.ts`.

- Replace "Mouse in game px: MouseX, MouseY, MouseButton, … MouseDown / MouseUp / MouseMove(…X As Single, Y As Single)" with:
  "MouseX, MouseY and the X, Y of Game1_MouseDown / MouseUp / MouseMove are world coordinates, with CameraX / CameraY and Zoom
  already applied: compare them directly with sprite X, Y. Never add CameraX / CameraY to them. Only Fixed sprites and a HUD
  use screen pixels (screen = (world - CameraX) * Zoom)."
- In the Camera line: "CameraX / CameraY is the world position at the left / top edge of the view; setting it scrolls the view."
- In the Drawing line: are DrawText / DrawRect / DrawLine / DrawCircle positions world or screen? Check `gameControl.ts`
  and say which. This is the same kind of ambiguity, and it matters for a marquee or a HUD.
- Go through the rest of GAME_NOTES and the control notes looking for any other unstated unit: twips vs. pixels, degrees vs. radians,
  seconds vs. ticks.
- Test: GAME_NOTES contains "world coordinates" and "Never add CameraX". A test that the GAME_EXAMPLE picks with a mouse
  event without adding the camera, if it handles the mouse.

**Done when:** the description can't be read as screen pixels. The system prompt stays byte-identical between requests (prefix cache).

---

## Part 2: A check for camera added to mouse coordinates (gameCheck)

**Files:** `src/ai/gameCheck.ts`, `tests/ai/gameCheck.test.ts`.

Add to `gameProblems` (same style as the twips check, reported back to the model as a problem):

- Find the **camera names**: `<Game>.CameraX/CameraY`, and every variable assigned to or from them anywhere in `allCode`
  (`Game1.CameraX = gCamX` → `gCamX` is a camera name; `cx = Game1.CameraX` → `cx` too).
- Find the **mouse names**: the X, Y parameters of `<Game>_MouseDown/MouseUp/MouseMove`, and `<Game>.MouseX/MouseY`.
- Follow one step of data flow: a mouse name passed as an argument to a Sub or Function in the same code makes that parameter
  a mouse name too (`PickWorldX(X)` → `sx`).
- Report when one expression adds or subtracts a camera name and a mouse name:
  "`gCamX + sx / z` in PickWorldX: X, Y of GameView1's mouse events are already world coordinates (the camera is applied).
  Compare them with sprite positions as they are; don't add GameView1.CameraX / gCamX."
- Only `+` / `-` with both sides in one expression; never report inside a Fixed or HUD drawing (`(sx - CameraX) * Zoom` for
  a screen position is legal: report only `mouse + camera`, and `mouse - camera` only when the result is compared with a sprite or unit).
  Start strict, so it never reports correct code.
- Tests: the RTSVB pattern (event → helper → `gCamX + sx`) is reported; `MouseX + Game1.CameraX` is reported;
  `(s.X - Game1.CameraX) * Game1.Zoom` is not reported; a game with no camera code reports nothing.

**Done when:** an answer with the RTSVB pattern goes back to the model with that message during the check-and-fix round.

Also worth a second check in the same pass: an AI answer that **adds another copy** of a stacked "fix" header comment
(`' ===== … fix`) next to an existing one is a sign of patching on patching. Not a problem for the model, but part 4 uses it.

---

## Part 4: Remember failed attempts and doubt old comments (Ask dialog)

**Files:** `src/ai/askDialog.ts`, `src/ai/context.ts` (`buildCodeRequest`), a new `src/ai/askMemory.ts`, the project model
(where to keep it), tests.

### 4a. A short history of earlier requests about the same thing
- After each applied Ask AI answer, keep `{ time, itemId, request, procedures changed, summary (first lines of the reply's prose) }`
  for the current project, in memory and in the project file (`aiNotes`, last 10, small). Not the code itself.
- When a new request **looks like a repeat** (word overlap with an earlier request ≥ some threshold, or the same procedures,
  or words like "still", "again", "doesn't work", "fungerer ikke"), add this to the request:
  "Earlier requests about this (the fixes were applied, and the user is asking again, so they did not work):
  1. <request> → changed PickWorldX, GameView1_MouseUp …"
  plus: "Don't repeat these fixes. Question the assumptions they were based on, and check them against the code and the GameView notes."
- An option in the Ask dialog: "Include earlier attempts" (on by default when a repeat is found, so the user sees it).

### 4b. Code comments are claims, not facts
- One line in `CODE_SYSTEM_PROMPT`: "Comments in the code may be wrong, especially notes from earlier fixes. Check every claim
  in a comment against the code (who sets what, and where) before you rely on it."
- On a repeat (4a), also: "Remove or correct comments from earlier fixes that turned out to be wrong."

### 4c. Offer a clean rewrite
- When a repeat is found and the procedures carry stacked fix headers (part 2), the Ask dialog offers
  "Rewrite this feature cleanly": the request asks the model to replace the involved procedures with one simple version
  and delete the dead ones (here `PollMouse`, `EndMarquee` as a second path, stacked comments).

**Done when:** asking "unit selection still doesn't work" a third time sends the earlier attempts and the comment rule, and a test checks this.

---

## Part 5: A stronger model for stubborn bugs

**Files:** `src/ai/settings.ts` / `types.ts` (a second model), `src/ai/optionsTab.ts`, `src/ai/askDialog.ts`.

- Options > AI: an optional "Model for hard problems" (the same server, or its own base URL / key / model).
- When part 4 finds the **second repeat** of a request, the Ask dialog preselects Effort Thorough and, if a hard-problem
  model is set, that model, with a one-line note: "Asked before: using Thorough and <model>." The user can change it back.
- Without a second model, still go up to Thorough (xhigh thinking, review round).
- The AI log (`aiLog.ts`) shows which model and effort each request used, so it's easy to see what was tried.

**Done when:** the third ask about the same problem goes out at Thorough (and with the hard-problem model if one is set).

---

## Part 3: Let the AI see the game run (probe)

The biggest part. `runAndFix.ts` already runs a copy of the project in a hidden box with a sandboxed backend, catches the
first run-time error and the values of the failing line, and sends them back to the model. For a GameView there is no such
feedback, and a behaviour bug (the wrong unit selected, nothing happens) has no error at all.

**Files:** `src/ai/runAndFix.ts` (reuse `openTry`, `settle`, the sandbox), a new `src/ai/gameProbe.ts`, `src/run/objects/gameControl.ts`
(a way in for synthetic input, if `applyState` isn't reachable from outside), `src/ai/askDialog.ts`, `src/ai/context.ts`, tests.

### 3a. Probe report (automatic, for game requests)
When the request is about a form with a GameView (and the effort is Normal or higher, or the request is a repeat from part 4):

1. Run a copy of the project headless (as `openTry`), let it run ~30 ticks.
2. Read the state: `CameraX`, `CameraY`, `Zoom`, `ScreenWidth`/`Height`, the sprites (name, tag, X, Y, visible, Fixed; at most ~40,
   nearest the camera first), and the form's module-level variables (`session.variables()`, trimmed: arrays shortened, UDTs to a few fields).
3. Do a **synthetic input** when the request mentions the mouse or clicking ("select", "click", "drag", "velg", "klikk"):
   - a left click (down + up) at the screen position of a sprite in the view,
   - a drag across a few sprites,
   - a right click at an empty spot.
   For each one, record: what the event handlers received (MouseDown X, Y; wrap `h.raise` to log the arguments), which
   module-level variables changed and how (diff of `session.variables()` before and after), any `Debug.Print` output
   (capture `debugPrint` instead of `() => {}`), and any run-time error.
4. Add it to the request as "What happened when VibeBasic ran the game:", for example:
   ```
   Camera: CameraX = 0, CameraY = 1284, Zoom = 1
   Left click on sprite "u7" (tag unit, X 480, Y 1600) at screen (480, 316):
     GameView1_MouseDown got X = 480, Y = 1600
     changed: gMsg "" -> "No unit there.", gMarq False -> False
   ```
   Here that alone shows the bug.
5. Keep it small (a budget like the code budget) and leave it out when the run fails to start.

### 3b. After the fix: probe again
- After the model's answer is applied (as with run-and-fix), run the same probe again and compare. If the same input still
  gives the same result ("No unit there." again), go back to the model with both reports
  ("After your fix the same click still gave …"), within the effort's `repairRounds`.
- Behaviour can't be judged automatically in general, so 3b only uses things the user's request makes checkable:
  a message, a variable the request names, a run-time error. Otherwise it just shows the new report in the preview.

### 3c. Debug.Print requests (cheap first version, can come before 3a)
- The model may answer with a block `PROBE:` with lines of VB to run in the probe (`Debug.Print` statements to insert at a
  procedure's start, or expressions to read after a synthetic click). VibeBasic runs them in a copy (never in the user's code),
  sends the output back, and the model then answers with the fix. At most 2 probe rounds.
- This lets the model test its own guess ("is CameraX really 0?") instead of believing a comment.

**Safety:** always a copy of the project, the sandboxed backend (no files, network, serial ports, printers), a time limit, and
a hidden box, exactly as `runAndFix` does today.

**Done when:** an Ask AI request "unit selection doesn't work" on RTSVB (with the old bug) shows the probe report in the
request, and a test with a small GameView game (one unit, camera not at 0, a pick that adds the camera) gets a report showing
the click missed.

---

## Order and size

| Part | Size | Depends on |
|---|---|---|
| 1 Context | small | — |
| 2 Check | small–medium | — |
| 4 Memory + comments | medium | — (2 for the stacked-header hint) |
| 5 Stronger model | small–medium | 4 (repeat detection) |
| 3c Debug.Print probe | medium | — |
| 3a/3b Probe report | large | 3c's plumbing, `runAndFix.ts` |

Verification for each part: unit tests (`npm test`), `npm run ci` before a release, and a live test on a copy of
RTSVB.vbb with the old bug (in `tests/fixtures`, trimmed) against deepseek-flash.
