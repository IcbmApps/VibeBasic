# Get Started with AI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Windows 98 style wizard, "Get Started with AI", that asks whether the user has local AI, no local AI or wants cloud AI, connects them (localhost, LAN, Tailscale, manual URL or a cloud key), offers a Tailscale twin preset, and ends by opening the AI Wizard on a ready example.

**Architecture:** Pure helpers (connection test, model table, saving, Tailscale twin) in small `src/ai/aiGuide*.ts` files with unit tests; one dialog module `src/ai/aiGuide.ts` that swaps page contents inside one `showDialog98` window; wiring in `src/ide/main.ts`, `src/ide/menus.ts` and the three "Set up the AI server first" call sites. One new backend method, `openUrl`, with a Tauri command.

**Tech Stack:** TypeScript, Vite, Vitest (jsdom for dialog tests), Tauri 2 (Rust) for `open_url`.

**Spec:** `docs/superpowers/specs/2026-12-08-ai-first-run-guide-design.md`

## Global Constraints

- All guide text is English.
- No network traffic beyond this computer until the user presses **Search** (localhost may be checked when the user picks "I have local AI" and presses Next).
- The API key is sent by a search only when "Use my API key" is ticked.
- The guide opens by itself at most once: only when `loadAiSettings().model` is empty and `IdeOptions.aiGuideShown` is false.
- Default ports: `11434, 1234, 8000, 8080` (reuse `parseLanPorts` from `src/ai/lanDialog.ts`; export `DEFAULT_PORTS` from there instead of duplicating it).
- Tailscale addresses: `100.64.0.0/10` (first octet 100, second 64–127).
- Preset names: old setup → `"<model> (previous)"`; twins → `"<model> (home)"` and `"<model> (Tailscale)"`; at most `MAX_PRESET_NAME` (60) characters.
- Cloud services and base URLs: DeepSeek `https://api.deepseek.com/v1`, OpenRouter `https://openrouter.ai/api/v1`, OpenAI `https://api.openai.com/v1`, Groq `https://api.groq.com/openai/v1`, plus "Other".
- "Try it now" never sends a request: it opens the AI Wizard with the description filled in; the user presses Create.
- Lean tests: unit tests for pure parts and one jsdom flow test per branch; no end-to-end app runs.
- Every commit is pushed to `origin main` (project rule).

## Review Focus

1. **Tailscale not running or not installed:** the "Tailscale devices" tick is disabled with the backend's message, and the LAN search still works. Test in Task 5.
2. **A server that answers but lists no models (or `/models` fails with a cloud key):** Connect keeps the model field editable and Next saves the typed id untested. Test in Task 4.
3. **The guide opened from Help with a working setup:** Connect asks before replacing it and keeps the old one as a preset, without a duplicate if it already is one. Test in Task 3.
4. **Browser build (no LAN search, no `aiLanScan`):** the local branch shows only the address field; nothing throws. Test in Task 5.
5. **Cancel at any page on the automatic opening:** the shown flag is saved and the New Project prompt still appears. Test in Task 7.

---

### Task 1: Shared connection test

Pull the non-UI part of Test Connection out of `optionsTab.ts` so the guide and the AI tab share it.

**Files:**
- Create: `src/ai/connectionTest.ts`
- Modify: `src/ai/optionsTab.ts:162-195` (`testConnection`) and `:216-230` (`testedFor`)
- Test: `tests/ai/connectionTest.test.ts`

**Interfaces:**
- Produces:
  - `interface ServerTest { models: AiModel[]; model: string; vision?: boolean }`
  - `testServer(backend: Pick<Backend, 'aiListModels'> & Partial<Pick<Backend, 'aiChat'>>, baseUrl: string, apiKey: string, wanted: string): Promise<ServerTest>`: lists models; `model` is the listed id matching `wanted` case-insensitively, else `wanted` when non-empty and the list is empty, else the first listed id, else `''`; probes vision with `probeVision` only when `aiChat` exists and `model` is listed. On failure it writes the same `addAiLogEntry` ('test' mode) as today and rethrows.
  - `settingsFromTest(t: ServerTest, base: AiSettings, baseUrl: string, apiKey: string): AiSettings`: `base` with `baseUrl`, `apiKey`, `model`, and `contextTokens` / `serverKind` (`ownedBy === 'vllm'` → `'vllm'`, other listed → `'openai'`) / `vision` from the test; unknown values become `undefined`.

- [ ] **Step 1: Write the failing tests** in `tests/ai/connectionTest.test.ts`:
  - `testServer picks the listed id matching wanted case-insensitively` (list `['Qwen4-35B', 'x']`, wanted `'qwen4-35b'` → model `'Qwen4-35B'`).
  - `testServer falls back to the first listed model` (wanted `''`).
  - `testServer keeps a typed model when the server lists none` (list `[]`, wanted `'deepseek-chat'` → model `'deepseek-chat'`, `vision` undefined, `aiChat` not called).
  - `testServer reports vision from one probe` (`aiChat` resolves → `vision: true`).
  - `testServer logs and rethrows a failed listing` (`aiListModels` rejects `'HTTP 401'` → rejects with that message).
  - `settingsFromTest stores vllm as serverKind and the context size` (`{ id: 'm', ownedBy: 'vllm', contextTokens: 32768 }` → `serverKind: 'vllm'`, `contextTokens: 32768`).
- [ ] **Step 2: Run** `npx vitest run tests/ai/connectionTest.test.ts`: FAIL (module not found).
- [ ] **Step 3: Implement** both functions in `src/ai/connectionTest.ts`.
- [ ] **Step 4: Make `optionsTab.ts` use `testServer`** for listing, picking and the vision probe; keep its message box, `thinkingLevels`, `tested` / `visionTested` maps and `testedFor` behaviour (fill the maps from the `ServerTest`).
- [ ] **Step 5: Run** `npx vitest run tests/ai/connectionTest.test.ts tests/ai/wizardSetup.test.ts tests/ai/settings.test.ts` and `npx tsc --noEmit`: PASS, no type errors.
- [ ] **Step 6: Commit and push** `feat(ai): share Test Connection's steps in connectionTest.ts`.

### Task 2: Model recommendations and `openUrl`

**Files:**
- Create: `src/ai/aiGuideModels.ts`
- Modify: `src/backend/backend.ts` (interface), `src/backend/browserBackend.ts`, `src/backend/tauriBackend.ts`, `src-tauri/src/lib.rs` (handler list and `APP_COMMANDS`), the capability file that lists the app commands, a new `src-tauri/src/open_url.rs`
- Test: `tests/ai/aiGuideModels.test.ts`, Rust tests in `open_url.rs`

**Interfaces:**
- Produces:
  - `GUIDE_MODELS: readonly { memory: string; model: string; note: string }[]`, three rows in this order: 32 GB or more → Qwen 4 (best results); 16 GB → smaller Qwen 4 if one exists, else Qwen3 8B; 8 GB → Qwen3 4B (works, simpler answers).
  - `recommendedModel(ids: readonly string[]): string | undefined`: the first id matching `/qwen-?4/i`, else `undefined`.
  - `Backend.openUrl(url: string): Promise<void>`: https only; the browser backend calls `window.open(url, '_blank', 'noopener')`; the Tauri backend invokes `open_url`.
  - Rust `open_url(url: String) -> Result<(), String>`: rejects anything not starting with `https://` or containing whitespace/quotes, then runs `open` (macOS), `xdg-open` (Linux) or `cmd /C start "" <url>` (Windows).

- [ ] **Step 1: Verify the Qwen 4 names** on `https://ollama.com/library/qwen4` and `https://lmstudio.ai/models/qwen4`. If sizes and tags are confirmed, write them into the rows' `model` text (e.g. `qwen4:35b-a3b`); if not, use "the largest Qwen 4 that fits" (spec fallback). Note what was found in the commit message.
- [ ] **Step 2: Write the failing tests:** `recommendedModel prefers a Qwen 4 id` (`['llama3', 'Qwen/Qwen4-35B-A3B']` → the Qwen id), `recommendedModel matches qwen-4 too`, `recommendedModel is undefined without Qwen 4` (`['qwen3:8b']`), `GUIDE_MODELS has three rows, largest first`; Rust: `open_url rejects http and odd characters` (`http://x`, `https://a b`, `https://a"b` → Err).
- [ ] **Step 3: Run** `npx vitest run tests/ai/aiGuideModels.test.ts` and `npm run test:rust -- open_url`: FAIL.
- [ ] **Step 4: Implement** the table, `recommendedModel`, `openUrl` in both backends and the Rust command; register `open_url` in `generate_handler!`, `APP_COMMANDS` and the main window's capability (the existing manifest tests check all three).
- [ ] **Step 5: Run** the two test commands again plus `npx tsc --noEmit`: PASS.
- [ ] **Step 6: Commit and push** `feat(ai): model recommendations for the AI guide and a backend openUrl`.

### Task 3: Saving a guide setup

**Files:**
- Create: `src/ai/aiGuideSave.ts`
- Test: `tests/ai/aiGuideSave.test.ts`

**Interfaces:**
- Consumes: `presetFrom`, `withPreset`, `currentPreset`, `updateAiSettings` from `src/ai/settings.ts`.
- Produces:
  - `keepPrevious(cur: AiSettings): AiPreset[] | undefined`: `cur.presets` unchanged when `cur.model` is empty or `currentPreset(cur)` finds one; else `withPreset(cur.presets, presetFrom(\`${cur.model} (previous)\`.slice(0, MAX_PRESET_NAME), cur))`.
  - `saveGuideSetup(backend: Pick<Backend, 'loadSettings' | 'saveSettings'>, next: AiSettings, extra: AiPreset[] = []): Promise<void>`: through `updateAiSettings`, stores `next` (keeping the current `thinking`, `maxTokens`, sampling and `fastFollowUp`) with `presets = keepPrevious(cur)` plus each of `extra` via `withPreset`.

- [ ] **Step 1: Write the failing tests:** `keepPrevious adds "<model> (previous)" for an unsaved setup`; `keepPrevious adds nothing when the setup is already a preset`; `keepPrevious adds nothing without a model`; `keepPrevious replaces an old "(previous)" of the same name` (one preset, not two); `saveGuideSetup keeps Thinking and the output budget` (cur `thinking: 'high'`, `maxTokens: 16384` survive); `saveGuideSetup adds the extra presets`.
- [ ] **Step 2: Run** `npx vitest run tests/ai/aiGuideSave.test.ts`: FAIL.
- [ ] **Step 3: Implement** both functions.
- [ ] **Step 4: Run** the tests: PASS.
- [ ] **Step 5: Commit and push** `feat(ai): save a setup from the AI guide, keeping the old one as a preset`.

### Task 4: The guide dialog: frame, choice, no-local, cloud, not-found, Connect, ready

**Files:**
- Create: `src/ai/aiGuide.ts`, `src/ai/aiGuide.css`
- Test: `tests/ai/aiGuide.test.ts` (jsdom)

**Interfaces:**
- Consumes: Task 1 `testServer`, `settingsFromTest`; Task 2 `GUIDE_MODELS`, `recommendedModel`, `Backend.openUrl`; Task 3 `saveGuideSetup`.
- Produces:
  - `type GuideResult = 'tryIt' | 'done' | 'cancel'`
  - `runAiGuide(doc: Document, backend: Backend): Promise<GuideResult>`
  - `TRY_IT_DESCRIPTION: string` = `'A Pong game: two paddles and a ball; the left paddle moves with W and S, the right with the Up and Down arrows; the ball bounces off the paddles and the top and bottom; a point when it passes a paddle, and the score at the top.'` (no Pong in `EXAMPLES`, so the spec's fixed text applies).
  - Internal page builders used by Task 5 and 6: `localPages(ctx)` (Task 5 fills it) and `awayPage(ctx)` (Task 6); `ctx` holds `doc`, `backend`, the chosen `{ baseUrl, apiKey }`, and `goTo(page)`.

One `showDialog98` window (`title: 'Get Started with AI'`, `placeKey: 'aiGuide'`), a left picture panel (optional per spec) and a content area whose children are swapped per page; buttons Cancel / < Back / Next > (or Finish, and the page-specific ones) are rebuilt per page via `action` callbacks. A history stack drives Back.

Pages and copy (from the spec): **Choice** (three radios, text as in the spec); **No local AI** (LM Studio / Ollama with `openUrl` links `https://lmstudio.ai` and `https://ollama.com`, the `GUIDE_MODELS` table, the "Want it on another computer?" line linking to Not found, "Come back when it runs: Help > Get Started with AI.", buttons Close / < Back / It's running now > / Use cloud AI >); **Cloud** (service select from Global Constraints, base URL field filled from it and editable for Other, API key, the per-token cost line); **Not found** (the five bullets from the spec; check the LM Studio wording and Ollama's `OLLAMA_HOST` steps against their current docs when writing); **Connect** (runs `testServer` with `wanted = recommendedModel(ids) ?? ''`, model combo editable, shows "N models found. <model> can / cannot see pictures."; on error shows the message and keeps the model field editable; Next asks "Replace your current AI setup? It is kept as a preset." when a model is already set up, then `saveGuideSetup`); **Ready** (the five feature lines from the spec, buttons **Try it now: make a Pong game** → `'tryIt'`, **Finish** → `'done'`).

- [ ] **Step 1: Write the failing tests** (mock `BrowserBackend` as in `tests/ai/wizardSetup.test.ts`):
  - `cloud branch saves the service URL, key and listed model` (choose Cloud → DeepSeek → key → Next → Connect lists `['deepseek-chat']` → Next → stored settings `baseUrl 'https://api.deepseek.com/v1'`, `model 'deepseek-chat'`).
  - `cloud branch saves a typed model when /models fails` (Review Focus 2).
  - `Connect preselects a Qwen 4 model` (`['llama3', 'qwen4:35b-a3b']` → combo value `qwen4:35b-a3b`).
  - `no-local page opens the download links in the browser` (`openUrl` called with `https://ollama.com`).
  - `It's running now leads to the local branch` (the next page is the local page's first page).
  - `Try it now resolves 'tryIt'`, `Cancel resolves 'cancel'`.
- [ ] **Step 2: Run** `npx vitest run tests/ai/aiGuide.test.ts`: FAIL.
- [ ] **Step 3: Implement** `aiGuide.ts` and its CSS (98.css look, like `lanDialog.css`). Leave the local branch as a page that only has the manual address field until Task 5.
- [ ] **Step 4: Run** the tests and `npx tsc --noEmit`: PASS.
- [ ] **Step 5: Commit and push** `feat(ai): the Get Started with AI guide (choice, cloud, no-local, Connect, ready)`.

### Task 5: Local branch: this computer, LAN, Tailscale, manual address

**Files:**
- Modify: `src/ai/aiGuide.ts`, `src/ai/lanDialog.ts` (export `DEFAULT_PORTS`)
- Test: `tests/ai/aiGuide.test.ts`

**Interfaces:**
- Consumes: `LanBackend.aiLanNetworks`, `aiLanScan` (`src/ai/lanTypes.ts`), `searchLanDialog`, `parseLanPorts(DEFAULT_PORTS)`.

Behaviour: **This computer**: on entering, when `backend.kind === 'tauri'`, `aiLanScan({ networks: [], ports, linkLocal: false })` (it always checks localhost); in the browser build, `testServer` against `http://localhost:<port>/v1` for each default port, first success wins. Found → Connect. **Search**: ticks "This network (LAN)" (on), "Tailscale devices" (on when `aiLanNetworks(false, true)` returns peers; when it rejects, disabled with the rejection's message as its title and a line under it), "Use my API key" (off; disabled without a key), button **Search** → one `aiLanScan` over every listed LAN network (all, as `network` strings) and the selected peers, with progress text; results list host, kind, models; choosing one → Connect. **Advanced...** opens `searchLanDialog(doc, backend, apiKey)`; its server goes to Connect. **Enter address...** shows a base URL field → Connect. No results → button "My server is not found" → Not found page. In the browser build only the address field is shown.

- [ ] **Step 1: Write the failing tests:** `local branch connects to a server on this computer` (scan with `networks: []` returns one server → Connect page shows its models); `Search sends one scan with the LAN networks and Tailscale peers` (assert the request: networks from both lists, `ports [11434, 1234, 8000, 8080]`, `apiKey` absent); `Tailscale tick is disabled when Tailscale is not running` (Review Focus 1: `aiLanNetworks(false, true)` rejects → tick disabled, LAN search still sends); `the browser build shows only the address field` (Review Focus 4: `BrowserBackend` unmocked, no throw); `nothing found offers the not-found page`.
- [ ] **Step 2: Run** `npx vitest run tests/ai/aiGuide.test.ts`: the new tests FAIL.
- [ ] **Step 3: Implement** the pages.
- [ ] **Step 4: Run** `npx vitest run tests/ai/aiGuide.test.ts tests/ai/lanDialog.test.ts`: PASS.
- [ ] **Step 5: Commit and push** `feat(ai): the AI guide finds servers on this computer, the LAN and Tailscale`.

### Task 6: Away from home (Tailscale twin presets)

**Files:**
- Create: `src/ai/aiGuideAway.ts`
- Modify: `src/ai/aiGuide.ts` (Connect → Away page when it applies)
- Test: `tests/ai/aiGuideAway.test.ts`, `tests/ai/aiGuide.test.ts`

**Interfaces:**
- Produces:
  - `isTailscaleHost(host: string): boolean` (IPv4 in `100.64.0.0/10`).
  - `findTwin(servers: readonly LanServer[], port: number, model: string): LanServer | undefined`: a server on a Tailscale host, the same port, listing `model` case-insensitively.
  - `twinPresets(home: AiSettings, twinBaseUrl: string): AiPreset[]`: `"<model> (home)"` from `home`, `"<model> (Tailscale)"` from `home` with `baseUrl = twinBaseUrl`.

Behaviour: after Connect saves, when `!isTailscaleHost(host)` of the chosen server and `aiLanNetworks(false, true)` returns peers, show **Away from home** (two sentences from the spec) with **Find it on Tailscale**: one `aiLanScan` over the peers only on the chosen port; a twin → `saveGuideSetup` again with `extra = twinPresets(...)` and a "Saved: …" line; none → a line pointing to Not found and AI Settings > Save As Preset. Next → Ready. Otherwise Connect goes straight to Ready.

- [ ] **Step 1: Write the failing tests:** `isTailscaleHost` (`100.64.0.1` true, `100.127.255.255` true, `100.128.0.1` false, `192.168.1.184` false); `findTwin matches model case-insensitively on the same port` (wrong port → undefined); `twinPresets names home and Tailscale`; flow: `a LAN server leads to Away and saves both presets`; `a Tailscale server skips Away`.
- [ ] **Step 2: Run** `npx vitest run tests/ai/aiGuideAway.test.ts tests/ai/aiGuide.test.ts`: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the same: PASS.
- [ ] **Step 5: Commit and push** `feat(ai): the AI guide sets up the same server over Tailscale`.

### Task 7: Wiring: first run, Help menu, missing-setup messages, Try it now, docs

**Files:**
- Modify: `src/ide/ideState.ts` (`IdeOptions.aiGuideShown`, `DEFAULT_OPTIONS.aiGuideShown = false`), `src/ide/main.ts` (startup, `actions.aiGuide`, `runWizard` prefill), `src/ide/menus.ts` (command id `'aiGuide'` in the id list at line 24; Help menu `mk('Get Started with AI...', 'aiGuide')` above About, with a separator), `src/ai/wizardDialog.ts` (option `description?: string` that replaces the box's starting text), `src/ai/askDialog.ts` `settingsOrSetup` (offer the guide), `src/ide/spriteDesigner.ts:539`, `src/ide/soundDesigner.ts:393`, `README.md` (AI setup), `CHANGELOG.md`
- Test: `tests/ide/aiGuideStartup.test.ts`, existing `tests/ai/wizardSetup.test.ts`

**Interfaces:**
- Consumes: `runAiGuide(doc, backend): Promise<GuideResult>`, `TRY_IT_DESCRIPTION`.
- Produces: `shouldOpenAiGuide(o: IdeOptions, s: AiSettings): boolean` (exported from `src/ai/aiGuide.ts`): `!o.aiGuideShown && !s.model.trim()`.

Behaviour:
- Startup (`main.ts` around line 317): after the IDE options load, if `shouldOpenAiGuide`, await the guide, then set and save `aiGuideShown: true` whatever the result. `'tryIt'` → the `actions.aiWizard` path (`fc.newProject('aiWizard')`, then `runWizard` with `description = TRY_IT_DESCRIPTION`), no New Project prompt; otherwise the New Project prompt as today.
- `actions.aiGuide` (Help menu): same, without the flag check, and `'tryIt'` goes through `committed()` like `actions.aiWizard`.
- `settingsOrSetup`: the message becomes a Yes/No box "Set up the AI first. Open Get Started with AI?"; Yes → the guide; No → Options on the AI tab as today; then reload settings as today. The sprite and sound designers' status text becomes "Set up the AI first: Help > Get Started with AI."
- README "AI setup": a first step "Help > Get Started with AI walks you through it (it opens by itself the first time)."; CHANGELOG: a line under the next version.

- [ ] **Step 1: Write the failing tests:** `shouldOpenAiGuide is true only without a model and before the guide was shown` (three cases); `cancelling the first-run guide saves the flag and still shows the New Project dialog` (Review Focus 5); `Try it now opens the AI Wizard with the Pong description` (the `.aiw-desc` box holds `TRY_IT_DESCRIPTION`); update `wizardSetup.test.ts` for the new Yes/No box (press No to keep its old path).
- [ ] **Step 2: Run** `npx vitest run tests/ide/aiGuideStartup.test.ts tests/ai/wizardSetup.test.ts`: FAIL.
- [ ] **Step 3: Implement** the wiring and docs.
- [ ] **Step 4: Run** `npm test` and `npx tsc --noEmit`: PASS.
- [ ] **Step 5: Commit and push** `feat: Get Started with AI opens on first run and from Help`.
