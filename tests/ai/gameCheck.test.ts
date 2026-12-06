import { expect, test } from 'vitest';
import { describeForm, GAME_EXAMPLE, GAME_NOTES } from '../../src/ai/context';
import { gameProblems, SPRITE_MEMBERS } from '../../src/ai/gameCheck';
import { newControl, newProject } from '../../src/model/controls';
import type { FormDef } from '../../src/model/types';
import { SPRITE_METHODS, SPRITE_PROPS } from '../../src/run/objects/gameControl';

/** The live tasks' form: a GameView of 9600 x 7200 twips (640 x 480 px). */
function gameForm(props: Record<string, number> = {}): FormDef {
  const f = newProject().forms[0];
  const c = newControl(f, 'GameView', { left: 0, top: 0, width: 9600, height: 7200 }, null);
  c.name = 'Game1';
  Object.assign(c.props, props);
  f.controls.push(c);
  return f;
}

test('the checker knows every Sprite member of the run time', () => {
  expect(new Set(SPRITE_MEMBERS.map(m => m.toLowerCase()))).toEqual(new Set([...SPRITE_PROPS, ...SPRITE_METHODS]));
});

test('the form description gives the game screen in pixels', () => {
  expect(describeForm(gameForm())).toContain('GameView Game1 Left=0 Top=0 Width=9600 Height=7200');
  expect(describeForm(gameForm())).toContain('(game screen 640 x 480 px: sprite positions and ScreenWidth / ScreenHeight are in these pixels, not twips)');
  expect(describeForm(gameForm({ ScreenWidth: 320 }))).toContain('(game screen 320 x 240 px');
});

test('the notes end with the example, and the example passes the checker', () => {
  expect(GAME_NOTES.endsWith(GAME_EXAMPLE)).toBe(true);
  expect(gameProblems(gameForm(), GAME_EXAMPLE)).toEqual([]);
});

test('ScreenWidth in twips, from code or from the form', () => {
  const code = 'Private Sub Form_Load()\n    Game1.ScreenWidth = 9600\n    Game1.ScreenHeight = 7200\n    Game1.ScreenWidth = 800\nEnd Sub';
  expect(gameProblems(gameForm(), code)).toEqual([
    'Game1.ScreenWidth = 9600: the game is in pixels, not twips (Game1 shows 640 x 480 px). Use pixels such as 800 x 600, or leave ScreenWidth and ScreenHeight at 0 for 640 x 480.',
    'Game1.ScreenHeight = 7200: the game is in pixels, not twips (Game1 shows 640 x 480 px). Use pixels such as 800 x 600, or leave ScreenWidth and ScreenHeight at 0 for 640 x 480.',
  ]);
  expect(gameProblems(gameForm({ ScreenWidth: 9600 }), '')).toHaveLength(1);
  expect(gameProblems(gameForm({ ScreenWidth: 1920, ScreenHeight: 1080 }), '')).toEqual([]);
});

test('looks that would show as text', () => {
  const code = [
    'Private Sub Form_Load()',
    '    Dim s As Sprite',
    '    Set s = Game1.AddSprite("a", "triangle:20:red", 10, 10)',
    '    Game1.AddSprite "b", "circle:big:red"',
    '    Set s = Game1.AddSprite("c", "rect:40x20:notacolour!")',
    '    Set s = Game1.AddSprite("ok1", "rectangle:40x20:red", 1, 2)',
    '    Set s = Game1.AddSprite("ok2", "circle:red:16")',
    '    Set s = Game1.AddSprite("ok3", "🚀"): s.X = 3',
    '    Set s = Game1.AddSprite("ok4", "circle:" & 10 & ":red")',
    '    Set s = Game1.AddSprite("ok5", "Game over: press Space")',
    '    Set s = Game1.AddSprite("ok6", "ship.png")',
    'End Sub',
  ].join('\n');
  expect(gameProblems(gameForm(), code)).toEqual([
    'Game1.AddSprite: "triangle:20:red" is not a look: there is no shape "triangle", so the sprite would show this text. Use "rect:40x20:red", "circle:16:yellow" (radius), "ellipse:40x20:blue", "text:Hi:24:white", "sprite:alien" (pixel art), an emoji or a picture file.',
    'Game1.AddSprite: "circle:big:red": "big" is not a size; write it as "circle:16:yellow" (radius 16).',
    'Game1.AddSprite: "rect:40x20:notacolour!": "notacolour!" is not a colour (a CSS name such as "red", "#rrggbb" or a VB colour number).',
  ]);
});

test('sprite recipes in looks are checked with the fix', () => {
  const code = [
    'Private Sub Form_Load()',
    '    Dim s As Sprite',
    '    Set s = Game1.AddSprite("a", "sprite:allien", 10, 10)',
    '    Set s = Game1.AddSprite("b", "sprite:ship:colr=red")',
    '    Set s = Game1.AddSprite("c", "pixels:.r.|rrr:r=redd")',
    '    Set s = Game1.AddSprite("ok0", "pixels:.r.|rr")',
    '    Set s = Game1.AddSprite("ok1", "sprite:knight:color=steelblue", 1, 2)',
    '    Set s = Game1.AddSprite("ok2", "sprite:alien:seed=" & 3)',
    '    Set s = Game1.AddSprite("ok3", "pixels:.r.|rrr:size=4")',
    'End Sub',
  ].join('\n');
  expect(gameProblems(gameForm(), code)).toEqual([
    'Game1.AddSprite: Unknown sprite preset "allien". Did you mean "alien"?',
    'Game1.AddSprite: Unknown sprite setting "colr". Did you mean "color"?',
    'Game1.AddSprite: "redd" (the palette letter "r") is not a colour. Did you mean "red"? Use a CSS name such as "red", "#rrggbb" or a VB colour number.',
  ]);
});

test('a Sprite property that does not exist, unless the program assigns it', () => {
  const code = [
    'Dim p As Sprite',
    'Private Sub Form_Load()',
    '    Set p = Game1.AddSprite("p", "box:10")',
    '    p.Health = 3',
    '    With p',
    '        .Ammo = 5',
    '    End With',
    'End Sub',
    'Private Sub Game1_Tick(ByVal DeltaTime As Single)',
    '    Dim s As Sprite',
    '    If p.Health <= 0 Or p.Ammo = 0 Then Exit Sub',
    '    p.Xpos = p.Xpos + 1',
    '    If p.Velocity > 3 Then p.Stop',
    '    For Each s In Game1.Sprites("rock")',
    '        If s.Positon > 600 Then s.Remove',
    '    Next',
    'End Sub',
  ].join('\n');
  // Xpos is assigned (badly), so it is the program's own; Velocity and Positon are read only
  expect(gameProblems(gameForm(), code)).toEqual([
    'p.Velocity: a Sprite has no property Velocity (one of your own must be assigned before it is read, such as s.Velocity = 0).',
    's.Positon: a Sprite has no property Positon (one of your own must be assigned before it is read, such as s.Positon = 0).',
  ]);
  expect(gameProblems(gameForm(), 'Sub F(ByVal s As Sprite)\n  s.Agle = 3\n  Debug.Print s.Agnle\nEnd Sub')).toEqual(['s.Agnle: a Sprite has no property Agnle. Did you mean s.Angle?']);
});

test('a Sprite that is used but never Set (the live g-dodge answer that made no player)', () => {
  const code = [
    'Option Explicit',
    'Dim player As Sprite',
    'Private Sub Form_Load()',
    '    Game1.ScreenWidth = 800',
    'End Sub',
    'Private Sub Game1_Tick(ByVal DeltaTime As Single)',
    '    If Game1.KeyDown(vbKeyLeft) Then player.X = player.X - 300 * DeltaTime',
    'End Sub',
  ].join('\n');
  expect(gameProblems(gameForm(), code)).toEqual([
    'player is used but never Set, so it is Nothing (run-time error 91). Create it first, such as Set player = Game1.AddSprite("player", "box:32:white", 100, 100) in Form_Load.',
  ]);
  // the Set may be in the rest of the file; a parameter is set by its caller
  expect(gameProblems(gameForm(), 'Sub T()\n  player.X = 1\nEnd Sub', `Dim player As Sprite\nSub L()\n  Set player = Game1.AddSprite("p")\nEnd Sub\nSub T()\n  player.X = 1\nEnd Sub`)).toEqual([]);
  expect(gameProblems(gameForm(), 'Sub F(ByVal s As Sprite)\n  s.X = 1\nEnd Sub')).toEqual([]);
});

test('no GameView, no checks', () => {
  expect(gameProblems(newProject().forms[0], 'Game1.ScreenWidth = 9600')).toEqual([]);
  expect(gameProblems(null, 'Game1.ScreenWidth = 9600')).toEqual([]);
});
