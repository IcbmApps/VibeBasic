# Get Started with AI: a first-run guide

Date: 2026-12-08. Status: design, approved approach 1 (an in-app wizard).

## Why

A new user who opens VibeBasic has no AI until they find **AI > AI Settings**, know a base URL, and know what Test Connection does. The first time they notice is when the AI Wizard or Ask AI says "Set up the AI server first in Tools > Options > AI." Search LAN, Tailscale peers and the preset fallback (a LAN server that is also reached over Tailscale when away) already exist, but nobody finds them without being told.

The guide asks where the user stands and shapes itself to the answer. Local AI is the main road; cloud AI is a side door. It ends with the AI making something, because seeing the AI Wizard build a program is what makes the rest of the AI menu make sense.

## Goals

- A user with a local AI server (on this computer, the LAN or Tailscale) is connected in a few clicks, without typing a URL.
- A user without local AI learns what to install and which model to start with, and can come back when it runs.
- A user who wants cloud AI gets there too.
- A LAN user is offered the "also over Tailscale" setup so the AI works away from home.
- Every user who connects ends with the AI Wizard open on a ready example, and a one-line map of the other AI features.

## Non-goals

- Installing servers or downloading models for the user (the user chose "point the way", not "install for them").
- Sampling, Thinking, Output budget, Effort or other advanced settings. They keep their defaults; AI Settings stays the place for them.
- Translating the guide. All of its text is English, like the rest of the app.

## Anti-goals (would make it a failure even if it works)

- Network traffic the user did not start. Choosing "I have local AI" and pressing Next may check this computer (localhost); anything beyond this computer only happens when the user presses Search.
- Sending the API key to servers found by a search unless the user ticks that (same rule as Search LAN).
- Nagging: it opens by itself at most once.
- Silently replacing an AI setup that already works.

## Constraints and what exists

- Dialogs are Windows 98 style (`ui98/dialogs`, `showDialog98`); the guide must look like a VB6-era wizard (Back / Next / Cancel, a picture panel on the left is welcome).
- `src/ai/lanTypes.ts` / `backend.aiLanNetworks` / `backend.aiLanScan`: the scan (desktop app only; `backend.kind === 'tauri'`). `aiLanNetworks(linkLocal, tailscale)` lists private IPv4 networks (at most /24) and, with `tailscale`, the known peers; it fails with "Could not read Tailscale status..." when Tailscale is not running.
- `src/ai/lanDialog.ts`: the full Search LAN dialog (ports, networks, recent servers). The guide does not copy it; it is the "Advanced..." escape.
- `src/ai/optionsTab.ts` `testConnection`: lists the models, picks one, probes vision (`detect.ts probeVision`) and thinking levels (`effort.ts probeEfforts`), and stores context size and server kind via `testedFor`. Today this is a closure inside the AI tab; the guide needs the same steps, so the non-UI part is pulled out into a shared function both use.
- `src/ai/settings.ts`: `loadAiSettings`, `updateAiSettings`, presets (`presetFrom`, `withPreset`, `currentPreset`). `src/ai/serverFallback.ts` already falls back to another preset with the same model.
- `src/ai/wizardDialog.ts` `wizardDialog(doc, o)` and `EXAMPLES`; `src/ide/main.ts` `actions.aiWizard` / `runWizard`.
- Startup: `main.ts` shows the New Project dialog when the IDE options are loaded (`promptForProject`).
- The browser build has no LAN search.

## Approaches considered

1. **An in-app wizard dialog (chosen).** It can check localhost, run the search, test the connection, save settings and presets, and open the AI Wizard. Most to build, but the only one that does the setup instead of describing it.
2. **An HTML help page from the Help menu.** Easy to write and update, but it can only explain; the user still fills in AI Settings alone, which is where beginners stall.
3. **A "setup assistant" mode in the AI Settings tab.** No new window, but the tab is already full and a branching ask-then-adapt flow fits a settings sheet badly.

## The design

### Where it opens

- **Automatically once:** at startup, when no AI model is set up (`loadAiSettings().model` is empty) and the guide has not been shown before (a flag in the IDE options, e.g. `aiGuideShown`). It opens before the New Project dialog; when it closes, startup goes on as today (the New Project dialog, unless the guide ended in "Try it now").
- **Help > Get Started with AI...** always (the Help menu today only has About).
- **When AI is missing:** the three "Set up the AI server first in Tools > Options > AI." messages (Ask AI / AI Wizard, sprite designer, sound designer) offer to open the guide instead of only pointing at Options.

Every page has Cancel; Cancel on the automatic opening also sets the shown flag.

### Page 1: "Get Started with AI"

A short line on what the AI does in VibeBasic, then three choices:

- I have a local AI server (Ollama, LM Studio, vLLM ...) on this computer or my network
- I don't have local AI yet
- I want to use a cloud AI service (API key)

### Branch "I have local AI"

1. **This computer.** On Next, check localhost on the default ports (11434, 1234, 8000, 8080) the same way the scan identifies a server. Found: go to Connect. Not found: say so and offer the next step.
2. **Search the network.** Two ticks: "This network (LAN)" (on) and "Tailscale devices" (on when Tailscale is running, disabled with its message when not), "Use my API key" (off, only with a key), and a **Search** button. Search scans all listed private networks and all Tailscale peers on the default ports; results show host, kind and models. "Advanced..." opens the full Search LAN dialog, and its chosen server comes back to the guide. "Enter address..." lets the user type a base URL. In the browser build this page has only the address field.
3. **Nothing found:** the shared **"My server is not found"** page (below).
4. **Connect.** Runs the shared Test Connection steps on the chosen server. The model list preselects the recommended model when the server has it (a Qwen 4 id, see Model recommendations), else what Test Connection picks today. Shows what it found: how many models, whether the model sees pictures. Next saves the AI settings.
5. **Away from home** (only when the chosen server is on the LAN and Tailscale is running). Explains in two sentences that VibeBasic can reach the same server over Tailscale when you are away. "Find it on Tailscale" scans the Tailscale peers on the same port for a server with the same model; when one is found, the guide saves two presets ("<model> (home)" and "<model> (Tailscale)") so `serverFallback` switches by itself. When none is found it points to the troubleshooting page and to AI Settings > Save As Preset.

### Branch "I don't have local AI yet"

One information page, like this:

```
To run AI on your own computer you need a local AI server. Two easy ones:
  • LM Studio – an app with a model browser       lmstudio.ai
  • Ollama – runs in the background               ollama.com
<model recommendation table>
Want it on another computer? It must listen on the network: see
"My server is not found".
Come back when it runs: Help > Get Started with AI.
              [Close]  [< Back]  [It's running now >]  [Use cloud AI >]
```

"It's running now" goes to the "I have local AI" branch. Links open in the system browser.

### Branch "Cloud AI"

Pick a service (DeepSeek, OpenRouter, OpenAI, Groq; the base URLs from the README table) or "Other", paste the API key, then the same Connect page. One line says cloud services charge per token and that Effort Thorough and Maximum cost more.

### Shared page: "My server is not found"

Short, concrete, per server:

- Ollama only listens on this computer by default: set `OLLAMA_HOST=0.0.0.0` and restart it.
- LM Studio: turn on serving on the local network in its Developer / server settings.
- vLLM / llama.cpp: start with `--host 0.0.0.0`.
- The server computer's firewall must let the port in.
- Tailscale: both computers must be signed in to the same tailnet and connected.

The exact LM Studio wording and the Ollama steps per OS are checked against their current docs when the text is written.

### Last page (every branch that connected): "You're ready"

One line each, with where to find it:

- AI Wizard (AI > New Project with AI Wizard): describe a program, the AI builds it.
- Ask AI (Ctrl+I): change the code or form you are working on; ask about an error.
- Test and Fix / Improve the Program (AI menu): the AI runs and improves your program.
- Describe with AI in the Sprite and Sound designers.
- AI Settings and Switch AI Model: change server or model later.

Button **Try it now: make a Pong game** closes the guide and starts the AI Wizard as a new project (the normal unsaved-changes question applies) with the description filled in from the example. The user presses Create; the guide never sends a request by itself. **Finish** just closes.

### Model recommendations

One small data table in its own file, so it is easy to update. Qwen 4 is the recommendation when the machine can run it; smaller rows for smaller machines, roughly:

| Memory (RAM, or VRAM on a GPU) | Model |
|---|---|
| 32 GB or more | Qwen 4 (the A3B mixture-of-experts size), best results |
| 16 GB | a smaller Qwen 4 if one exists, else Qwen3 8B |
| 8 GB | Qwen3 4B: works, simpler answers |

The exact Qwen 4 sizes and the Ollama / LM Studio tags are not settled (sources disagree between 32B-A3B and 35B-A3B); they are verified against ollama.com/library and lmstudio.ai when the table is written. The Connect page uses the same table to preselect a recommended model id.

### Saving

- Connect saves `baseUrl`, `model`, `apiKey` and what Test Connection found, through `updateAiSettings`, exactly as OK in AI Settings would.
- If an AI model was already set up (the guide opened from Help), Connect asks first ("Replace your current AI setup? It is kept as a preset.") and saves the old one as a preset.
- The shown flag is saved in the IDE options.

## Settled after review (designer's calls)

- **Startup order:** the guide is awaited before `chooseProject(true)`. Finish or Cancel: the New Project prompt then shows as today (same conditions). "Try it now": no New Project prompt; it takes the same path as `actions.aiWizard` (`fc.newProject('aiWizard')`, then `runWizard`), with the description prefilled.
- **Shown flag:** `aiGuideShown: boolean` is added to `IdeOptions` (type, default `false`, saved with `saveSettings('ide', ...)` like `promptForProject`). A user who already has a model set up never gets the automatic opening, whether or not the flag is set.
- **Replacing a setup:** the old setup becomes a preset only when it is not already one (`currentPreset` finds no match). Its name is "<model> (previous)"; `withPreset` replaces a preset of the same name rather than adding a second.
- **Away from home:** "same model" is the model id matched case-insensitively. The page is skipped when the chosen server is already a Tailscale address (`100.64.0.0/10`); a LAN address and a Tailscale address of one machine are two routes to one server, which is exactly what the two presets are for.
- **Model table fallback:** if the Qwen 4 tags cannot be confirmed when the table is written, the table still names Qwen 4 as the pick for 32 GB+ without an exact tag ("the largest Qwen 4 that fits"), and the Connect preselection matches any model id containing `qwen4` or `qwen-4`. The Qwen3 rows stay as they are.
- **Try it now:** uses the Pong entry of `EXAMPLES` when there is one, else a fixed one-line Pong description; no `WIZARD_OPTIONS` are preselected beyond what the example itself ticks.
- **Cloud:** Connect fetches `/models` as for local servers; when that fails with a valid key, the model field stays editable so the user can type a model id, and Next saves it untested.

## Left to the builder

- File layout (e.g. `src/ai/aiGuide.ts`, `aiGuide.css`, `aiGuideModels.ts`) and the dialog shell (a new multi-page wizard on `showDialog98` or a reusable wizard frame).
- The shape of the shared Test Connection function pulled out of `optionsTab.ts`, as long as the AI tab behaves as before.
- How `wizardDialog` takes the initial description (a new option is fine).
- The left-hand picture (an original Win98-style image or none).
- Whether to show this machine's memory on the "no local AI" page (only if the backend can report it cheaply).
- Tests: lean. Unit tests for the pure parts (first-run condition, model preselection from the table, the branch flow, the two-preset naming), not end-to-end runs of the dialog.
- README "AI setup" and CHANGELOG get a line about the guide.
