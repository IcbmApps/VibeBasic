// Dev page: the 3D model library (model/library3d.ts) in a grid, each drawn by the Game3DView's own renderer. Open
// http://localhost:1420/dev/models3d.html while `npm run dev` is running. Click a card for a new seed; hover to turn it.
import { ENV, FLAG3D, SHAPE, type FrameObject } from '../model/game3d';
import { LIBRARY, LIBRARY_NAMES } from '../model/library3d';
import { parseModel, type Model } from '../model/models3d';
import { makeTexture, TEXTURE_NAMES } from '../model/textures3d';
import { Raster3D, type Texture } from '../controls/raster3d';

const W = 192, H = 144, SCALE = 1;
const textures: Texture[] = TEXTURE_NAMES.map(n => { const t = makeTexture(n)!; return { w: t.w, h: t.h, px: new Uint32Array(t.rgba.buffer) }; });

document.body.style.cssText = 'margin:0;padding:16px;background:#14161a;color:#d8dce0;font:13px system-ui,sans-serif';
const head = document.createElement('div');
head.innerHTML = `<h2 style="margin:0 0 4px">3D model library: ${LIBRARY_NAMES.length} procedural models</h2>
<div style="opacity:.7;margin-bottom:12px">"model:name" (always the same) or "gen:name" (a new variant each time). Click a card for a new seed, hover to turn it.</div>`;
document.body.append(head);

function frameObjects(m: Model, yaw: number): FrameObject[] {
  const c = Math.cos(yaw), s = Math.sin(yaw), out: FrameObject[] = [];
  const ground = Math.max(m.w, m.d) * m.scale * 0.75;
  out.push([0, SHAPE.plane, 0, -m.h * m.scale / 2, 0, 0, 0, 0, ground * 2, 0, ground * 2, 0x2e3a2e, -1, 0, 0, 0, 1]);
  m.parts.forEach((p, i) => {
    const x = p.x * m.scale, z = p.z * m.scale;
    const tex = p.texture ? (TEXTURE_NAMES as readonly string[]).indexOf(p.texture) : -1;
    out.push([i + 1, p.kind, x * c + z * s, p.y * m.scale, -x * s + z * c, p.yaw + yaw * 180 / Math.PI, p.pitch, p.roll,
      p.w * m.scale, p.h * m.scale, p.d * m.scale, p.color, tex, 0, p.tile ?? 0, p.glow ? FLAG3D.glow : 0, 1]);
  });
  return out;
}

const groups = ['FPS', 'RTS', 'Military', 'RPG', 'Sci-fi', 'City', 'Interior', 'Animals', 'Nature', 'Western', 'Arcade', 'Racing', 'Horror', 'World'] as const;
const TITLES: Record<string, string> = { FPS: 'FPS: weapons, pickups, props, enemies', RTS: 'RTS: buildings, units, resources', RPG: 'RPG and fantasy',
  'Sci-fi': 'Sci-fi', City: 'City and street', Racing: 'Racing, sports, playground', Horror: 'Horror', World: 'World and props',
  Military: 'Military', Interior: 'Interior and furniture', Animals: 'Animals', Nature: 'Nature and farm', Western: 'Pirate and western', Arcade: 'Arcade pickups and platforming' };
for (const g of groups) {
  const title = document.createElement('h3');
  title.textContent = `${TITLES[g]} (${LIBRARY_NAMES.filter(n => LIBRARY[n].category === g).length})`;
  title.style.margin = '18px 0 8px';
  const grid = document.createElement('div');
  grid.style.cssText = `display:grid;grid-template-columns:repeat(auto-fill,${W * SCALE}px);gap:10px`;
  document.body.append(title, grid);
  for (const name of LIBRARY_NAMES.filter(n => LIBRARY[n].category === g)) {
    const card = document.createElement('div');
    card.style.cssText = 'background:#1e2228;border:1px solid #2e333a;border-radius:6px;overflow:hidden;cursor:pointer';
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    cv.style.cssText = `width:${W * SCALE}px;height:${H * SCALE}px;image-rendering:pixelated;display:block`;
    const label = document.createElement('div');
    label.style.cssText = 'padding:5px 8px;display:flex;justify-content:space-between;gap:6px';
    card.append(cv, label);
    grid.append(card);
    const g2 = cv.getContext('2d')!, image = g2.createImageData(W, H), raster = new Raster3D(W, H, new Uint32Array(image.data.buffer));
    let seed = 1, model = parseModel(`gen:${name}:seed=1,vary=0`) as Model, yaw = 0.5, spinning = false;
    const draw = (): void => {
      const rad = 0.5 * Math.hypot(model.w, model.h, model.d) * model.scale, fov = 40;
      const dist = rad / Math.sin(fov / 2 * Math.PI / 180) * 1.02, pitch = -22, cy = 235 * Math.PI / 180;
      const cp = Math.cos(pitch * Math.PI / 180);
      const cam = [-Math.sin(cy) * cp * dist, -Math.sin(pitch * Math.PI / 180) * dist, -Math.cos(cy) * cp * dist, 235, pitch, fov];
      raster.render({ cam, env: [0.45, 0.5, 1, 0.8, 0xffffff, 1e4, 2e4, 0x1e2228, ENV.dither], objects: frameObjects(model, yaw) }, i => textures[i] ?? null);
      g2.putImageData(image, 0, 0);
      label.innerHTML = `<b>${LIBRARY[name].label}</b><span style="opacity:.6">model:${name} · ${model.parts.length} parts · seed ${seed}</span>`;
    };
    const spin = (): void => { if (!spinning) return; yaw += 0.03; draw(); requestAnimationFrame(spin); };
    card.onmouseenter = () => { spinning = true; spin(); };
    card.onmouseleave = () => { spinning = false; };
    card.onclick = () => { seed = Math.floor(Math.random() * 99999); model = parseModel(`gen:${name}:seed=${seed},vary=0`) as Model; draw(); };
    draw();
  }
}
