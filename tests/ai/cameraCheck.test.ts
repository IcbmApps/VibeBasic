import { expect, test } from 'vitest';
import { GAME_NOTES } from '../../src/ai/context';
import { cameraMouseProblems } from '../../src/ai/cameraCheck';
import { gameProblems } from '../../src/ai/gameCheck';
import { newControl, newProject } from '../../src/model/controls';
import type { ControlDef, FormDef } from '../../src/model/types';

function gameForm(name = 'GameView1'): FormDef {
  const f = newProject().forms[0];
  const c = newControl(f, 'GameView', { left: 0, top: 0, width: 9600, height: 7200 }, null);
  c.name = name;
  f.controls.push(c);
  return f;
}
const games = (f: FormDef): ControlDef[] => f.controls.filter(c => c.type === 'GameView');
const check = (code: string, f = gameForm()) => cameraMouseProblems(games(f), code);

/** The picking code of the live RTS that Ask AI could not fix: the camera is copied to the control every Tick and added again to each click. */
const RTS = [
  'Private gCamX As Single',
  'Private gCamY As Single',
  'Private gMarqX1 As Single',
  'Private Sub GameView1_Tick(ByVal DeltaTime As Single)',
  '    GameView1.CameraX = gCamX',
  '    GameView1.CameraY = gCamY',
  'End Sub',
  'Private Sub GameView1_MouseDown(Button As Integer, Shift As Integer, X As Single, Y As Single)',
  '    Dim wx As Single, wy As Single',
  '    wx = PickWorldX(X)',
  '    wy = PickWorldY(Y)',
  '    gMarqX1 = wx',
  'End Sub',
  'Function PickWorldX(ByVal sx As Single) As Single',
  '    Dim z As Single',
  '    z = GameView1.Zoom',
  '    PickWorldX = gCamX + sx / z',
  'End Function',
  'Function PickWorldY(ByVal sy As Single) As Single',
  '    PickWorldY = gCamY + sy / GameView1.Zoom',
  'End Function',
].join('\n');

test('the RTS picking: the camera copied to the control and added to the event X, Y through a helper', () => {
  expect(check(RTS)).toEqual([
    'PickWorldX: "PickWorldX = gCamX + sx / z" adds the camera (gCamX) to a mouse position (sx). The X, Y of GameView1\'s mouse events and GameView1.MouseX / MouseY are already world positions, with CameraX, CameraY and Zoom applied: compare them with sprite X, Y as they are, without adding the camera or dividing by Zoom.',
    expect.stringMatching(/^PickWorldY: "PickWorldY = gCamY \+ sy \/ GameView1\.Zoom" adds the camera \(gCamY\) to a mouse position \(sy\)\./),
  ]);
  // it goes back to the model with the other GameView problems
  expect(gameProblems(gameForm(), RTS)).toHaveLength(2);
});

test('MouseX plus the control\'s camera, in parentheses, after a copy, in a Call', () => {
  const code = [
    'Private Sub GameView1_Tick(ByVal DeltaTime As Single)',
    '    Dim mx As Single, cx As Single',
    '    cx = GameView1.CameraX',
    '    Debug.Print GameView1.MouseX + GameView1.CameraX',
    '    mx = GameView1.MouseX',
    '    If (mx + cx) > 100 Then Beep',
    'End Sub',
    'Private Sub GameView1_MouseUp(Button As Integer, Shift As Integer, X As Single, Y As Single)',
    '    Call Pick(X, Y)',
    'End Sub',
    'Sub Pick(ByVal px As Single, ByVal py As Single)',
    '    Debug.Print GameView1.CameraY + (py * 1)',
    'End Sub',
  ].join('\n');
  expect(check(code).map(m => m.split(':')[0] + ': ' + /\(([^)]+)\) to a mouse position \(([^)]+)\)/.exec(m)!.slice(1).join(' / '))).toEqual([
    'GameView1_Tick: GameView1.CameraX / GameView1.MouseX',
    'GameView1_Tick: cx / mx',
    'Pick: GameView1.CameraY / py',
  ]);
});

test('correct code is not reported', () => {
  const code = [
    'Private camX As Single',
    'Private Sub GameView1_Tick(ByVal DeltaTime As Single)',
    // a world position turned into a screen one for drawing
    '    GameView1.DrawRect (GameView1.MouseX - GameView1.CameraX) * GameView1.Zoom, 10, 4, 4',
    '    GameView1.DrawText GameView1.MouseX - GameView1.CameraX + 8, 10, "x"',
    'End Sub',
    'Private Sub GameView1_MouseDown(Button As Integer, Shift As Integer, X As Single, Y As Single)',
    '    Dim s As Object',
    '    Set s = GameView1.SpriteAt(X, Y)',
    '    Debug.Print X + 10, Y - GameView1.CameraY',
    // a camera of the program's own that never reaches the control: adding it is right
    '    Debug.Print X + camX',
    '    Debug.Print "GameView1.CameraX + X"',
    "    ' X + GameView1.CameraX in a comment",
    'End Sub',
  ].join('\n');
  expect(check(code)).toEqual([]);
});

test('only the lines of the answer are reported; the rest of the file is followed', () => {
  const answer = 'Function PickWorldX(ByVal sx As Single) As Single\n    PickWorldX = sx\nEnd Function';
  expect(cameraMouseProblems(games(gameForm()), answer, RTS.replace('gCamX + sx / z', 'sx'))).toEqual([]);
  const helperOnly = 'Function PickWorldY(ByVal sy As Single) As Single\n    PickWorldY = gCamY + sy / GameView1.Zoom\nEnd Function';
  expect(cameraMouseProblems(games(gameForm()), helperOnly, RTS)).toHaveLength(1);
});

test('no GameView, no camera, no event: nothing', () => {
  expect(cameraMouseProblems([], RTS)).toEqual([]);
  expect(check(RTS, gameForm('Game1'))).toEqual([]);
  expect(check(RTS.replace(/ +GameView1\.Camera[XY] = gCam[XY]\n/g, ''))).toEqual([]);
});

test('the GameView notes say the mouse is in the world and drawing is on the screen', () => {
  expect(GAME_NOTES).toContain('MouseX, MouseY and the X, Y of the mouse events are world positions');
  expect(GAME_NOTES).toContain('Never add CameraX or CameraY to them.');
  expect(GAME_NOTES).toContain('Drawing is in screen px and ignores the camera');
  expect(GAME_NOTES).not.toContain('game px');
});
