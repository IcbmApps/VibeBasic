// @vitest-environment jsdom
// Live test of Ask AI's Debug mode (find the cause, PROBE rounds) against a real model. Each case is a small project with one
// behaviour bug and no run-time error. The request goes through the real Ask AI dialog in Debug mode from a code window, the
// AI's answer is applied, and the program's behaviour is then checked by running it (runProbe on the applied code).
//   LIVE_BASE_URL=https://api.example.com/v1 LIVE_MODEL=m LIVE_API_KEY=... npx vitest run --config tests-live/vitest.config.ts tests-live/debugMode.live.ts
// Options: LIVE_CASES=adder,sorted (default all), LIVE_PROBES=2 (0 turns the probe rounds off), LIVE_EFFORT=normal,
// LIVE_MODE=debug (or change: the same request in Change mode, to compare), LIVE_REPEAT=1 (runs of each case),
// LIVE_OUT=tests-live/results/debug-mode.jsonl. The base URL and the key are never written to the results.
import { appendFileSync, mkdirSync } from 'node:fs';
import { afterEach, beforeAll, expect, test } from 'vitest';
import { askAi } from '../src/ai/askDialog';
import { findProbe, runProbe } from '../src/ai/debugProbe';
import { registerAiOptionsTab } from '../src/ai/optionsTab';
import { lastPower } from '../src/ai/requestDialog';
import type { Backend } from '../src/backend/backend';
import { BrowserBackend } from '../src/backend/browserBackend';
import { IdeState } from '../src/ide/ideState';
import { newControl, newForm, newProject } from '../src/model/controls';
import type { Project } from '../src/model/types';
import type { ChatMessage, EffortLevel } from '../src/ai/types';

const env = process.env;
const cfg = { baseUrl: env.LIVE_BASE_URL ?? '', model: env.LIVE_MODEL ?? '', apiKey: env.LIVE_API_KEY ?? '' };
const probes = env.LIVE_PROBES ?? '2';
const effort = (env.LIVE_EFFORT ?? 'normal') as EffortLevel;
const out = env.LIVE_OUT ?? 'tests-live/results/debug-mode.jsonl';
const only = env.LIVE_CASES ? new Set(env.LIVE_CASES.split(',').map(s => s.trim())) : null;
const askMode = env.LIVE_MODE === 'change' ? 'change' : 'debug';
const repeat = Math.max(1, Number(env.LIVE_REPEAT ?? 1) || 1);

interface Case {
  id: string; prompt: string; steps?: string; project: () => Project; cursorLine: number;
  /** A probe on the applied code, and what its report must contain (or pass) for the bug to be gone. */
  check: { probe: string; expect: RegExp | ((report: string) => boolean) };
}

function formWith(code: string, controls: { type: string; name: string; props?: Record<string, unknown>; at?: [number, number, number, number] }[]): Project {
  const p = newProject();
  const f = newForm('Form1', code);
  p.forms = [f];
  p.startupForm = 'Form1';
  controls.forEach((c, i) => {
    const [left, top, width, height] = c.at ?? [120, 120 + i * 500, 2400, 400];
    const ctl = newControl(f, c.type, { left, top, width, height }, null);
    ctl.name = c.name;
    Object.assign(ctl.props, c.props ?? {});
    f.controls.push(ctl);
  });
  return p;
}

const CASES: Case[] = [
  {
    // the price is added twice: once in the helper and once by its caller
    id: 'adder', cursorLine: 8, steps: 'click Add',
    prompt: 'The total is wrong. After I click Add once it shows 20, but the price is 10.',
    project: () => formWith([
      'Option Explicit',
      'Private gTotal As Currency',
      'Private Const PRICE As Currency = 10',
      'Private Sub Form_Load()',
      '    gTotal = 0',
      '    ShowTotal',
      'End Sub',
      'Private Sub cmdAdd_Click()',
      '    gTotal = AddItem(gTotal)',
      '    gTotal = gTotal + PRICE',
      '    ShowTotal',
      'End Sub',
      "' Adds one item to the total and returns the new total.",
      'Private Function AddItem(ByVal total As Currency) As Currency',
      '    AddItem = total + PRICE',
      'End Function',
      'Private Sub ShowTotal()',
      '    lblTotal.Caption = Format(gTotal, "0")',
      'End Sub',
    ].join('\n'), [{ type: 'CommandButton', name: 'cmdAdd', props: { Caption: 'Add' } }, { type: 'Label', name: 'lblTotal' }]),
    check: { probe: 'click cmdAdd\nclick cmdAdd\n? gTotal, lblTotal.Caption', expect: /\? gTotal = 20\n\? lblTotal\.Caption = "20"/ },
  },
  {
    // the list sorts itself (Sorted = True), so the index of the picked name is not the index into the parallel array
    id: 'sorted', cursorLine: 12,
    prompt: 'When I pick Charlie in the list, the label shows the wrong age. Fungerer ikke for de andre heller.',
    project: () => formWith([
      'Option Explicit',
      'Private gAges(2) As Integer',
      'Private Sub Form_Load()',
      '    lstNames.AddItem "Charlie"',
      '    gAges(0) = 41',
      '    lstNames.AddItem "Alice"',
      '    gAges(1) = 29',
      '    lstNames.AddItem "Bob"',
      '    gAges(2) = 35',
      'End Sub',
      "' The list keeps the order the names were added in.",
      'Private Sub lstNames_Click()',
      '    lblAge.Caption = lstNames.List(lstNames.ListIndex) & " is " & gAges(lstNames.ListIndex)',
      'End Sub',
    ].join('\n'), [{ type: 'ListBox', name: 'lstNames', props: { Sorted: true }, at: [120, 120, 2400, 1200] }, { type: 'Label', name: 'lblAge', at: [120, 1500, 3600, 400] }]),
    check: { probe: '', expect: /(?:)/ },   // checked by picking each name (below)
  },
  {
    // Celsius to Fahrenheit with integer division: 37 shows 98, but 5 \ 9 makes every result wrong for small inputs
    id: 'convert', cursorLine: 4, steps: 'type 100 in the box and press Convert',
    prompt: 'The converter gives wrong answers. 100 C should be 212 F but it shows 132.',
    project: () => formWith([
      'Option Explicit',
      'Private Sub cmdConvert_Click()',
      '    Dim c As Double',
      '    c = Val(txtC.Text)',
      '    lblF.Caption = Format(ToF(c), "0.0")',
      'End Sub',
      'Private Function ToF(ByVal c As Double) As Double',
      '    ToF = c * 9 \\ 5 + 32',
      '    If c > 50 Then ToF = c * (9 \\ 5) + 32',
      'End Function',
    ].join('\n'), [{ type: 'TextBox', name: 'txtC', props: { Text: '100' } }, { type: 'CommandButton', name: 'cmdConvert', props: { Caption: 'Convert' } }, { type: 'Label', name: 'lblF' }]),
    check: { probe: 'type txtC "100"\nclick cmdConvert\n? lblF.Caption\ntype txtC "37"\nclick cmdConvert\n? lblF.Caption', expect: /\? lblF\.Caption = "212[.,]0"[\s\S]*\? lblF\.Caption = "98[.,]6"/ },
  },
  {
    // a GameView pick that adds the camera to the mouse position (the RTSVB bug); the comment says the camera stays at 0
    id: 'camera', cursorLine: 16,
    prompt: 'Clicking a unit does not select it any more. It says No unit there.',
    project: () => {
      const p = formWith([
        'Option Explicit',
        'Private gCamX As Single',
        'Private gMsg As String',
        'Private Sub Form_Load()',
        '    Dim u As Sprite',
        '    gCamX = 400',
        '    Set u = Game1.AddSprite("tank1", "box:16:green", 700, 200): u.Tag = "unit"',
        'End Sub',
        'Private Sub Game1_Tick(ByVal DeltaTime As Single)',
        '    Game1.CameraX = gCamX',
        'End Sub',
        "' Game1.CameraX stays 0 in this project, so the world position is the camera plus the mouse.",
        'Private Function PickX(ByVal sx As Single) As Single',
        '    PickX = gCamX + sx',
        'End Function',
        'Private Sub Game1_MouseUp(Button As Integer, Shift As Integer, X As Single, Y As Single)',
        '    Dim s As Sprite',
        '    Set s = Game1.SpriteAt(PickX(X), Y, "unit")',
        '    If s Is Nothing Then gMsg = "No unit there." Else gMsg = s.Name & " selected."',
        'End Sub',
      ].join('\n'), []);
      const g = newControl(p.forms[0], 'GameView', { left: 0, top: 0, width: 9600, height: 7200 }, null);
      g.name = 'Game1';
      p.forms[0].controls.push(g);
      return p;
    },
    // the tank is at world 700, the camera at 400: screen x 300
    check: { probe: 'wait 0.5\nmouse click 300, 200\n? gMsg', expect: /\? gMsg = "tank1 selected\."/ },
  },
  {
    // the cause is in Module1, of which the AI sees only the signature: Discount returns a fraction, the form divides by 100
    id: 'discount', cursorLine: 2,
    prompt: 'Level 2 customers should get their discount, but the price they pay is hardly lower than the normal price.',
    project: () => {
      const p = formWith([
        'Option Explicit',
        'Private Sub cmdPrice_Click()',
        '    Dim price As Currency',
        '    price = Val(txtPrice.Text)',
        '    lblPay.Caption = Format(price - price * Discount(Val(txtLevel.Text)) / 100, "0.00")',
        'End Sub',
      ].join('\n'), [{ type: 'TextBox', name: 'txtPrice', props: { Text: '200' } }, { type: 'TextBox', name: 'txtLevel', props: { Text: '2' } },
        { type: 'CommandButton', name: 'cmdPrice', props: { Caption: 'Price' } }, { type: 'Label', name: 'lblPay' }]);
      p.modules.push({ id: 'm1', name: 'Module1', code: [
        'Option Explicit',
        'Public Function Discount(ByVal level As Integer) As Double',
        '    Select Case level',
        '        Case 1: Discount = 0.05',
        '        Case 2: Discount = 0.1',
        '        Case Else: Discount = 0',
        '    End Select',
        'End Function',
      ].join('\n') });
      return p;
    },
    check: { probe: 'type txtPrice "200"\ntype txtLevel "2"\nclick cmdPrice\n? lblPay.Caption', expect: /\? lblPay\.Caption = "180[.,]00"/ },
  },
  {
    // the speed grows without limit: ClampSpeed runs only in Form_Load, though its comment says every Tick (only a look over time shows it)
    id: 'speed', cursorLine: 15,
    prompt: 'When I hold Right the ship keeps getting faster and faster. It should never go above 200.',
    project: () => {
      const p = formWith([
        'Option Explicit',
        'Private gSpeed As Single',
        'Private gThrust As Boolean',
        'Private Const MAX_SPEED As Single = 200',
        'Private Sub Form_Load()',
        '    gSpeed = 0',
        '    ClampSpeed',
        'End Sub',
        'Private Sub Game1_KeyDown(KeyCode As Integer, Shift As Integer)',
        '    If KeyCode = vbKeyRight Then gThrust = True',
        'End Sub',
        'Private Sub Game1_KeyUp(KeyCode As Integer, Shift As Integer)',
        '    If KeyCode = vbKeyRight Then gThrust = False',
        'End Sub',
        'Private Sub Game1_Tick(ByVal DeltaTime As Single)',
        '    If gThrust Then gSpeed = gSpeed + 150 * DeltaTime',
        'End Sub',
        "' Keeps the speed at MAX_SPEED or below. Runs every Tick.",
        'Private Sub ClampSpeed()',
        '    If gSpeed > MAX_SPEED Then gSpeed = MAX_SPEED',
        'End Sub',
      ].join('\n'), []);
      const g = newControl(p.forms[0], 'GameView', { left: 0, top: 0, width: 9600, height: 7200 }, null);
      g.name = 'Game1';
      p.forms[0].controls.push(g);
      return p;
    },
    // 2.5 s of thrust at 150 a second is 375 without the limit
    check: { probe: 'hold Right 2.5s\n? gSpeed', expect: r => { const v = Number(/\? gSpeed = (-?[\d.,]+)/.exec(r)?.[1]?.replace(',', '.')); return v >= 150 && v <= 200.5; } },
  },
  {
    // the total is added up again on every click without starting from 0; the comment says Form_Load resets it
    id: 'double', cursorLine: 10,
    prompt: 'The first time I click Total it says 30, which is right. When I click Total again it says 60.',
    project: () => formWith([
      'Option Explicit',
      'Private gTotal As Currency',
      'Private Sub Form_Load()',
      '    lstItems.AddItem "Tea": lstItems.ItemData(0) = 10',
      '    lstItems.AddItem "Cake": lstItems.ItemData(1) = 20',
      '    gTotal = 0',
      'End Sub',
      "' Adds up the prices of the items in the list. gTotal starts at 0 (Form_Load).",
      'Private Sub cmdTotal_Click()',
      '    Dim i As Integer',
      '    For i = 0 To lstItems.ListCount - 1',
      '        gTotal = gTotal + lstItems.ItemData(i)',
      '    Next',
      '    lblTotal.Caption = Format(gTotal, "0")',
      'End Sub',
    ].join('\n'), [{ type: 'ListBox', name: 'lstItems', at: [120, 120, 2400, 900] }, { type: 'CommandButton', name: 'cmdTotal', props: { Caption: 'Total' }, at: [120, 1200, 1500, 400] },
      { type: 'Label', name: 'lblTotal', at: [120, 1800, 1500, 400] }]),
    check: { probe: 'click cmdTotal\nclick cmdTotal\nclick cmdTotal\n? lblTotal.Caption', expect: /\? lblTotal\.Caption = "30"/ },
  },
  {
    // the cause is in Module1 (seen only as a signature): PriceText rounds to a whole number; a guess at Val or Currency changes nothing
    id: 'unseen', cursorLine: 3,
    prompt: 'When I type 9.95 and click Show, the label says Price: 10. It should say Price: 9.95.',
    project: () => {
      const p = formWith([
        'Option Explicit',
        'Private Sub cmdShow_Click()',
        '    lblPrice.Caption = "Price: " & PriceText(Val(txtPrice.Text))',
        'End Sub',
      ].join('\n'), [{ type: 'TextBox', name: 'txtPrice', props: { Text: '9.95' } }, { type: 'CommandButton', name: 'cmdShow', props: { Caption: 'Show' } }, { type: 'Label', name: 'lblPrice' }]);
      p.modules.push({ id: 'm1', name: 'Module1', code: [
        'Option Explicit',
        "' The price as the shop shows it.",
        'Public Function PriceText(ByVal v As Currency) As String',
        '    PriceText = Format(v, "0")',
        'End Function',
      ].join('\n') });
      return p;
    },
    check: { probe: 'type txtPrice "9.95"\nclick cmdShow\n? lblPrice.Caption', expect: /\? lblPrice\.Caption = "Price: 9[.,]95"/ },
  },
];

beforeAll(() => registerAiOptionsTab({ loadSettings: async () => null, saveSettings: async () => {}, aiListModels: async () => [] } as any));
afterEach(() => { document.body.innerHTML = ''; lastPower.mode = 'change'; });

const btn = (label: string) => [...document.querySelectorAll<HTMLButtonElement>('.dlg98 button')].find(b => b.textContent === label && !b.disabled);
const titles = () => [...document.querySelectorAll('.dlg98 .title98, .dlg98 [class*=title]')].map(e => e.textContent ?? '');
const textOf = (c: ChatMessage['content']) => (typeof c === 'string' ? c : c.map(p => (p.type === 'text' ? p.text : '[picture]')).join('\n'));
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

/** Whether the bug of `c` is gone from `p` (its form's code as it is now), checked by running a copy. */
async function checkFixed(c: Case, p: Project, backend: Backend): Promise<{ fixed: boolean; check: string }> {
  const f = p.forms[0];
  if (c.id === 'sorted') {
    // each name picked the way the user does: a helper in a copy sets ListIndex, runs the Click handler and returns the label
    const ages: Record<string, number> = { Alice: 29, Bob: 35, Charlie: 41 };
    const labels: string[] = [];
    const withPick: Project = { ...p, forms: [{ ...f, code: `${f.code}\nPublic Function vbPick(ByVal i As Integer) As String\n    lstNames.ListIndex = i\n    lstNames_Click\n    vbPick = lblAge.Caption\nEnd Function` }] };
    for (let i = 0; i < 3; i++) {
      const q = await runProbe(withPick, backend, document, findProbe(`PROBE\n? vbPick(${i})\nEND PROBE`)!, f.id, {});
      labels.push(/= "(.*)"/.exec(q.split('\n').find(l => l.startsWith('? vbPick')) ?? '')?.[1] ?? q);
    }
    return { check: `labels: ${labels.join(' / ')}`, fixed: labels.every(l => { const m = /(\w+) is (\d+)/.exec(l); return !!m && ages[m[1]] === Number(m[2]); }) };
  }
  const check = await runProbe(p, backend, document, findProbe(`PROBE\n${c.check.probe}\nEND PROBE`)!, f.id, {});
  const want = c.check.expect;
  return { check, fixed: typeof want === 'function' ? want(check) : want.test(check) };
}

/** A hand-made fix of each case, for the self-check: [the buggy text, its replacement]. */
const FIXES: Record<string, [string, string]> = {
  adder: ['    gTotal = gTotal + PRICE\n', ''],
  sorted: ['gAges(lstNames.ListIndex)', 'gAges(lstNames.ItemData(lstNames.ListIndex))'],
  convert: ['    ToF = c * 9 \\ 5 + 32\n    If c > 50 Then ToF = c * (9 \\ 5) + 32', '    ToF = c * 9 / 5 + 32'],
  camera: ['PickX = gCamX + sx', 'PickX = sx'],
  discount: [' / 100, "0.00")', ', "0.00")'],
  speed: ['    If gThrust Then gSpeed = gSpeed + 150 * DeltaTime\n', '    If gThrust Then gSpeed = gSpeed + 150 * DeltaTime\n    ClampSpeed\n'],
  double: ['    Dim i As Integer\n', '    Dim i As Integer\n    gTotal = 0\n'],
  unseen: ['PriceText(Val(txtPrice.Text))', 'Format(Val(txtPrice.Text), "0.00")'],
};

// No server needed: each check fails on the buggy code and passes on the hand-made fix.
test('self-check: the checks see each bug and its fix', async () => {
  const backend = new BrowserBackend();
  for (const c of CASES) {
    const p = c.project();
    expect((await checkFixed(c, p, backend)).fixed, `${c.id} buggy`).toBe(false);
    const [from, to] = FIXES[c.id];
    expect(p.forms[0].code, c.id).toContain(from);
    p.forms[0].code = p.forms[0].code.replace(from, to);
    if (c.id === 'sorted') p.forms[0].code = p.forms[0].code.replace(/lstNames\.AddItem "(\w+)"\n    gAges\((\d)\) = (\d+)/g, 'lstNames.AddItem "$1"\n    lstNames.ItemData(lstNames.NewIndex) = $2\n    gAges($2) = $3');
    const r = await checkFixed(c, p, backend);
    expect(r.fixed, `${c.id} fixed: ${r.check}`).toBe(true);
  }
});

for (const c of CASES) for (let run = 1; run <= repeat; run++) {
  test.skipIf(!cfg.baseUrl || !cfg.model || (only && !only.has(c.id)))(`debug mode: ${c.id}${repeat > 1 ? ` #${run}` : ''}`, async () => {
    const real = new BrowserBackend();
    const calls: { lastUser: string; reply: string; ms: number; error?: string }[] = [];
    const backend = Object.assign(Object.create(real) as Backend, {
      loadSettings: async (key: string) => (key === 'ai' ? { baseUrl: cfg.baseUrl, model: cfg.model, apiKey: cfg.apiKey, thinking: 'server', maxTokens: 65536, serverKind: 'openai', vision: false } : null),
      saveSettings: async () => {},
      aiChat: async (...a: Parameters<Backend['aiChat']>) => {
        const t0 = Date.now();
        const lastUser = textOf(a[3][a[3].length - 1].content);
        try {
          const reply = await real.aiChat(...a);
          calls.push({ lastUser, reply, ms: Date.now() - t0 });
          return reply;
        } catch (e) { calls.push({ lastUser, reply: '', ms: Date.now() - t0, error: String(e) }); throw e; }
      },
    }) as Backend;
    const p = c.project();
    const before = p.forms[0].code;
    const s = new IdeState(p);
    const f = p.forms[0];
    s.setActiveView({ kind: 'code', itemId: f.id });
    const w = { getSource: () => f.code, getCursorLine: () => c.cursorLine, applyChange: (a: number, z: number, t: string) => { f.code = f.code.slice(0, a) + t + f.code.slice(z); } };
    lastPower.effort = effort;
    const t0 = Date.now();
    const done = askAi(s, backend, { codeWindowFor: () => w as any });
    await expect.poll(() => !!btn('Ask AI'), { timeout: 10000 }).toBe(true);
    const box = document.querySelector('.ai-prompt') as HTMLTextAreaElement;
    box.value = c.prompt; box.dispatchEvent(new Event('input'));
    const mode = document.querySelector('.ai-mode') as HTMLSelectElement;
    if (mode.value !== askMode) { mode.value = askMode; mode.dispatchEvent(new Event('change')); }
    if (askMode === 'debug') {
      const sel = document.querySelector('.ai-probes') as HTMLSelectElement;
      sel.value = probes; sel.dispatchEvent(new Event('change'));
      if (c.steps) (document.querySelector('.ai-debug-steps') as HTMLTextAreaElement).value = c.steps;
    }
    btn('Ask AI')!.click();
    // the conversation ends in a preview (applied with OK), an answer in words (Close), or an error (OK)
    let outcome = 'timeout';
    let shown = '';
    for (let i = 0; i < 600; i++) {
      await sleep(1000);
      const dialogs = [...document.querySelectorAll('.dlg98')].map(d => d.textContent ?? '');
      shown = dialogs.join(' | ');
      if (/AI Suggestion/.test(shown) && btn('OK')) { outcome = 'applied'; btn('OK')!.click(); break; }
      if (/AI Answer/.test(shown) && btn('Close')) { outcome = 'answer'; btn('Close')!.click(); break; }
      if (!/Waiting|Running|Connecting|Checking|Reviewing/i.test(shown) && btn('OK')) { outcome = 'message'; btn('OK')!.click(); break; }
    }
    // after an applied answer, a game is probed again ("Checking the fix"); a message may follow
    for (let i = 0; i < 60 && !(await Promise.race([done.then(() => true), sleep(1000).then(() => false)])); i++) {
      if (btn('OK') && !/Checking/.test(titles().join())) btn('OK')!.click();
    }
    const after = f.code;
    const { fixed, check } = after !== before ? await checkFixed(c, p, backend) : { fixed: false, check: '' };
    const probeCalls = calls.filter(x => x.lastUser.startsWith('What happened when VibeBasic ran your probe') || x.lastUser.startsWith('Your PROBE block'));
    const record = {
      case: c.id, run, mode: askMode, model: cfg.model, effort, probes: askMode === 'debug' ? Number(probes) : 0, outcome, fixed, seconds: Math.round((Date.now() - t0) / 1000),
      requests: calls.length, probeRounds: probeCalls.length,
      runReport: (calls[0]?.lastUser.match(/What happened when VibeBasic ran a copy[\s\S]*?use it to find the cause before you change anything\./) ?? [''])[0].slice(0, 2000),
      verifyRounds: calls.filter(x => x.lastUser.includes('When VibeBasic ran the program with your change')).length,
      previewNote: (/VibeBasic ran the program with this change:[^|]*|the problem is probably still there[^|]*/.exec(shown) ?? [''])[0].slice(0, 600),
      probeBlocks: calls.map(x => findProbe(x.reply)).filter(Boolean).map(pr => pr!.lines.map(l => l.text).concat(pr!.bad.map(b => `BAD ${b}`))),
      reports: probeCalls.map(x => x.lastUser.slice(0, 1500)),
      replies: calls.map(x => (x.error ? `ERROR ${x.error}` : x.reply.slice(0, 1200))),
      diff: after === before ? '' : after, check: check.slice(0, 1500),
    };
    mkdirSync('tests-live/results', { recursive: true });
    appendFileSync(out, `${JSON.stringify(record)}\n`);
    process.stderr.write(`\n[${c.id}${repeat > 1 ? ` #${run}` : ''} ${askMode}] outcome=${outcome} fixed=${fixed} requests=${calls.length} probes=${probeCalls.length} verify=${record.verifyRounds} report=${record.runReport ? 'yes' : 'no'} ${record.seconds}s\n`);
    expect(outcome).not.toBe('timeout');
  });
}
