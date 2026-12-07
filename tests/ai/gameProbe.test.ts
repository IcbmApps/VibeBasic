// @vitest-environment jsdom
import { afterEach, expect, test } from 'vitest';
import { probeGame, probeOutcome, probeText, wantsProbe } from '../../src/ai/gameProbe';
import type { Backend } from '../../src/backend/backend';
import { newControl, newForm, newProject } from '../../src/model/controls';
import type { Project } from '../../src/model/types';

afterEach(() => { document.body.innerHTML = ''; });

/** A small RTS: the camera scrolls down to the base, and the click picks the unit nearest to the point (camera added: the bug). */
const rts = (pick: string): Project => {
  const p = newProject();
  p.forms = [newForm('Form1', [
    'Option Explicit',
    'Private gCamY As Single',
    'Private gMsg As String',
    'Private gSelected As String',
    'Private gTicks As Long',
    'Private Sub Form_Load()',
    '    Game1.WorldWidth = 800: Game1.WorldHeight = 1600',
    '    gCamY = 1200',
    '    Game1.CameraY = gCamY',
    '    Dim u As Sprite',
    '    Set u = Game1.AddSprite("tank1", "box:16:green", 200, 1400): u.Tag = "unit"',
    '    Set u = Game1.AddSprite("tank2", "box:16:green", 260, 1420): u.Tag = "unit"',
    '    Set u = Game1.AddSprite("rock", "box:16:gray", 600, 100)',
    'End Sub',
    'Private Sub Game1_Tick(ByVal DeltaTime As Single)',
    '    gTicks = gTicks + 1',
    'End Sub',
    'Private Sub Game1_MouseUp(Button As Integer, Shift As Integer, X As Single, Y As Single)',
    `    Dim wy As Single: wy = ${pick}`,
    '    Dim s As Sprite',
    '    Set s = Game1.SpriteAt(X, wy, "unit")',
    '    If s Is Nothing Then gMsg = "No unit there." Else gMsg = s.Name & " selected.": gSelected = s.Name',
    'End Sub',
  ].join('\n'))];
  p.startupForm = 'Form1';
  const g = newControl(p.forms[0], 'GameView', { left: 0, top: 0, width: 9600, height: 7200 }, null);
  g.name = 'Game1';
  p.forms[0].controls.push(g);
  return p;
};
const backend = {} as Backend;
const fast = { warmupMs: 200, stepMs: 120 };

test('only GameView forms and requests about the mouse (or asked again) get a probe', () => {
  const p = rts('Y');
  expect(wantsProbe(p.forms[0], 'unit selection does not work')).toBe(true);
  expect(wantsProbe(p.forms[0], 'klikk på en enhet gjør ingenting')).toBe(true);
  expect(wantsProbe(p.forms[0], 'make the tanks green')).toBe(false);
  expect(wantsProbe(p.forms[0], 'make the tanks green', true)).toBe(true);
  expect(wantsProbe(newProject().forms[0], 'click')).toBe(false);
});

test('the probe shows that the click lands on the unit but the code misses it (the camera added again)', async () => {
  const r = await probeGame(rts('Y + gCamY'), backend, document, 'clicking a unit does not select it', fast);
  expect(r).not.toBeNull();
  const text = probeText(r!);
  // the camera as the control keeps it: 1200 is clamped to the world (1600 - 480)
  expect(text).toContain('Game1: screen 640 x 480 px, CameraX = 0, CameraY = 1120, Zoom = 1, world 800 x 1600.');
  expect(text).toContain('Sprites in view (2 of 3; name, tag: world X, Y):\n  tank2, unit: 260, 1420\n  tank1, unit: 200, 1400');
  expect(text).not.toContain('rock');   // not in view
  // the sprite nearest the middle of the screen is clicked
  expect(text).toMatch(/Left click at screen \(260, 300\) on sprite "tank2" \(tag unit\) at world 260, 1420:\n  Game1_MouseDown and _MouseUp got Button = 1, X = 260, Y = 1420 \(world positions\)/);
  expect(text).toContain('gMsg "" -> "No unit there."');
  expect(text).not.toContain('gTicks');   // changes every Tick
  // fixed: the same click selects the unit, so the outcome differs
  const fixed = await probeGame(rts('Y'), backend, document, 'clicking a unit does not select it', fast);
  expect(probeText(fixed!)).toContain('gMsg "" -> "tank2 selected."');
  expect(probeOutcome(fixed!)).not.toBe(probeOutcome(r!));
  expect(probeOutcome(await probeGame(rts('Y + gCamY'), backend, document, 'clicking a unit does not select it', fast) as any)).toBe(probeOutcome(r!));
});

test('a drag and a right click when the request is about them; a run-time error is reported', async () => {
  const r = await probeGame(rts('Y'), backend, document, 'drag to select several units, then right-click to move them', fast);
  expect(r!.actions.map(a => a.what.split(' at ')[0].split(' from ')[0])).toEqual(['Left click', 'Left drag', 'Right click']);
  expect(r!.actions[1].what).toContain('around 2 sprites');
  const bad = await probeGame(rts('Y / 0'), backend, document, 'click a unit', fast);
  expect(probeText(bad!)).toMatch(/It stopped with run-time error 11 \(Division by zero\) in Game1_MouseUp, line 19\./);
});

test('no GameView: no probe', async () => {
  expect(await probeGame(newProject(), backend, document, 'click')).toBeNull();
});

test('a 3D shooter: the probe clicks the crosshair, names what ObjectAt finds there, and says what changed', async () => {
  const p = newProject();
  p.forms = [newForm('Form1', [
    'Option Explicit',
    'Private gScore As Long',
    'Private Sub Form_Load()',
    '    Dim o As Object3D',
    '    Set o = Game3D1.AddObject("player", "box:0.6x1.8x0.6:blue", 0, , 0)',
    '    Game3D1.FirstPerson o',
    '    Set o = Game3D1.AddObject("enemy1", "cube:2:red", 0, 1.5, 10): o.Tag = "enemy"',
    'End Sub',
    'Private Sub Game3D1_MouseDown(Button As Integer, Shift As Integer, X As Single, Y As Single)',
    '    Dim hit As Object3D',
    '    Set hit = Game3D1.ObjectAt(X, Y)',
    '    If Not hit Is Nothing Then If hit.Tag = "enemy" Then gScore = gScore + 100',
    'End Sub',
  ].join('\n'))];
  p.startupForm = 'Form1';
  const g = newControl(p.forms[0], 'Game3DView', { left: 0, top: 0, width: 4800, height: 3600 }, null);
  g.name = 'Game3D1';
  p.forms[0].controls.push(g);
  expect(wantsProbe(p.forms[0], 'shooting with a click does nothing')).toBe(true);
  const r = await probeGame(p, backend, document, 'shooting with a click does nothing', fast);
  expect(r!.is3d).toBe(true);
  expect(r!.spriteCount).toBe(2);
  expect(r!.camera).toMatch(/^Game3D1: screen 640 x 480 px, camera at 0, [\d.]+, 0 \(X, Y, Z\)/);
  expect(r!.actions[0].what).toBe('Left click in the middle of the screen (320, 240), where ObjectAt finds "enemy1" (tag enemy)');
  expect(r!.actions[0].changed).toEqual(['gScore 0 -> 100']);
  const text = probeText(r!);
  expect(text).toContain('Objects (2 of 2; name, tag: X, Y, Z):');
  expect(text).toContain('  enemy1, enemy: 0, 1.5, 10');
}, 15000);
