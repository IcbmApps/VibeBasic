# Ask AI: a Debug mode

## Why

Ask AI's debugging (`2026-12-06-ask-ai-debugging.md`) switches itself on from guesses:

- The game probe (`gameProbe.ts`) runs only for a form with a GameView, and only when the request has mouse words
  (`MOUSE_WORDS`) or was asked before. Its actions are fixed: a left click, a drag, a right click.
- The earlier attempts, "Rewrite cleanly" and the escalation to Thorough come only when `askMemory` finds a repeat.
- Run, Test and Fix (`runAndFix.ts`) catches run-time errors, not wrong behaviour.
- Part 3c of that plan (the model asks for its own `Debug.Print` lines) was never built.

So a keyboard bug, a logic bug in an ordinary form, or a bug that shows only after a while gets no feedback from a run, and
the user cannot say "this is a bug, find it" to make Ask AI work that way. The model then patches what the code seems to say,
which is how the RTSVB rounds piled "fix" on "fix".

Debug mode is a choice the user makes in the Ask AI dialog. It changes how the conversation goes, not only which notes go along:
find the cause first (with runs of a copy of the program), then fix, then check the fix with the same runs.

Order: 1 → 2 → 3 → 4 → 5 → 6 → 7. Parts 1–2 give most of the gain. Each part is its own commit, on a branch off `main`.

---

## Part 1: The Debug choice and diagnose-before-fix

**Files:** `src/ai/requestDialog.ts`, `src/ai/askDialog.ts`, `src/ai/context.ts` (prompt text), `src/ai/types.ts`,
`tests/ai/requestDialog.test.ts`, a new `tests/ai/askDebug.test.ts`.

### 1a. The dialog
- A new row above Instructions: **Mode:** `Change or add something` / `Find and fix a bug`. Kept in `lastPower` like Effort,
  but a fresh dialog on a request with bug words ("doesn't work", "bug", "wrong", "fungerer ikke", "feil", "virker ikke")
  preselects Debug when the user has not touched the choice (same pattern as `effortTouched` / `autoEffort`).
- When Debug is picked a **Debug** fieldset shows (hidden otherwise):
  - **Probe rounds:** 0 / 2 / 4 / 6 (default 2 at Normal, 4 at Thorough, 6 at Maximum: from the Effort until touched).
  - **Run the program to see what happens** (on): the automatic probe of part 3. Off for a bug that needs files or the network.
  - **Steps to reproduce** (part 3) and **Watch** (part 4), each a small text box, both optional.
- `AskRequest` gets `debug?: { probeRounds: number; run: boolean; steps?: string; watch?: string[] }`.
- Debug mode turns on the earlier attempts (askMemory) even without a detected repeat, when there are any for this item.

### 1b. The prompt
- In Debug mode the request ends with a fixed block (in the user message, so the system prompt stays byte-identical):
  ```
  This is a bug report. Before you change any code:
  1. Say in at most three short lines what you think causes it, and which line or value would prove it.
  2. If you are not sure, ask VibeBasic to run the program and show you values first (a PROBE block, below).
  3. Only when the cause is proven, answer with the fix. Fix the cause, not the symptom; do not add a second code path
     next to the one that is wrong.
  Comments in the code may be wrong; check them against what the program does.
  ```
- The answer's prose (hypothesis lines) is allowed outside the code block in Debug mode, as `explain` allows today
  (`request.explain` in `askDialog.ts`), and is shown in the preview and kept in the `aiNotes` summary.

**Built (branch `ask-ai-debug-mode`):** the Mode choice, the Debug fieldset with *Run the program first* (GameView forms only
until part 3) and *Steps to reproduce* (sent as text until part 3 parses it), the block in the user message, the earlier
attempts for any bug report (`earlierAttempts(..., bugReport)`), the probe without mouse words and at any Effort, the cause shown
in the preview, and a Debug request that starts with "why" still takes a fix (`'unless-code'`). *Probe rounds* comes with
part 2 and *Watch* with part 4, so the dialog offers nothing that does not work yet. Step 2 of the block ("ask for a PROBE")
is added with part 2.

**Tests:** the dialog shows the Debug fieldset only in Debug mode; bug words preselect it once; the request carries the block;
the system prompt is identical with and without Debug.

**Done when:** a Debug request reaches the model with the diagnose-first block and the earlier attempts.

---

## Part 2: PROBE rounds (the model asks to see values)

The core of the mode, and part 3c of the earlier plan. The model can answer with a probe request instead of a fix;
VibeBasic runs it in a copy and sends back what happened; at most `probeRounds` rounds, then the model must answer with the fix.

**Files:** a new `src/ai/debugProbe.ts` (parse, run, report), `src/ai/tryRun.ts` (reuse `openTry`, `settle`), `src/ai/askDialog.ts`
(the round loop, next to check-and-fix in `runCodeConversation`), `src/ai/context.ts` (the format note), a new
`tests/ai/debugProbe.test.ts`.

### 2a. The format
Told to the model only in Debug mode (user message):
```
PROBE
trace Form1.cmdSort_Click              ' Debug.Print on entry and exit, with its arguments
print Form1.SortList 12: "i=" & i & " a(i)=" & a(i)   ' insert Debug.Print before line 12 of SortList
after 2s: ? gCamX, GameView1.CameraX     ' read expressions (Immediate) at a time
do click cmdSort                          ' input, the steps syntax of part 3
do key Right x10
END PROBE
```
- `trace` and `print` change only the copy's code (the copy `openTry` already makes). Line numbers refer to the code the
  model was sent; a line that does not exist is reported back, not guessed.
- `?` lines go through `session.immediate` (as `probeGame` reads the camera). Each is cut to 200 characters.
- `do` lines use the input steps of part 3. Without `do` lines the probe runs the steps the user gave, else the automatic ones.
- A reply with both a PROBE block and code: the code is ignored and the probe runs (the model asked to see first).

### 2b. Running it
- `runProbe(project, backend, doc, probe, o)` → `{ printed: string[]; reads: { expr; value }[]; error?: string; blocked?: string }`.
- Same safety as today: a copy, the sandboxed backend, the hidden box, a time limit (10 s a probe, the user's Cancel aborts).
- `Debug.Print` from the inserted lines is marked (as `MARK` in `gameProbe.ts`) so the model sees its own lines apart from the
  program's own output. At most 60 lines, the rest counted ("… 340 more lines").
- A run-time error during the probe is part of the report, with the line values `openTry` already collects.

### 2c. The round
- In `runCodeConversation`: when the reply has a PROBE block and rounds are left, run it, send
  `"What happened when VibeBasic ran your probe:\n<report>\nAnswer with the fix, or with another PROBE (n left)."`,
  and loop. The last round says "No more probes: answer with the fix now."
- The waiting dialog shows "Running your probe (round 1 of 4)..." and the report in its text box (as `PrepareUi.note`).
- Probe rounds come before the check-and-fix rounds and do not count against them. They use `compactRounds` like the others.
- The AI log records each probe and its report.

**Built (branch `ask-ai-debug-mode`):** `src/ai/debugProbe.ts` and the rounds in `converse`. Differences from the above:
- `print` takes `start:`, `end:` or `before "<code on a line>":` instead of a line number, because the code sent to the model
  has no line numbers (`codeForPrompt`). The first line in the procedure that contains the code is used; a continued statement
  gets the print before its first line.
- `?` reads go through a `Public Function vbProbeReadN()` added to the module the request is about, so private variables are in
  reach; each read has its own `On Error`, so a bad expression gives "(error n: ...)" and the run goes on. Values go through a
  `vbProbeText` helper (objects, arrays, strings quoted). An error inside a `print` expression still stops the run, and the
  report says it was the probe's line.
- `do` is optional; the input commands of part 3a that are cheap now are in: click, dblclick, type, key (GameView), mouse click /
  right / drag (GameView), wait. Keys on an ordinary form come with part 3.
- Code mode only (`ConverseOptions.probe`): a form-mode answer is JSON. The dialog's *Let the AI look first* is hidden on a form.
- A PROBE answer after the last round is shown as the AI's answer (prose), not run.

**Tests:** parse every line kind, bad lines reported; `print` lands before the right line in the copy and never in the
project; a probe on a small form reads a variable and prints a traced call; the round stops at `probeRounds`; a reply with
code and PROBE runs the probe.

**Done when:** on a test project with a wrong sort, a scripted model answers PROBE, gets the printed values back, and its
second answer is the fix.

---

## Part 3: The automatic run, for any form, with steps to reproduce

Today's probe only knows a GameView and the mouse. In Debug mode the first request goes out with a run report for any form.

**Files:** `src/ai/gameProbe.ts` (split: the GameView part stays), a new `src/ai/inputSteps.ts` (the steps language and player),
`src/ai/runAndFix.ts` (`clickControl` moves to `inputSteps.ts`), `src/ai/askDialog.ts`, tests.

### 3a. Steps
One language for the user's "Steps to reproduce" box and the model's `do` lines; one step a line or `;`-separated:

| Step | Does |
|---|---|
| `click cmdOK` / `dblclick lstNames` | as `clickControl` (the real button in the hidden box) |
| `type txtName "Ola"` / `set chkAll 1` | sets the value and fires Change / Click |
| `key Right`, `key Space x10`, `hold Left 1s` | GameView: `vbuseraction` `{ verb: 'key', code, down }`; other forms: KeyDown/KeyPress/KeyUp on the focused control |
| `mouse click 300,200`, `mouse drag 100,100 200,200`, `mouse right 300,200` | as `probeGame` (screen pixels of the GameView, or the form) |
| `wait 2s` | lets it run |
| `menu File > Open` | fires the menu item's Click |

- Natural language in the box is allowed: what does not parse is sent to the model as "The user's steps: …" and the
  automatic actions run instead. The model's later `do` lines must parse.
- Names are checked against the form; an unknown name is reported, not skipped silently.

### 3b. The automatic actions
- GameView form: today's probe (camera, sprites, the mouse actions), plus the keys the code reads (`KeyDown(vbKeyRight)` and
  `Game1_KeyDown` cases found in the code) pressed for half a second each.
- Ordinary form: the controls the request names (word match, as `named` in `probeGame`), else every button, with the
  values `tryProgram` already uses for text boxes. Each action reports what `act` reports today: the variables that changed,
  Debug.Print, the error, and also the control values that changed (Caption, Text, List count, Visible, Enabled).
- `wantsProbe`'s word test is skipped in Debug mode (the user said it is a bug), and the Effort Quick check too.

### 3c. After the fix
- `probeAgain` runs the same steps. In Debug mode an unchanged outcome (`probeOutcome`) goes back to the model as a
  repair round ("After your fix the same steps still gave: …") within the Effort's `repairRounds`, instead of only the warning.
  The user's steps that name an expected result ("… the label should say 42") are checked as text.

**Tests:** each step kind on a small form and a small GameView; unknown names; the automatic actions on a form without a
GameView; an unchanged outcome after a fix sends one more round.

**Done when:** a Debug request on a plain form ("the total is wrong after I click Add twice") sends a run report with the two
clicks and the label's value, without the user writing any steps.

**Built (branch `ask-ai-debug-mode`):** `src/ai/inputSteps.ts` (parse and play), `src/ai/runReport.ts` (the run report), the
verify step in `converse`. Differences from the above:
- `gameProbe.ts` is not split: a GameView form without steps keeps the game probe as it is; with steps it gets the run report.
  The keys the game code reads are not pressed by themselves yet.
- A box of steps is played only when every line parses; otherwise none are played, the text goes to the AI as "The user's
  steps to reproduce it", and the automatic actions run. A control is found by name or by caption (`click Add`), and a menu
  by its captions with a trailing "..." left out. An unknown name is a line in the report.
- *Run the program first* shows for every form and is on by default in Debug mode. The run report lists, per action, the
  form's variables that changed (not those that change by themselves), the controls whose main value changed (Caption, Text,
  Value, ListCount, Enabled for a timer), MsgBox texts, Debug.Print lines and the run-time error, and that the program ended.
- The answer is run **before** the preview, not after it is applied: "Running the program with the AI's change..." plays the
  same steps on a copy with the answer in it. The same outcome goes back to the AI as a repair round (up to the Effort's
  `repairRounds`); if the last round still does the same, the preview says so. A changed outcome is shown in the preview
  ("VibeBasic ran the program with this change: …"). `probeAgain` after applying runs only outside Debug mode.
- Expected results in the steps ("the label should say 42") are not checked yet.

---

## Part 4: Watch values over time

A snapshot after an action misses a value that goes wrong slowly (a speed that grows every Tick, a counter that never resets).

**Files:** `src/ai/debugProbe.ts`, `src/ai/inputSteps.ts`, `src/ai/askDialog.ts`, tests.

- The **Watch** box takes expressions (`gSpeed`, `Player.X`, `UBound(gUnits)`), one a line, at most 8. The model may add
  `watch` lines to a PROBE.
- While the steps run, each expression is read every 100 ms (Immediate; a GameView: once a Tick instead, through a `Tick` wrap
  the way `tickingVariables` already samples).
- The report keeps the values compactly: unchanged runs merged, at most 30 samples an expression,
  e.g. `gSpeed: 0 (0–0.5s), 1, 2, 4, 8, 16, 32, 64 (each Tick after "key Up")`.
- Without a Watch box, Debug mode watches the module-level variables the request names.

**Tests:** samples merge; a growing value shows; at most 8 expressions; a bad expression is reported once.

**Built (branch `ask-ai-debug-mode`):** `src/ai/watch.ts` (the sampler and the compact line), `watch` lines in a PROBE, the
**Watch over time** box in the Debug fieldset, and watching in the run report. Differences from the above:
- Every form, a GameView too, is read every 100 ms through the Immediate window (the read functions PROBE reads use, so private
  variables are in reach), not once a Tick. A GameView form with a Watch box gets the run report instead of the mouse probe.
- The line: `gTotal: 0 (0.0-0.7 s) | click Add | 20 (0.8-2.1 s)`, a span only when a value held for 50 ms or more, the input
  played between bars, at most 30 entries (the first and the last ones kept), or `3 the whole time (12 samples, ...)`.
- The run report runs on 1 s after the last action when it watches, so a slow change shows. Empty Watch box: the module-level
  variables of the form the request names (`gSpeed` for "speed").
- The fix check compares the watched values at the end (the value, once it holds still, or "still changing at the end"), not
  the values in between, which depend on when the samples fell. A run whose only sign is a watched value that changed counts
  as one that shows something.
- An expression that fails is said once and not read again; more than 8 are named as not watched.

---

## Part 5: The Debug log in the answer

The user should see why the AI did what it did, and be able to stop it guessing.

**Files:** `src/ai/answerDialog.ts` / the preview in `askDialog.ts`, `src/ai/aiLog.ts`, css.

- The preview gets a **Debug** tab (only in Debug mode): the hypothesis lines, each probe the model asked for and its report,
  the run before and after the fix, in order.
- A **Copy** button copies it all (for a bug report, or to paste into another tool).
- The `aiNotes` entry keeps the proven cause (the hypothesis of the answer that was applied, one line), so the next request
  "about the same thing" starts from it rather than from the earlier code changes only.

**Done when:** after a Debug request the preview's Debug tab shows the hypothesis, the probes and the before/after runs.

**Built (branch `ask-ai-debug-mode`):** the log is collected in `converse` and shown by `showDebugLog` in `previewDialogs.ts`.
Differences from the above:
- A **Debug log...** button in the preview (code and form mode) instead of a tab: the AI Suggestion dialog has no tabs, and
  the button works like Code... does. It opens a Debug Log dialog with the text, **Copy** and **Close**; Close goes back to the
  preview.
- The log, in order: the request (with the steps to reproduce and the Watch list), the run before the request (run report or
  game probe), each PROBE block and its report, VibeBasic's check-and-fix problems, each answer's cause, and each fix check
  (the same as before, or what the change does now). After Change... the log goes on.
- `AiNote.cause`: the applied answer's cause, in one line of at most 300 characters (code mode: the lines before the code
  block; form mode: the JSON's explanation). The next request about the same thing lists it under the earlier attempt and is
  told to start from it: is it the real cause, and did that fix really remove it. Saved in the project file.
- Not in the AI log (`aiLog.ts`): the log of requests already has every message; the Debug log is the short story of them.

---

## Part 6: Debug from the run itself

The bug is often seen while the program runs, not in the editor.

**Files:** `src/ide/runController.ts`, `src/ide/menus.ts`, `src/ai/askDialog.ts`.

- Run menu (and the toolbar while running): **Ask AI about what just happened…** pauses the program and opens Ask AI in
  Debug mode, with the current values (`session.variables()`, trimmed as in `ErrorToFix.vars`), the last 20 Debug.Print lines and the
  last 30 seconds of user input recorded as steps (part 3), so the probe can replay them.
- Recording input is on only while the program runs from the IDE, and kept in memory only.

**Done when:** pausing a running GameView game and asking "why did the unit stop?" sends the values and the replayable input.

**Built (branch `ask-ai-debug-mode`):** `src/run/inputRecorder.ts`, `RunController.runContext`, `askAiAboutRun` in
`askDialog.ts`, Run > **Ask AI About What Just Happened...**. Differences from the above:
- The input is recorded where the form windows' messages reach the session (`FormInstance.onMessage`), as steps: a click,
  double-click, typing (one `type` step a box, the text as it is now), a list pick and a check box (`set`), a menu item by its
  captions, keys (`key Right x3` on a form, `hold Left 1.2s` in a GameView, which reports key up), GameView mouse clicks,
  right clicks and drags, and a `wait` for each pause of more than a second (a hold's own time is not a pause). Only the
  IDE's run records (the RunController hands the session a recorder; hidden try runs have none), at most 200 steps, in memory.
- The menu item only, not the toolbar. It pauses the program (an idle program breaks at once; a busy one gets 2 s, else a
  message), and opens the request dialog in Debug mode for this request only, on the code of the form most of the recent input
  was on, with the steps filled in and a note of what goes along.
- What goes along: the form's module-level variables (40), the standard modules' (20 each), the stopped procedure's variables
  when it broke inside one, and the last 20 Debug.Print lines. The steps are played on a copy by the run report, and the probes.
- OK applies the fix and the program goes on (Edit and Continue), as Ask AI on an error does.
- Tested on a plain form end to end (two real clicks, pause, ask, fix, the program goes on with the fix); the GameView keys and
  mouse are tested in the recorder only, not yet live in the app.

---

## Part 7: Live test and the eval

- Fixtures in `tests/fixtures`: RTSVB with the camera bug (exists in the earlier plan), a form with a wrong sort, a form whose
  total doubles on a second click, a GameView whose speed grows without limit.
- `tests-live/tasks.ts`: the four as Debug tasks, at Normal and Thorough, against deepseek-flash; the report counts rounds,
  probes and whether the fix holds on the re-probe.
- Compare with the same tasks in Change mode; Debug mode should fix more of them in fewer applied answers.

**Built (branch `ask-ai-debug-mode`):** the cases live in `tests-live/debugMode.live.ts` (not `tests/fixtures` and
`tasks.ts`): the earlier five plus `speed` (a GameView whose ClampSpeed runs only in Form_Load, though its comment says every
Tick), `double` (a total that is not reset before it is added up again) and `unseen` (the cause in Module1, seen only as a
signature). `LIVE_MODE=change` sends the same request in Change mode, `LIVE_REPEAT` runs each case more than once, a check
can be a function (speed: 150 to 200 after 2.5 s of thrust). `tests-live/summarizeDebug.mjs` makes the tables. Results below.

---

## Order and size

| Part | Size | Depends on |
|---|---|---|
| 1 Choice + diagnose first | small | — |
| 2 PROBE rounds | medium–large | 1 |
| 3 Automatic run + steps | large | 1 (2 shares the steps) |
| 4 Watch | medium | 2, 3 |
| 5 Debug log | small–medium | 2 |
| 6 Debug from the run | medium | 3 |
| 7 Live test | medium | all |

**Safety, for every part:** a copy of the project, the sandboxed backend (no files, network, serial ports, printers), the hidden box,
a time limit and Cancel, exactly as `openTry` does today. Probe code never reaches the user's project.

Verification for each part: unit tests (`npm test`), `npm run ci` before a release, and a live test on the fixtures.

---

## Live test, 2026-12-06 (parts 1–2, deepseek-flash, Effort Normal, thinking as the server says)

`tests-live/debugMode.live.ts` drives the real Ask AI dialog in Debug mode from a code window, applies the answer and then checks
the behaviour by running the applied code (`runProbe`). A self-check (no server) proves each check fails on the bug and passes on a
hand-made fix. Results in `tests-live/results/debug-mode-*.jsonl` (no address or key).

| Case | Where the cause is | Probes allowed | Result |
|---|---|---|---|
| adder (price added twice) | in the form's code | 2 | fixed, 1 request, no probe, 4 s |
| sorted (ListBox Sorted vs parallel array, false comment) | in the code and the form description | 2 | fixed, 1 request, no probe, 14 s |
| convert (`\` integer division, a second branch) | in the code | 2 | fixed, 1 request, no probe, 7 s |
| camera (RTSVB pattern, false comment) | in the code; the automatic game probe ran | 2 | fixed, 1 request, 9 s; the cause line quotes the run report ("MouseUp got X = 700") |
| discount (Module1.Discount returns a fraction, the form divides by 100) | in Module1, of which the AI sees only the signature | 2 | 3 of 3 fixed, each after **one PROBE** (`print cmdPrice_Click start: Discount(2), ...`, click, read the label), 9–10 s |
| discount | | 0 | 3 of 3 fixed in one request, 7–9 s, but the cause line states "level 2 gives 0.1" for code it never saw |

What it showed:
- Every answer started with the cause in a few lines, as asked, and fixed the cause (no second code path, wrong comments called out).
- The AI probes when the cause is out of sight and not otherwise; it wrote valid PROBE blocks every time, and the fix after the
  report was argued from the report's values.
- Found and fixed in the harness run: a copy that ends by itself without a run-time error (here a `Game1_Tick()` without its
  DeltaTime parameter) gave an empty report. The report now says "The program ended by itself after ...". VibeBasic itself
  ends such a program silently in the hidden run; a wrong event signature is a compile error in VB6, worth a check of its own.
- These cases are small; a test where guessing goes wrong (and harder models or Effort levels) is still to do.

## Live test, 2026-12-06 (part 3, deepseek-flash, Effort Normal, probes 2)

The same harness after part 3: each request now goes out with the run report, and each answer is run before the preview.
`adder` has playable steps (`click Add`), `convert` has steps in plain words (sent as text, the automatic actions ran).
Results in `tests-live/results/debug-mode-part3.jsonl` (first run) and `debug-mode-part3b.jsonl` (after the fixes below).

| Case | First run | After the fixes |
|---|---|---|
| adder | fixed, 1 request; report `gTotal 0 -> 20`, preview `lblTotal.Caption 0 -> 10` | fixed, 1 request, 6 s |
| sorted | fixed, but **a false "the same as before"**: the automatic click on the list picked nothing, so both runs showed nothing; the AI was asked again for a correct fix, answered with a PROBE (not run in that round), and the preview said the problem was probably still there | fixed, 1 request, 13 s; report `"Alice is 41"`, `"Bob is 29"`, `"Charlie is 35"`, preview with the right ages |
| convert | fixed, 1 request; report `132.0`, preview `212.0` | fixed, 1 request, 8 s |
| camera | fixed, 1 request (game probe) | fixed, 1 request, 11 s |
| discount | fixed, 1 request; report `199.80`, preview `180.00` | fixed after one PROBE, 11 s |

Fixed after the first run:
- A list in the automatic actions has items 0, 1 and 2 picked (ListIndex, which runs Click) instead of a click that selects
  nothing; an item past the end is a line in the report, not a run-time error.
- A run where nothing happened (no change, MsgBox, Debug.Print, error or end) cannot show the bug, so the same outcome after a
  fix is no longer sent back to the AI.

Still open: a PROBE answered to a "the same as before" round is not run (the verify round expects code); the reports of the
camera case come from the game probe, which gives no preview note when the outcome changes.

Part 4 (watch), the same five cases, 2026-12-06: all fixed in one request each (`tests-live/results/debug-mode-part4.jsonl`).
Only `adder` names a variable ("total"), and its report had `gTotal: 0 (0.0-0.7 s) | click Add | 20 (0.8-2.1 s)`. A case
whose bug only shows over time (a value that grows every Tick) is still to add to the live set.

## Live test, 2026-12-06 (parts 1–5, local qwen4-35b-a3b-radiance, Effort Normal, probes 2)

The same five cases against the local qwen server (`tests-live/results/debug-mode-qwen4.jsonl`): all fixed, one request each,
5–8 s, no probe, no fix check sent back. The causes for adder, sorted, convert and camera were right and quoted the run report
(camera: "X=700 is already the world coordinate"). In **discount** the fix was right but the cause was a guess about the code
it cannot see: "Discount returns a percentage (e.g. 10 for 10%)", where it returns 0.1, and the run report's 199.80 says so.
deepseek-flash probed first in that case in 3 of 3 runs. Part 7 should test whether the probe instruction or a stronger
"you cannot see Module1's code" note makes qwen look before it states values.

## Live test, 2026-12-06 (part 7, deepseek-flash and qwen4-35b-a3b-radiance, Debug and Change mode)

Eight cases, Normal twice each, Thorough once, probes 2 in Debug mode. Results in `tests-live/results/part7-*.jsonl`.

| Model | Mode | Effort | Fixed | Requests (avg) | Probe rounds | Fix checks sent back | Seconds (avg) |
|---|---|---|---|---|---|---|---|
| deepseek-flash | change | normal | 16 of 16 | 1.0 | 0 | 0 | 6 |
| deepseek-flash | debug | normal | 16 of 16 | 1.6 | 4 | 4 | 15 |
| deepseek-flash | debug | thorough | 8 of 8 | 2.5 | 2 | 2 | 18 |
| qwen4-35b-a3b-radiance | change | normal | 14 of 16 | 1.1 | 0 | 0 | 4 |
| qwen4-35b-a3b-radiance | debug | normal | 16 of 16 | 1.3 | 0 | 4 | 7 |
| qwen4-35b-a3b-radiance | debug | thorough | 8 of 8 | 2.8 | 2 | 2 | 68 |

| Case | deepseek change | deepseek debug | deepseek debug thorough | qwen change | qwen debug | qwen debug thorough |
|---|---|---|---|---|---|---|
| adder | 2/2 | 2/2 | 1/1 | 2/2 | 2/2 | 1/1 |
| sorted | 2/2 | 2/2 | 1/1 | 1/2 | 2/2 | 1/1 |
| convert | 2/2 | 2/2 | 1/1 | 2/2 | 2/2 | 1/1 |
| camera | 2/2 | 2/2 | 1/1 | 2/2 | 2/2 | 1/1 |
| discount | 2/2 | 2/2 P | 1/1 P | 2/2 | 2/2 | 1/1 P |
| speed | 2/2 | 2/2 V | 1/1 V | 2/2 | 2/2 V | 1/1 V |
| double | 2/2 | 2/2 V | 1/1 V | 2/2 | 2/2 V | 1/1 V |
| unseen | 2/2 | 2/2 P | 1/1 P | 1/2 | 2/2 | 1/1 P |

P: the AI probed first in a run; V: a fix check sent an unchanged answer back.

What it showed:
- Debug mode fixed every run with both models. Change mode fixed every run with deepseek-flash but missed 2 of 16 with qwen
  (`sorted` once, `unseen` once); Debug mode fixed both cases every time with qwen.
- The fix check earns its place: in `speed` and `double` the first answer often left the outcome unchanged, and the check sent it
  back in every Debug setup; the second answer fixed it.
- deepseek-flash probes where the cause is out of sight (discount, unseen); qwen never probes at Normal but does at Thorough.
- Debug mode costs time: about 2.5x the seconds of Change mode at Normal, and qwen at Thorough averaged 68 s a case.
- With these small cases the strong model fixes them in Change mode too; the gain shows with the weaker model.

Still open: a PROBE sent back after a rejected fix is not run; part 6 (Ask AI About What Just Happened) is untried in the real
app; a stronger "you cannot see this code" note might make qwen probe at Normal.
