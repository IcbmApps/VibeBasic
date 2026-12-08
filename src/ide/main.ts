// IDE shell: builds the main window and wires menus, toolbar, Toolbox and the first designer window.
import { withServerFallback } from '../ai/serverFallback';
import { redactUrl } from '../ai/aiLog';
import { showNotice } from '../ui98/notice';
import { backendWithRules } from '../ai/projectRules';
import type { Backend } from '../backend/backend';
import { newProject } from '../model/controls';
import { bindShortcuts, createMenubar } from '../ui98/menubar';
import { createToolbar } from '../ui98/toolbar';
import { buildToolbarItems, createReadouts } from './toolbarItems';
import { showAbout } from './aboutDialog';
import { IdeState, OPTION_EXPLICIT, type IdeOptions } from './ideState';
import { buildLayout, type IdeLayout } from './layout';
import { buildMenus, type IdeActions } from './menus';
import { askAi, askAiAboutError, askAiAboutRun, WaitWindow } from '../ai/askDialog';
import { sessionLog } from './sessionLog';
import { runAndFixAndReport, runTestAndFix } from '../ai/runAndFix';
import { improveWithAi, runImprove, type PlanSize } from '../ai/improve';
import { polishChoices, polishSuite, wizardDoneIn } from '../ai/wizardPolish';
import type { PlanTest } from '../ai/wizardPlan';
import { wizardDialog } from '../ai/wizardDialog';
import { runAiGuide, shouldOpenAiGuide, TRY_IT_DESCRIPTION, type GuideResult } from '../ai/aiGuide';
import { loadAiSettings } from '../ai/settings';
import type { EffortLevel } from '../ai/effortLevels';
import { showAiLog } from '../ai/aiLog';
import { getCodeWindow, openCodeWindow, registerCodeActions, type CodeEnv } from './codeWindow';
import { openDesigner, registerDesignerActions } from './designer';
import { createPropertiesWindow, type PropertiesWindow } from './properties';
import { attachToolboxWindow, createToolbox, type ToolboxLayout } from './toolbox';
import { attachContextMenus } from './contextMenus';
import { createProjectExplorer, registerProjectActions, type ProjectExplorer } from './projectExplorer';
import { showComponents, showProjectProperties } from './projectDialogs';
import { showOptions } from './optionsDialog';
import { showMenuEditor } from './menuEditor';
import { editProjectSounds } from './projectSounds';
import { previewSound } from './soundDesigner';
import { namedSound } from '../audio/library';
import { isMusic } from '../audio/sound';
import { editProjectSprite, spriteDesignerAction } from './spriteDesigner';
import { makeAppFlow } from '../build/makeApp';
import { FileController } from './fileController';
import { showNewProjectDialog } from './newProjectDialog';
import { projectLabel, RecentProjects } from './recentProjects';
import type { MenuItem } from '../ui98/menubar';

/** The recent projects at the end of the File menu (VB6 showed four). */
const MENU_RECENT = 4;
import { RunController, type ErrorToFix } from './runController';
import { createImmediateWindow } from './immediate';
import { registerDebugActions, type CodeTarget } from './debugWindows';
import { InlineFormHost } from '../run/inlineFormHost';
import { TauriFormHost } from '../run/tauriFormHost';
import type { FormHost } from '../run/formHost';
import { h } from '../ui98/dom';
import { messageBox98 } from '../ui98/dialogs';

export interface Ide { state: IdeState; layout: IdeLayout; actions: IdeActions; menus: ReturnType<typeof buildMenus>; run: RunController; refresh(): void }

/** `prompt`: the New Project dialog at start (when Options > General, Prompt for project is on); the app's own start asks for it. */
export function startIde(backend: Backend, root: HTMLElement = document.getElementById('app') ?? document.body, o: { prompt?: boolean } = {}): Ide {
  const state = new IdeState(newProject());
  // development only (npm run dev): the IDE's state for checks in the browser's console
  if (import.meta.env?.DEV) (globalThis as Record<string, unknown>).__vbState = state;
  // every AI request about the open project carries its rules (Project Properties > AI)
  backendWithRules(backend, () => state.project.aiRules);
  // a server that cannot be reached: the same model on another preset (LAN away from home: Tailscale), for this session
  withServerFallback(backend, (from, to) => showNotice(doc, `The AI server at ${redactUrl(from)} could not be reached. Using ${to.name ? `the preset "${to.name}" (${redactUrl(to.baseUrl)})` : redactUrl(to.baseUrl)} instead for this session.`));
  const layout = buildLayout(root);
  const doc = root.ownerDocument;

  const run: { rc?: RunController } = {};
  const immediate = createImmediateWindow(layout.immediateHost, () => run.rc?.session ?? null, () => state.project,
    { beforeCommand: async () => run.rc?.applyEdits() ?? 'continue' });   // Edit and Continue: edits apply before a command
  let propsWin: PropertiesWindow | undefined;
  let explorer: ProjectExplorer | undefined;
  const actions: IdeActions = {
    undo: () => { if (state.mode === 'design') state.stack.undo(); },
    redo: () => { if (state.mode === 'design') state.stack.redo(); },
    viewImmediate: () => { immediate.show(); immediate.focus(); },
    viewProjectExplorer: () => { layout.setPaneVisible('project', true); explorer?.focus(); },
    viewProperties: () => { layout.setPaneVisible('properties', true); propsWin?.focus(); },
    viewToolbox: () => layout.setPaneVisible('toolbox', true),
    about: () => { void showAbout(doc); },
  };
  const menus = buildMenus(actions, state, { breakOnError: () => !!run.rc?.breakError });
  let refresh = () => {};
  registerDesignerActions(state, actions, () => refresh());
  // one CodeEnv for every code window (the data tips are wired below, once the run controller exists)
  const env: CodeEnv = { mdiHost: layout.mdiHost, actions };
  registerCodeActions(state, actions, env);
  registerProjectActions(state, actions, env);
  actions.projectProperties = () => { if (state.mode === 'design') void showProjectProperties(state, doc); };
  actions.components = () => { if (state.mode === 'design') void showComponents(state, doc); };
  actions.options = () => { void showOptions(state, backend, doc); };
  // AI > AI Settings: Options, opened at its AI tab
  actions.aiSettings = () => { void showOptions(state, backend, doc, 'AI'); };
  actions.menuEditor = () => {
    const v = state.activeView;
    if (state.mode === 'design' && v.kind === 'designer') afterCommit(() => showMenuEditor(state, v.formId, doc));
  };
  // Use in Ask AI... of the Sprite Designer: Ask AI on the form open (else the form with a GameView, else the startup form),
  // the request started with the sprite's name
  const askAboutSprite = (name: string) => {
    if (state.mode !== 'design') return;
    const v = state.activeView;
    if (v.kind !== 'designer' && v.kind !== 'code') {
      const p = state.project;
      const f = p.forms.find(x => x.controls.some(c => c.type === 'GameView')) ?? p.forms.find(x => x.name === p.startupForm) ?? p.forms[0];
      if (f) openDesigner(state, f.id, env);
    }
    void askAi(state, backend, { codeWindowFor: id => getCodeWindow(state, id) }, doc, { initialText: `Use @${name} as the look of ` });
  };
  actions.soundDesigner = () => { void editProjectSounds(state, backend, doc); };
  actions.editSound = (name?: string) => { void editProjectSounds(state, backend, doc, name); };
  actions.playSound = (name?: string) => { const t = name ? namedSound(state.project.sounds, name) : undefined; if (t) previewSound(t); };
  // Use in Ask AI... of a project sound: Ask AI on the form open (else the startup form), the request started with the sound
  actions.askAboutSound = (name?: string) => {
    const text = name ? namedSound(state.project.sounds, name) : undefined;
    if (state.mode !== 'design' || text === undefined) return;
    const v = state.activeView;
    if (v.kind !== 'designer' && v.kind !== 'code') {
      const p = state.project;
      const f = p.forms.find(x => x.name === p.startupForm) ?? p.forms[0];
      if (f) openDesigner(state, f.id, env);
    }
    void askAi(state, backend, { codeWindowFor: id => getCodeWindow(state, id) }, doc,
      { initialText: isMusic(text) ? `Play @${name} as background music ` : `Play @${name} when ` });
  };
  actions.spriteDesigner = () => { if (state.mode === 'design') void spriteDesignerAction(state, backend, doc, { askAi: askAboutSprite }); };
  actions.editSprite = (name?: string) => { if (name) void editProjectSprite(state, backend, doc, name, { askAi: askAboutSprite }); };
  actions.askAi = () => { void askAi(state, backend, { codeWindowFor: id => getCodeWindow(state, id) }, doc); };
  // the AI Wizard of the New Project dialog: Ask AI on the new Form1 with the wizard's own dialog (description and improvements)
  /** `description`: the wizard's starting text; `onCancel`: the wizard's dialog was cancelled. */
  const runWizard = (description?: string, onCancel?: () => void) => {
    let tryIt = false;
    let effort: EffortLevel = 'normal';
    let soundDesign = false, zfight = false;
    let polish: { rounds: number; minutes: number; plan: PlanSize } = { rounds: 0, minutes: 0, plan: 'small' };
    let request = '';
    let designed = '';
    /** Undo's depth before the wizard changed anything: Undo All goes back to it. */
    let start = state.stack.depth;
    // one window for the whole run, from connecting to the end: the plan, the build, the try and fixes, the improvement
    // rounds and what it all came to (it opens with the first step, after the wizard's own dialog)
    const win = new WaitWindow(doc);
    win.keep();
    void askAi(state, backend, { codeWindowFor: id => getCodeWindow(state, id) }, doc, {
      window: win,
      prompt: async () => {
        start = state.stack.depth;
        const text = await wizardDialog(doc, { description, copy: t => backend.clipboardSetText(t), onRunAndFix: on => { tryIt = on; }, onEffort: e => { effort = e; }, onSoundDesign: on => { soundDesign = on; }, onZFight: on => { zfight = on; },
          onPolish: (rounds, minutes, plan) => { polish = { rounds, minutes, plan }; } });
        request = text ?? '';
        if (text === null) onCancel?.();
        return text;
      },
      // the wizard runs straight through: the build is applied without the preview, the try and the improvement rounds say
      // nothing on the way, and one window at the end tells all of it and asks whether to keep it
      effort: () => effort, plan: true, noPreview: true,
      soundDesign: () => soundDesign, zfight: () => zfight, soundsDesigned: t => { designed = t; },
      // at Thorough and Maximum the plan's test cases are run as well; Keep improving then runs Improve the Program toward the request
      afterApply: async (formId, settings, plan) => {
        const project = state.project;
        const dropped: PlanTest[] = [];
        const said = [`The program is built${plan ? ` from a plan of ${plan.tests.length} test case${plan.tests.length === 1 ? '' : 's'}` : ''}.`];
        if (designed) said.push(designed);
        const tried = tryIt ? await runAndFixAndReport(state, backend, settings, doc, { tests: plan?.tests, request, onDropped: t => dropped.push(t), quiet: true, window: win }) : null;
        if (tried) said.push(tried.report ?? (tried.outcome === 'cancel' ? 'The try was stopped.' : 'The program was tried and ran without run-time errors.'));
        if (polish.rounds && tried?.outcome !== 'cancel' && state.project === project && project.forms.some(f => f.id === formId)) {
          const r = await runImprove(state, backend, settings, doc,
            polishChoices({ request, formId, rounds: polish.rounds, minutes: polish.minutes, effort, tryAfter: tryIt, plan: polish.plan }),
            { suite: polishSuite(plan?.tests ?? [], tried, dropped), title: 'AI Wizard', quiet: true, window: win });
          said.push(r.summary);
        }
        if (state.project !== project || state.mode !== 'design') return;
        if (await wizardDoneIn(win, said) === 'undo') while (state.stack.depth > start && state.stack.undo()) { /* back to before the wizard */ }
      },
    }).finally(() => win.release());
  };
  actions.runTestFix = () => { if (state.mode === 'design' && !state.busy) afterCommit(() => { if (!state.busy) void runTestAndFix(state, backend, doc); }); };
  actions.improveAi = () => { if (state.mode === 'design' && !state.busy) afterCommit(() => { if (!state.busy) void improveWithAi(state, backend, doc); }); };
  actions.aiLog = () => { void showAiLog(doc, text => backend.clipboardSetText(text)); };
  actions.switchAi = () => { void import('../ai/switchDialog').then(async m => { if (await m.switchAiDialog(backend, doc) === 'options') await showOptions(state, backend, doc, 'AI'); }); };
  const recent = new RecentProjects(backend);
  const fc = new FileController(state, backend, doc, recent);
  fc.onProjectReplaced = () => {
    const id = state.project.forms.find(f => f.name === state.project.startupForm)?.id ?? state.project.forms[0]?.id;
    if (id) openDesigner(state, id, env);
  };
  fc.onItemAdded = id => {
    if (state.project.forms.some(f => f.id === id)) openDesigner(state, id, env); else openCodeWindow(state, id, env);
  };
  // a value typed in the Properties window but not yet entered goes into the project first (false: it was invalid). New, Open,
  // Exit and closing the window do so too, so "Save changes?" asks about it instead of the value being lost.
  const committed = () => propsWin?.commitPendingEdit() ?? true;
  fc.commitPendingEdit = committed;
  const afterCommit = (action: () => void) => {
    const stack = state.stack, mode = state.mode;
    const result = committed();
    if (typeof result === 'boolean') { if (result) action(); }
    else void result.then(ok => { if (ok && state.stack === stack && state.mode === mode) action(); });
  };
  actions.aiWizard = async () => {
    if (state.mode !== 'design' || state.busy || !await committed()) return;
    if (await fc.newProject('aiWizard')) runWizard();
  };
  /** Get Started with AI (Help menu, at the first start, or when AI is not set up); "Try it now" opens the AI Wizard on Pong. */
  /** `otherwise`: what to do when "Try it now" ends without the AI Wizard at work (at start: the New Project dialog). */
  const aiGuide = async (otherwise?: () => void): Promise<GuideResult> => {
    const r = await runAiGuide(doc, backend);
    if (r !== 'tryIt') return r;
    if (state.mode === 'design' && !state.busy && await committed() && await fc.newProject('aiWizard')) runWizard(TRY_IT_DESCRIPTION, otherwise);
    else otherwise?.();
    return r;
  };
  actions.aiGuide = () => { if (state.mode === 'design' && !state.busy) void aiGuide(); };
  /** The New Project dialog: a new project of a type (the AI Wizard then asks the AI), or (at start) an existing or recent one.
   *  `open`: File > Recent Projects, the same dialog as Open Project with the Existing and Recent tabs. */
  const chooseProject = async (startup: boolean, open = false): Promise<void> => {
    if (startup || open) await recent.ready();
    const r = await showNewProjectDialog(doc, { startup, open, recent: recent.list });
    if (r.dontShow && state.options.promptForProject) {
      state.setOptions({ promptForProject: false });
      void backend.saveSettings('ide', state.options).catch(() => {});
    }
    const c = r.choice;
    if (!c) return;
    if (c.kind === 'new') { if ((await fc.newProject(c.template)) && c.template === 'aiWizard') runWizard(); }
    else await fc.open(c.kind === 'recent' ? c.path : undefined);
  };
  actions.newProject = () => { if (state.mode === 'design') afterCommit(() => chooseProject(false)); };
  actions.openProject = () => { if (state.mode === 'design') afterCommit(() => fc.open()); };
  actions.recentProjects = () => { if (state.mode === 'design') afterCommit(() => chooseProject(false, true)); };
  actions.openRecent = (path: string) => { if (state.mode === 'design') afterCommit(() => fc.open(path)); };
  // the File menu ends with the recent projects before Exit (built each time it opens, as the list changes)
  const fileItems = menus[0].items;
  Object.defineProperty(menus[0], 'items', {
    get: (): MenuItem[] => {
      const r = recent.list.slice(0, MENU_RECENT).map((p, i): MenuItem => ({
        label: `&${i + 1} ${projectLabel(p)}`, action: () => actions.openRecent?.(p), enabled: () => state.mode === 'design',
      }));
      return r.length ? [...fileItems.slice(0, -1), ...r, { label: '-', separator: true }, ...fileItems.slice(-1)] : fileItems;
    },
  });
  actions.addFile = () => { if (state.mode === 'design') afterCommit(() => fc.addFile()); };
  actions.saveProject = () => afterCommit(() => fc.save());
  actions.saveProjectAs = () => afterCommit(() => fc.saveAs());
  actions.makeApp = () => { if (state.mode === 'design') afterCommit(() => makeAppFlow(state, backend)); };
  actions.exit = () => afterCommit(() => fc.exit());
  backend.onCloseRequested(async () => await committed() && fc.confirmDiscard());
  // Form windows: real Tauri windows in the app, a floating layer over the MDI area in the browser
  const hostFactory = (): FormHost => {
    if (backend.kind === 'tauri') return new TauriFormHost();
    const layer = h('div', { class: 'ide98-runlayer' });
    layout.mdiHost.appendChild(layer);
    const host = new InlineFormHost(layer);
    return Object.assign(host, { dispose: () => { InlineFormHost.prototype.dispose.call(host); layer.remove(); } });
  };
  const askAboutError = (fix: ErrorToFix) => {
    void askAiAboutError(state, backend, fix, { openCode: id => openCodeWindow(state, id, env), end: () => rc.endAndWait(), continueAfterFix: () => rc.start(false) }, doc);
  };
  const rc = new RunController(state, hostFactory, id => openCodeWindow(state, id, env), {
    immediate, doc, readFile: p => backend.readBinaryFile(p), onAskAi: askAboutError,
  });
  run.rc = rc;
  actions.askAiAboutError = () => { const fix = rc.errorToFix(); if (fix) askAboutError(fix); };
  // AI > Ask AI About This Run: pause the program (it breaks at once when it waits for input), then Ask AI in Debug mode
  actions.askAiAboutRun = () => { void (async () => {
    if (state.mode === 'run') {
      rc.breakNow();
      for (let i = 0; i < 40 && state.mode === 'run'; i++) await new Promise(r => setTimeout(r, 50));
    }
    const ctx = rc.runContext();
    if (!ctx) { await messageBox98(doc, { prompt: 'The program could not be paused: it is busy (a message box or a modal form may be open). Try again when it waits for input.', title: 'VibeBasic', buttons: 48 }).catch(() => {}); return; }
    await askAiAboutRun(state, backend, ctx, { openCode: id => openCodeWindow(state, id, env), continueAfterFix: () => rc.start(false) }, doc);
  })(); };
  actions.start = () => afterCommit(() => rc.start(false));
  actions.startFullCompile = () => afterCommit(() => rc.start(true));
  actions.break = () => rc.breakNow();
  actions.end = () => rc.end();
  actions.restart = () => { void rc.restart(); };
  actions.stepInto = () => afterCommit(() => rc.step('into'));   // in design mode these start the program
  actions.stepOver = () => afterCommit(() => rc.step('over'));
  actions.stepOut = () => rc.step('out');
  actions.runToCursor = () => {
    const v = state.activeView;
    const w = v.kind === 'code' ? getCodeWindow(state, v.itemId) : null;
    const item = v.kind === 'code' ? [...state.project.forms, ...state.project.modules].find(x => x.id === v.itemId) : undefined;
    if (w && item) rc.runToCursor(item.name, w.getCursorLine());
  };
  const codeTarget = (): CodeTarget | null => {
    const v = state.activeView;
    const w = v.kind === 'code' ? getCodeWindow(state, v.itemId) : null;
    const item = v.kind === 'code' ? [...state.project.forms, ...state.project.modules].find(x => x.id === v.itemId) : undefined;
    return w && item ? { moduleName: item.name, line: w.getCursorLine(), selection: w.getSelection?.()?.text ?? null, exprAtCursor: w.exprAtCursor?.() ?? null } : null;
  };
  const debugWins = registerDebugActions(state, actions, {
    localsHost: layout.localsHost, watchHost: layout.watchHost, showPane: n => layout.setPaneVisible(n, true), run: rc, code: codeTarget, doc,
  });
  env.dataTip = debugWins.dataTip;
  const menubar = createMenubar(layout.menubarHost, menus);

  const toolbar = createToolbar(layout.toolbarHost, buildToolbarItems(actions, state));
  const readouts = createReadouts(layout.toolbarHost, state);
  createToolbox(layout.toolboxHost, state);
  const tbxPane = layout.panes.toolbox.el;
  const toolboxWin = attachToolboxWindow({
    pane: tbxPane, bar: tbxPane.querySelector(':scope > .title-bar')!, grid: layout.toolboxHost.querySelector('.tbx98-grid')!,
    area: layout.mainArea, save: l => { void backend.saveSettings('toolbox', l).catch(() => {}); },
  });
  void backend.loadSettings<Partial<ToolboxLayout>>('toolbox').then(l => { if (l && typeof l === 'object') toolboxWin.setLayout(l); }).catch(() => {});
  explorer = createProjectExplorer(layout.projectHost, state, env);
  propsWin = createPropertiesWindow(layout.propertiesHost, state, { backend });
  bindShortcuts(menus, window);
  // VB6's right-click menus instead of the WebView's (Toolbox, Project Explorer, designer, code window)
  attachContextMenus(doc, {
    menus, state, actions, hidePane: n => layout.setPaneVisible(n, false),
    copyText: t => { void backend.clipboardSetText(t).catch(() => {}); },
    toolbox: { isDocked: () => toolboxWin.getLayout().docked, setDocked: d => toolboxWin.setLayout({ docked: d }, true) },
  });

  refresh = () => { menubar.refresh(); toolbar.refresh(); readouts.refresh(); };
  const updateTitle = () => fc.updateTitle();
  state.on('project', () => { refresh(); updateTitle(); });
  state.on('mode', () => { refresh(); updateTitle(); });
  state.on('selection', () => refresh());
  state.on('activeView', () => refresh());
  state.on('codeSelection', () => refresh());
  state.on('breakpoints', () => refresh());   // only fires when selected / not selected flips, so no throttle is needed
  updateTitle();
  // the session log (Options > General): runs and breaks, and script errors the IDE did not catch
  let lastMode = state.mode;
  state.on('mode', () => {
    if (state.mode === lastMode) return;
    sessionLog.write('Run', state.mode === 'run' && lastMode === 'design' ? `Start: ${state.project.name}${state.filePath ? ` (${state.filePath})` : ''}`
      : state.mode === 'design' ? 'Ended' : state.mode === 'break' ? 'Paused' : 'Continue');
    lastMode = state.mode;
  });
  state.on('options', () => { if (sessionLog.on !== state.options.sessionLog) void sessionLog.enable(backend, state.options.sessionLog); });
  doc.defaultView?.addEventListener('error', e => sessionLog.write('Error', `${e.message}${e.filename ? ` (${e.filename}:${e.lineno})` : ''}${e.error instanceof Error && e.error.stack ? `
${e.error.stack}` : ''}`));
  doc.defaultView?.addEventListener('unhandledrejection', e => sessionLog.write('Error', `Unhandled: ${e.reason instanceof Error ? e.reason.stack ?? e.reason.message : String(e.reason)}`));
  // Saved IDE options (async; the defaults apply until they arrive)
  void backend.loadSettings<Partial<IdeOptions>>('ide').then(o => {
    if (!o) return;
    state.setOptions(o);
    const f = state.project.forms[0];   // the untouched startup project follows the saved option too
    if (o.requireVariableDeclaration && f && f.code === '' && !state.stack.isDirty) f.code = OPTION_EXPLICIT;
  }).catch(() => {}).finally(() => {
    void sessionLog.enable(backend, state.options.sessionLog);
    void (async () => {
      // Get Started with AI, once, at the first start without an AI model; then the New Project dialog as always (unless the
      // guide ended in "Try it now", which opens the AI Wizard)
      if (o.prompt && state.mode === 'design' && !state.stack.isDirty) {
        const ai = await loadAiSettings(backend).catch(() => null);
        if (ai && shouldOpenAiGuide(state.options, ai)) {
          state.setOptions({ aiGuideShown: true });
          void backend.saveSettings('ide', state.options).catch(() => {});
          if (await aiGuide(() => { if (state.options.promptForProject && state.mode === 'design') void chooseProject(true); }) === 'tryIt') return;
        }
      }
      // the New Project dialog at start: once the saved options are known, and only while the startup project is untouched
      if (o.prompt && state.options.promptForProject && !state.stack.isDirty && state.mode === 'design') void chooseProject(true);
    })();
  });

  openDesigner(state, state.project.forms[0].id, { mdiHost: layout.mdiHost, actions });
  // development only: the menu commands, for screenshots and checks driven from outside
  if (import.meta.env?.DEV) (globalThis as Record<string, unknown>).__vbActions = actions;
  return { state, layout, actions, menus, run: rc, refresh };
}
