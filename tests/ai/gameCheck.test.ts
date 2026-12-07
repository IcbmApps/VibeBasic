import { expect, test } from 'vitest';
import { describeForm, GAME_EXAMPLE, GAME_NOTES } from '../../src/ai/context';
import { collisionMixUps, gameProblems, SPRITE_MEMBERS } from '../../src/ai/gameCheck';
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
    'p.Velocity: a Sprite has no property Velocity (one of your own must be assigned before it is read, such as p.Velocity = 0).',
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

// --- Game3DView ---------------------------------------------------------------------------------------------------------

import { asks3dGame, GAME3D_EXAMPLE, GAME3D_FPS_EXAMPLE } from '../../src/ai/context';
import { OBJECT3D_MEMBERS } from '../../src/ai/gameCheck';
import { EXAMPLES } from '../../src/ai/wizardDialog';
import { OBJECT3D_METHODS, OBJECT3D_PROPS } from '../../src/run/objects/game3dControl';

function game3dForm(): FormDef {
  const f = newProject().forms[0];
  const c = newControl(f, 'Game3DView', { left: 0, top: 0, width: 9600, height: 7200 }, null);
  c.name = 'Game3D1';
  f.controls.push(c);
  return f;
}

test('the checker knows every Object3D member of the run time', () => {
  expect(new Set(OBJECT3D_MEMBERS.map(m => m.toLowerCase()))).toEqual(new Set([...OBJECT3D_PROPS, ...OBJECT3D_METHODS]));
});

test('both 3D examples in the notes pass the checker', () => {
  expect(gameProblems(game3dForm(), GAME3D_EXAMPLE)).toEqual([]);
  expect(gameProblems(game3dForm(), GAME3D_FPS_EXAMPLE)).toEqual([]);
});

test('3D: a shape or model that does not exist, with the closest model', () => {
  const code = [
    'Private Sub Form_Load()',
    '  Game3D1.AddObject "a", "hexagon:2:red", 0, 1, 0',
    '  Game3D1.AddObject "b", "model:soldiers", 0, , 5',
    '  Game3D1.AddObject "c", "model:unicorn", 0, , 5',
    '  Game3D1.AddObject "d", "model:tank:color=olive", 0, , 5',
    'End Sub'].join('\n');
  const p = gameProblems(game3dForm(), code);
  expect(p[0]).toMatch(/^Game3D1\.AddObject: "hexagon:2:red" is not a shape/);
  expect(p[1]).toBe('Game3D1.AddObject: "model:soldiers" is not a model. Did you mean "model:soldier"?');
  expect(p[2]).toMatch(/^Game3D1\.AddObject: "model:unicorn" is not a model\. The ready-made models are "model:soldier"[\s\S]*DefineModel makes others/);
  expect(p).toHaveLength(3);
});

test('3D: the program\'s own models (DefineModel) are known by name, and their parts are checked', () => {
  const code = [
    'Private Sub Form_Load()',
    '  Game3D1.DefineModel "shop", "main=#c08040; second=#704020", "box 6 3 5 0 0 0 main", _',
    '      "pyramid 6.6 1.6 5.6 0 3 0 second", "box 1.2 2 0.1 0 0 2.55 #3a2a1a"',
    '  Game3D1.DefineModel "pistol", "box 0.1 0.15 0.4 0 0 0 #333", "cylinder 0.06 0.06 0.3 0 0.05 0.3 #333 pitch=90 glow"',
    '  Game3D1.DefineModel "bad", "box 1 1 0 0 0 0"',
    '  Game3D1.DefineModel "worse", "hexagon 1 1 1 0 0 0"',
    '  Game3D1.DefineModel "my shop", "box 1 1 1 0 0 0"',
    '  Game3D1.AddObject "s", "model:shop:color=red", 0, , 5',
    '  Game3D1.AddObject "p", "model:pistol", 0, , 5',
    '  Game3D1.AddObject "q", "model:pistl", 0, , 5',
    'End Sub'].join('\n');
  const p = gameProblems(game3dForm(), code);
  expect(p).toEqual([
    'Game3D1.DefineModel "bad": part 1 ("box 1 1 0 0 0 0"): W, H and D must be above 0.',
    expect.stringMatching(/^Game3D1\.DefineModel "worse": part 1 \("hexagon 1 1 1 0 0 0"\) does not start with a shape\./),
    expect.stringMatching(/^Game3D1\.DefineModel "my shop": a model name is a letter/),
    'Game3D1.AddObject: "model:pistl" is not a model. Did you mean "model:pistol"?',
  ]);
});

test('3D: a model defined under a computed name, or with parts in variables, is not taken for a missing one', () => {
  const code = [
    'Private Sub Form_Load()',
    '  Dim n As String, roof As String',
    '  n = "hut": roof = "cone 3 2 3 0 2 0 second"',
    '  Game3D1.DefineModel n, "box 2 2 2 0 0 0"',
    '  Game3D1.DefineModel "barn", "box 4 3 6 0 0 0", roof',
    '  Game3D1.AddObject "a", "model:hut", 0, , 5',
    '  Game3D1.AddObject "b", "model:barn", 0, , 5',
    'End Sub'].join('\n');
  expect(gameProblems(game3dForm(), code)).toEqual([]);
});

test('3D: an Object3D property that does not exist, and an Object3D used but never Set', () => {
  const code = [
    'Dim player As Object3D, enemy As Object3D',
    'Private Sub Form_Load()',
    '  Set player = Game3D1.AddObject("player", "cube:1:red", 0, 0.5, 0)',
    '  player.Health = 3',
    'End Sub',
    'Private Sub Game3D1_Tick(ByVal DeltaTime As Single)',
    '  player.Turn player.Yew',
    '  If player.Health > 0 Then enemy.PointTo player',
    'End Sub'].join('\n');
  expect(gameProblems(game3dForm(), code)).toEqual([
    'player.Yew: an Object3D has no property Yew. Did you mean player.Yaw?',
    'enemy is used but never Set, so it is Nothing (run-time error 91). Create it first, such as Set enemy = Game3D1.AddObject("enemy", "cube:1:red", 0, 0.5, 0) in Form_Load.',
  ]);
});

test('2D: Solid and OnGround are Sprite members', () => {
  const code = ['Dim player As Sprite', 'Private Sub Form_Load()', '  Set player = Game1.AddSprite("player", "sprite:hero", 100, 100)', '  player.Solid = False',
    'End Sub', 'Private Sub Game1_Tick(ByVal DeltaTime As Single)', '  If player.OnGround Then player.VY = -480', 'End Sub'].join('\n');
  expect(gameProblems(gameForm(), code)).toEqual([]);
});

test('the wizard\'s game examples: the 3D ones bring the 3D notes, the platformer the 2D ones', () => {
  const ex = (label: string) => EXAMPLES.find(e => e.label === label)!.text;
  expect(asks3dGame(ex('3D coin hunt'))).toBe(true);
  expect(asks3dGame(ex('First-person shooter'))).toBe(true);
  expect(asks3dGame(ex('Platform game'))).toBe(false);
});

test('3D: generated models, vary= and the new shapes are checked like models', () => {
  const code = [
    'Private Sub Form_Load()',
    '  Game3D1.AddObject "a", "gen:trees", 0, , 5',
    '  Game3D1.AddObject "b", "gen:tree:kind=cedar", 0, , 5',
    '  Game3D1.AddObject "c", "gen:house:floors=2,roof=gable", 0, , 5',
    '  Game3D1.AddObject "d", "capsule:0.3x1.6:red", 0, 1, 0',
    '  Game3D1.AddObject "e", "model:soldier:vary=0.3", 0, , 5',
    'End Sub'].join('\n');
  const p = gameProblems(game3dForm(), code);
  expect(p[0]).toBe('Game3D1.AddObject: "gen:trees" is not a generator. Did you mean "gen:tree"?');
  expect(p[1]).toMatch(/"cedar" is not a kind of gen:tree: use kind=pine/);
  expect(p).toHaveLength(2);
});

test('3D: a texture word that does not exist is found before the program runs; asphalt and concrete exist', () => {
  const code = [
    'Private Sub Form_Load()',
    '  Dim r As Object3D',
    '  Set r = Game3D1.AddObject("road", "plane:20:20", 0, 0, 0)',
    '  r.Texture = "asphalt": r.TextureSize = 4',
    '  r.Texture = "concrete:gray"',
    '  r.Texture = "marble"',
    '  With r',
    '    .Texture = "brick"',
    '  End With',
    '  r.Texture = "sprite:tile"',
    'End Sub',
  ].join('\n');
  const problems = gameProblems(game3dForm(), code);
  expect(problems).toHaveLength(1);   // "brick" is taken as bricks
  expect(problems[0]).toMatch(/^r\.Texture = "marble": "marble" is not a texture/);
});

test('a sprite made both Solid and Fixed is a problem (nothing stands on a Fixed sprite)', () => {
  const code = ['Private Sub AddPlat(x As Single, y As Single)', '    Dim p As Sprite', '    Set p = Game1.AddSprite("plat", "rect:100x20:gray", x, y)',
    '    p.Solid = True', '    p.Fixed = True', 'End Sub'].join('\n');
  expect(gameProblems(gameForm(), code).join('\n')).toMatch(/p\.Fixed = True with p\.Solid = True: .*remove p\.Fixed = True/);
  expect(gameProblems(gameForm(), code.replace('    p.Fixed = True\n', ''))).toEqual([]);
});

test('a Collision test of one object for two things is a problem; a test of both objects is not', () => {
  const code = [
    'Sub Game3D1_Collision(ByVal A As Object, ByVal B As Object)',
    '    If A.Tag = "asteroid" And A.Name = "ship" Then Set other = A',
    '    If A.Tag = "enemy" And A.Name = "boss" And B.Tag = "bullet" Then Set other = A',
    '    If A.Tag = "fuel" And B.Name = "ship" Then Set other = A',
    'End Sub',
    'Sub Other()',
    '    If A.Tag = "x" And A.Name = "y" Then Beep',
    'End Sub',
  ];
  const found = collisionMixUps(code);
  expect(found).toHaveLength(1);
  expect(found[0]).toMatch(/^A\.Tag = "asteroid" And A\.Name = "ship": .*A\.Tag = "asteroid" And B\.Name = "ship"/);
});
