import { describe, expect, test } from 'vitest';
import { Raster3D, meshOf, type Texture } from '../../src/controls/raster3d';
import { between } from '../../src/controls/game3dView';
import { ENV, FLAG3D, SHAPE, type FrameObject, type Game3DFrame } from '../../src/model/game3d';

const SKY = 0x204060;
/** ambient, light x y z, light colour, fog start, far, sky, flags */
const env = (o: Partial<{ ambient: number; fogStart: number; far: number; flags: number }> = {}): Game3DFrame['env'] =>
  [o.ambient ?? 0.4, 0, 1, -1, 0xffffff, o.fogStart ?? 100, o.far ?? 200, SKY, o.flags ?? 0];
const cam = (x = 0, y = 0, z = -5, yaw = 0, pitch = 0, fov = 60): Game3DFrame['cam'] => [x, y, z, yaw, pitch, fov];
/** id, shape, x y z, yaw pitch roll, w h d, colour, texture, sheet, tile, flags, alpha */
const obj = (o: Partial<{ id: number; kind: number; x: number; y: number; z: number; yaw: number; w: number; h: number; d: number; rgb: number;
  tex: number; tile: number; flags: number; alpha: number }> = {}): FrameObject =>
  [o.id ?? 1, o.kind ?? SHAPE.box, o.x ?? 0, o.y ?? 0, o.z ?? 0, o.yaw ?? 0, 0, 0, o.w ?? 1, o.h ?? 1, o.d ?? 1, o.rgb ?? 0xff0000,
    o.tex ?? -1, 0, o.tile ?? 0, o.flags ?? 0, o.alpha ?? 1];

const rgb = (px: number): [number, number, number] => [px & 255, (px >>> 8) & 255, (px >>> 16) & 255];
const at = (r: Raster3D, x: number, y: number) => rgb(r.color[y * r.w + x]);
const none = () => null;

describe('Game3DView renderer', () => {
  test('an empty scene is the sky', () => {
    const r = new Raster3D(32, 24);
    r.render({ cam: cam(), env: env(), objects: [] }, none);
    expect(at(r, 5, 5)).toEqual([0x20, 0x40, 0x60]);
    expect(r.drawn).toBe(0);
  });

  test('a red cube in front of the camera fills the middle; only its front faces are drawn', () => {
    const r = new Raster3D(64, 48);
    r.render({ cam: cam(), env: env({ ambient: 1 }), objects: [obj({ glow: 0 } as never)] }, none);
    const [R, G, B] = at(r, 32, 24);
    expect(R).toBeGreaterThan(200);
    expect(G).toBeLessThan(20);
    expect(B).toBeLessThan(20);
    expect(at(r, 1, 1)).toEqual([0x20, 0x40, 0x60]);   // the corners stay sky
    expect(r.drawn).toBeLessThanOrEqual(2);              // seen straight on: one face (two triangles); the back faces are culled
  });

  test('nothing behind the camera or past the view distance is drawn', () => {
    const r = new Raster3D(32, 24);
    r.render({ cam: cam(), env: env(), objects: [obj({ z: -10 }), obj({ id: 2, z: 500 })] }, none);
    expect(r.drawn).toBe(0);
  });

  test('objects beside the view are skipped; one partly in view is still drawn', () => {
    const r = new Raster3D(64, 48);
    // 5 units ahead the view is about 2.9 units wide each side (fov 60, 4:3)
    r.render({ cam: cam(), env: env({ ambient: 1 }), objects: [obj({ x: 8 }), obj({ id: 2, x: -8 }), obj({ id: 3, y: 6 })] }, none);
    expect(r.drawn).toBe(0);
    r.render({ cam: cam(), env: env({ ambient: 1 }), objects: [obj({ x: 3.6, z: 0, w: 2, rgb: 0x00ff00, flags: FLAG3D.glow })] }, none);
    expect(r.drawn).toBeGreaterThan(0);
    expect(at(r, 63, 24)).toEqual([0, 255, 0]);   // its left part reaches the right edge
  });

  test('a near object hides a far one (depth buffer), whatever the order', () => {
    const r = new Raster3D(32, 24);
    const near = obj({ id: 1, z: 0, rgb: 0x00ff00 }), far = obj({ id: 2, z: 5, w: 4, h: 4, rgb: 0x0000ff });
    for (const list of [[near, far], [far, near]]) {
      r.render({ cam: cam(), env: env({ ambient: 1 }), objects: list }, none);
      expect(at(r, 16, 12)[1]).toBeGreaterThan(200);
      expect(at(r, 16, 12)[2]).toBeLessThan(20);
    }
  });

  test('lighting: the side away from the light is darker; Glow ignores the light', () => {
    const r = new Raster3D(64, 48);
    // the light comes from above (0, 1, -1); the camera looks down at the top of a white cube from the front
    r.render({ cam: cam(0, 0, -5), env: [0.2, 0, 1, 0, 0xffffff, 100, 200, SKY, 0] as Game3DFrame['env'], objects: [obj({ rgb: 0xffffff })] }, none);
    const front = at(r, 32, 24)[0];
    expect(front).toBeLessThan(80);   // the front face is lit by the ambient level only
    r.render({ cam: cam(0, 0, -5), env: [0.2, 0, 1, 0, 0xffffff, 100, 200, SKY, 0], objects: [obj({ rgb: 0xffffff, flags: FLAG3D.glow })] }, none);
    expect(at(r, 32, 24)[0]).toBeGreaterThan(250);
  });

  test('fog fades far objects into the sky colour', () => {
    const r = new Raster3D(32, 24);
    r.render({ cam: cam(), env: env({ ambient: 1, fogStart: 0, far: 10 }), objects: [obj({ z: 9, w: 6, h: 6, rgb: 0xff0000 })] }, none);
    const [R, G, B] = at(r, 16, 12);
    expect(R).toBeLessThan(100);
    expect(G).toBeGreaterThan(40);
    expect(B).toBeGreaterThan(70);
  });

  test('dithering cuts colours to 5 bits per channel', () => {
    const r = new Raster3D(32, 24);
    r.render({ cam: cam(), env: env({ ambient: 1, flags: ENV.dither }), objects: [obj({ w: 4, h: 4, rgb: 0x808080 })] }, none);
    for (let y = 8; y < 16; y++) for (let x = 8; x < 24; x++) for (const c of at(r, x, y)) expect(c % 8).toBe(0);
  });

  test('a texture is drawn modulated by the colour; see-through texels show what is behind', () => {
    // a 2 x 1 texture: an opaque green texel and a see-through one
    const tex: Texture = { w: 2, h: 1, px: new Uint32Array([0xff00ff00, 0x00000000]) };
    const r = new Raster3D(64, 48);
    r.render({ cam: cam(), env: env({ ambient: 1 }), objects: [obj({ w: 4, h: 4, d: 0.1, rgb: 0xffffff, tex: 0, flags: FLAG3D.glow })] }, () => tex);
    // the front face's u runs right to left (seen from the camera the face is the -Z one: u along +X)
    const left = at(r, 20, 24), right = at(r, 44, 24);
    const greenSide = left[1] > 200 ? left : right, skySide = left[1] > 200 ? right : left;
    expect(greenSide).toEqual([0, 255, 0]);
    expect(skySide).toEqual([0x20, 0x40, 0x60]);
  });

  test('a billboard faces the camera from any side', () => {
    const r = new Raster3D(32, 24);
    for (const yaw of [0, 90, 180, 270]) {
      const rad = yaw * Math.PI / 180;
      r.render({ cam: cam(-Math.sin(rad) * 5, 0, -Math.cos(rad) * 5, yaw), env: env({ ambient: 1 }), objects: [obj({ kind: SHAPE.billboard, w: 1, h: 1, d: 0, rgb: 0xffff00 })] }, none);
      expect(at(r, 16, 12), `yaw ${yaw}`).toEqual([255, 255, 0]);
    }
  });

  test('a ground plane under the camera is clipped at the near plane, not dropped', () => {
    const r = new Raster3D(64, 48);
    r.render({ cam: cam(0, 1, 0, 0, -20), env: env({ ambient: 1 }), objects: [obj({ kind: SHAPE.plane, w: 40, h: 0, d: 40, rgb: 0x00ff00, flags: FLAG3D.glow })] }, none);
    expect(at(r, 32, 46)[1]).toBeGreaterThan(200);   // the bottom of the screen, right in front of the camera's feet
    expect(at(r, 32, 2)).toEqual([0x20, 0x40, 0x60]);  // the sky above the horizon
  });

  test('half see-through objects blend with what is behind them', () => {
    const r = new Raster3D(32, 24);
    r.render({ cam: cam(), env: env({ ambient: 1 }), objects: [obj({ z: 3, w: 6, h: 6, rgb: 0x0000ff, flags: FLAG3D.glow }), obj({ id: 2, rgb: 0xff0000, alpha: 0.5, flags: FLAG3D.glow })] }, none);
    const [R, , B] = at(r, 16, 12);
    expect(R).toBeGreaterThan(100); expect(R).toBeLessThan(150);
    expect(B).toBeGreaterThan(100); expect(B).toBeLessThan(150);
  });

  test('meshes: every shape has triangles; big boxes and planes are cut into pieces', () => {
    for (const k of [SHAPE.box, SHAPE.sphere, SHAPE.cylinder, SHAPE.cone, SHAPE.pyramid, SHAPE.plane]) expect(meshOf(k, 1, 1, 1)!.tri.length).toBeGreaterThan(0);
    expect(meshOf(SHAPE.plane, 30, 0, 30)!.tri.length).toBeGreaterThan(meshOf(SHAPE.plane, 1, 0, 1)!.tri.length);
    expect(meshOf(SHAPE.billboard, 1, 1, 1)).toBeNull();
  });

  test('a moment between two frames moves objects and turns them the short way round', () => {
    const f = (x: number, yaw: number): Game3DFrame => ({ t: 0, n: 0, cam: [0, 0, 0, 350, 0, 60], scr: [320, 240], env: env(), o: [obj({ x, yaw })], d: [] });
    const a = f(0, 350), b: Game3DFrame = { ...f(10, 10), cam: [0, 0, 0, 10, 0, 60] };
    const m = between(a, b, 0.5);
    expect(m.objects[0][2]).toBe(5);
    expect(m.objects[0][5]).toBeCloseTo(360);
    expect(m.cam[3]).toBeCloseTo(360);
    expect(between(a, b, 1).objects).toBe(b.o);
  });
});
