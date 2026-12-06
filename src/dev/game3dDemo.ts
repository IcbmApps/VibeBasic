// Dev page: a small 3D game written for Game3DView, run by the real run session in this page (InlineFormHost). Open
// http://localhost:1420/dev/game3d.html while `npm run dev` is running. Arrow keys drive the kart, Space jumps; collect the coins.
// Everything is made from shapes, texture words and sprite recipes: no picture or model files.
import { VBRuntimeError } from '../lang/errors';
import { newControl, newForm, newProject } from '../model/controls';
import { InlineFormHost } from '../run/inlineFormHost';
import { RunSession } from '../run/session';
import '../ui98/theme.css';
import '../controls/controls.css';

const CODE = `Option Explicit
Dim Kart As Object3D, Score As Long, CoinWait As Single

Private Sub Form_Load()
    Dim i As Integer, o As Object3D, a As Single
    Randomize
    Set o = Game3D1.AddObject("ground", "plane:80x80", 0, 0, 0)
    o.Texture = "grass": o.TextureSize = 4
    Set o = Game3D1.AddObject("road", "plane:8x80", 0, 0.01, 0)
    o.Texture = "stone": o.TextureSize = 4
    Set o = Game3D1.AddObject("pond", "plane:14x10", -18, 0.02, 12)
    o.Texture = "water": o.TextureSize = 4: o.Alpha = 0.7
    For i = 1 To 14
        a = i * 0.45
        Set o = Game3D1.AddObject("tree", "sprite:tree", (12 + Rnd * 20) * IIf(i Mod 2, 1, -1), 0, Rnd * 70 - 35)
        o.Bottom = 0
    Next
    For i = 0 To 5
        Set o = Game3D1.AddObject("wall", "box:2x2x2", 14, 1, -20 + i * 2.2)
        o.Texture = "bricks"
        o.Tag = "wall"
    Next
    Set o = Game3D1.AddObject("tower", "cylinder:2x10", -20, 5, -20): o.Texture = "stone": o.TextureSize = 3
    Set o = Game3D1.AddObject("roof", "cone:2.6x4:#a03020", -20, 12, -20)
    Set o = Game3D1.AddObject("tomb", "pyramid:6:#d8c080", 22, 3, 22): o.Texture = "sand"
    Set o = Game3D1.AddObject("sun", "sphere:2:yellow", 30, 30, 60): o.Glow = True

    Set Kart = Game3D1.AddObject("player", "box:1.6x0.5x2.4:#e03030", 0, 0.45, -30)
    Kart.Texture = "metal"
    Set o = Game3D1.AddObject("seat", "box:1x0.6x0.8:#303030", 0, 0.5, -0.4): Set o.Parent = Kart
    For i = 0 To 3
        Set o = Game3D1.AddObject("wheel", "cylinder:0.35x0.3:#202020", IIf(i Mod 2, 0.9, -0.9), -0.2, IIf(i < 2, 0.8, -0.8))
        o.Roll = 90: Set o.Parent = Kart
    Next
    Game3D1.Follow Kart, 7, 3
    Game3D1.SetLight 0.5, 1, 0.8, "white", 45
End Sub

Private Sub Game3D1_Tick(ByVal DeltaTime As Single)
    Dim c As Object3D
    Kart.Speed = 0
    If Game3D1.KeyDown(vbKeyLeft) Then Kart.Turn -110 * DeltaTime
    If Game3D1.KeyDown(vbKeyRight) Then Kart.Turn 110 * DeltaTime
    If Game3D1.KeyDown(vbKeyUp) Then Kart.Speed = 14
    If Game3D1.KeyDown(vbKeyDown) Then Kart.Speed = -6
    If Game3D1.KeyPressed(vbKeySpace) And Kart.Bottom <= 0.21 Then Kart.VY = 7: Kart.AY = -20
    If Kart.Bottom < 0.2 Then Kart.Bottom = 0.2: Kart.VY = 0: Kart.AY = 0
    CoinWait = CoinWait - DeltaTime
    If CoinWait <= 0 And Game3D1.Count("coin") < 8 Then
        Set c = Game3D1.AddObject("coin", "sprite:coin", Rnd * 50 - 25, 1, Rnd * 60 - 30)
        CoinWait = 1
    End If
    Game3D1.DrawText 8, 6, "Coins: " & Score, "yellow", 14
    Game3D1.DrawText 8, 222, "FPS " & Game3D1.FPS & "  objects " & Game3D1.ObjectCount, "#a0a0c0", 9
End Sub

Private Sub Game3D1_Collision(ByVal A As Object, ByVal B As Object)
    Dim coin As Object
    If A = "coin" And B = "player" Then Set coin = A
    If B = "coin" And A = "player" Then Set coin = B
    If Not coin Is Nothing Then coin.Remove: Score = Score + 1: Sfx1.Play "coin"
End Sub
`;

const p = newProject();
p.forms = [newForm('Form1', CODE)];
p.forms[0].props.Width = 9900; p.forms[0].props.Height = 7800; p.forms[0].props.Caption = 'Kart 3D';
p.startupForm = 'Form1';
const c = newControl(p.forms[0], 'Game3DView', { left: 0, top: 0, width: 9660, height: 7200 }, null);
c.name = 'Game3D1';
p.forms[0].controls.push(c);
const sfx = newControl(p.forms[0], 'SoundFX', { left: 0, top: 0 }, null);
sfx.name = 'Sfx1';
p.forms[0].controls.push(sfx);
const root = document.getElementById('game')!;
root.style.padding = '12px';
const session = new RunSession(p, new InlineFormHost(root), {
  debugPrint: t => console.log(t), onBreak: async () => 'end', onEnded: () => {},
  readFile: async () => { throw new VBRuntimeError(53); }, appPath: '/app',
}, 'ide');
void session.start();
(window as unknown as Record<string, unknown>).gameSession = session;
