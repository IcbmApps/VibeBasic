// @vitest-environment jsdom
// Pictures of a running game for a model that sees pictures: the probe and the game check take them (jsdom has no canvas, so the
// picture itself is replaced), and Ask AI sends them along with its report and with a complaint.
import { afterEach, beforeAll, expect, test, vi } from 'vitest';
import { askAi } from '../../src/ai/askDialog';
import { playGame } from '../../src/ai/gamePlay';
import { probeGame } from '../../src/ai/gameProbe';
import { gameShots, lookAtGame, shotParts } from '../../src/ai/gameShot';
import { registerAiOptionsTab } from '../../src/ai/optionsTab';
import { lastPower } from '../../src/ai/requestDialog';
import type { Backend } from '../../src/backend/backend';
import { IdeState } from '../../src/ide/ideState';
import { newControl, newForm, newProject } from '../../src/model/controls';
import type { Project } from '../../src/model/types';

const PIC = 'data:image/jpeg;base64,AAAA';
beforeAll(() => registerAiOptionsTab({ loadSettings: async () => null, saveSettings: async () => {}, aiListModels: async () => [] } as any));
afterEach(() => { document.body.innerHTML = ''; lastPower.effort = 'normal'; vi.restoreAllMocks(); });

const code = (tick: string[]) => [
  'Option Explicit',
  'Dim player As Sprite',
  'Private Sub Form_Load()',
  '    Set player = Game1.AddSprite("player", "box:32:white", 400, 560)',
  'End Sub',
  'Private Sub Game1_Tick(ByVal DeltaTime As Single)',
  ...tick,
  'End Sub',
].join('\n');
const STILL = code(['    player.VX = 0']);
const STEERS = code(['    player.VX = 0', '    If Game1.KeyDown(vbKeyRight) Then player.VX = 250', '    If Game1.KeyDown(vbKeyLeft) Then player.VX = -250']);

const project = (src: string): Project => {
  const p = newProject();
  p.forms = [newForm('Form1', src)];
  p.startupForm = 'Form1';
  const g = newControl(p.forms[0], 'GameView', { left: 0, top: 0, width: 9600, height: 7200 }, null);
  g.name = 'Game1';
  p.forms[0].controls.push(g);
  return p;
};
const shoot = () => vi.spyOn(gameShots, 'take').mockImplementation((box, id) => (box.querySelector(`[data-control-id="${id}"] canvas`) ? PIC : null));

test('the probe and the game check take pictures only when asked, and say what each shows', async () => {
  const take = shoot();
  const p = project(STEERS);
  const plain = await probeGame(p, {} as Backend, document, 'click the player', { formName: 'Form1', warmupMs: 100, stepMs: 50 });
  expect(plain?.shots).toBeUndefined();
  expect(take).not.toHaveBeenCalled();
  const probed = await probeGame(p, {} as Backend, document, 'click the player', { formName: 'Form1', warmupMs: 100, stepMs: 50, pictures: true });
  expect(probed?.shots?.map(s => s.label)).toEqual(['The game 0.1 s after it started, before any input', expect.stringMatching(/^The game after the last action \(Left click/)]);
  const played = await playGame(p, {} as Backend, document, 'Move left and right with the arrow keys.', { formName: 'Form1', warmupMs: 100, holdMs: 100, pictures: true });
  expect(played?.shots?.map(s => s.label)).toEqual(['The game 0.1 s after it started, before any key', 'The game right after held left for 0.1 s']);
  expect(await lookAtGame(p, {} as Backend, document, { formName: 'Form1', warmupMs: 50 })).toBe(PIC);
  expect(shotParts(played!.shots!)[1]).toEqual({ type: 'image_url', image_url: { url: PIC } });
}, 20000);

test('without a canvas (or a readable one) there are no pictures', async () => {
  const played = await playGame(project(STEERS), {} as Backend, document, 'arrow keys', { formName: 'Form1', warmupMs: 100, holdMs: 100, pictures: true });
  expect(played?.shots).toBeUndefined();
});

function setup(settings: Record<string, unknown> = {}) {
  const p = project(STILL);
  const s = new IdeState(p);
  const f = p.forms[0];
  s.setActiveView({ kind: 'code', itemId: f.id });
  const w = { getSource: () => f.code, getCursorLine: () => 7, applyChange: vi.fn((a: number, b: number, t: string) => { f.code = f.code.slice(0, a) + t + f.code.slice(b); }) };
  const answers = [code(['    player.VX = 0', "    ' keys come later"]), STEERS];
  let i = 0;
  const b = {
    loadSettings: async () => ({ baseUrl: 'http://x/v1', model: 'm', apiKey: '', ...settings }),
    saveSettings: async () => {}, aiListModels: async () => [],
    aiChat: vi.fn(async () => `\`\`\`vb\n${answers[Math.min(i++, answers.length - 1)]}\n\`\`\``),
  } as unknown as Backend & { aiChat: ReturnType<typeof vi.fn> };
  return { s, f, w, b };
}
const btn = (label: string) => [...document.querySelectorAll<HTMLButtonElement>('.dlg98 button')].find(x => x.textContent === label);
const text = () => [...document.querySelectorAll('.dlg98')].map(d => d.textContent).join('|');
async function ask(prompt: string) {
  await vi.waitFor(() => expect(btn('Ask AI')).toBeTruthy());
  (document.querySelector('.ai-prompt') as HTMLTextAreaElement).value = prompt;
  btn('Ask AI')!.click();
}
/** The pictures of the last message of AI call `n`, with the line before each. */
const pictures = (b: { aiChat: ReturnType<typeof vi.fn> }, n: number) => {
  const msgs = b.aiChat.mock.calls[n][3] as { content: string | { type: string; text?: string }[] }[];
  const last = msgs[msgs.length - 1].content;
  if (typeof last === 'string') return [];
  return last.flatMap((x, i) => (x.type === 'image_url' ? [last[i - 1]?.text?.trim() ?? ''] : []));
};

test('Ask AI: the complaint of the game check carries the pictures of the game to a model that sees pictures', async () => {
  shoot();
  const { s, f, w, b } = setup({ vision: true });
  const p = askAi(s, b, { codeWindowFor: () => w as any });
  await ask('Move the player left and right with the arrow keys.');
  await vi.waitFor(() => expect(text()).toContain('AI Suggestion'), { timeout: 10000 });
  expect(pictures(b, 0)).toEqual([]);
  expect(pictures(b, 1)).toEqual(['The game 0.8 s after it started, before any key:', 'The game right after held left for 0.6 s:']);
  btn('OK')!.click();
  await p;
  expect(f.code).toContain('vbKeyRight');
}, 30000);

test('Ask AI: no game pictures for a model that does not see pictures, or with Send form picture Off', async () => {
  shoot();
  for (const settings of [{ vision: false }, { vision: true, formPicture: 'off' }]) {
    const { s, w, b } = setup(settings);
    const p = askAi(s, b, { codeWindowFor: () => w as any });
    await ask('Move the player left and right with the arrow keys.');
    await vi.waitFor(() => expect(text()).toContain('AI Suggestion'), { timeout: 10000 });
    expect(b.aiChat).toHaveBeenCalledTimes(2);
    expect(pictures(b, 1)).toEqual([]);
    btn('Cancel')!.click();
    await p;
    document.body.innerHTML = '';
  }
}, 40000);

test('no picture while the window is hidden, or from a canvas never painted at its size (it would show an old frame)', () => {
  const box = document.body.appendChild(document.createElement('div'));
  box.innerHTML = '<div data-control-id="g1"><canvas></canvas></div>';
  const cv = box.querySelector('canvas')!;
  cv.width = 640; cv.height = 480;
  Object.defineProperty(cv, 'clientWidth', { value: 640, configurable: true });
  Object.defineProperty(cv, 'clientHeight', { value: 480, configurable: true });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage() {} } as any);
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue(PIC);
  expect(gameShots.take(box, 'g1')).toBe(PIC);
  const hidden = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
  expect(gameShots.take(box, 'g1')).toBeNull();
  hidden.mockRestore();
  cv.width = 300; cv.height = 150;   // the size of a canvas that was never painted
  expect(gameShots.take(box, 'g1')).toBeNull();
});
