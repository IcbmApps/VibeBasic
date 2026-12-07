// The flicker check of Ask AI ("Check for flickering surfaces"): z-fighting in a Game3DView. Two surfaces in the same plane
// that overlap have the same depth at every pixel, so which one shows changes from frame to frame and with the camera: the
// texture flickers or shows stripes (live 2026-12-07: roads on the land plane at the same Y, cars on the road). VibeBasic runs
// a copy of the game, reads every object's place and size, and finds the faces that lie on each other: flat tops and bottoms
// (the tops of planes, boxes and cylinders, level ones only) and the sides of boxes turned a multiple of 90 degrees. Faces that face each
// other (a box standing on another) cannot be seen, so only faces that face the same way count.
import type { Backend } from '../backend/backend';
import type { Project } from '../model/types';
import { openTry, settle } from './tryRun';

/** An object as the check reads it: the place of its centre (X, Z), its bottom and top, its size and its turn (degrees). */
export interface Obj3 { name: string; shape: string; x: number; z: number; bottom: number; top: number; w: number; d: number;
  yaw: number; pitch: number; roll: number }

/** Faces closer than this (world units) count as the same plane. */
export const SAME_PLANE = 0.01;
/** How far apart the AI is told to keep surfaces that lie on each other. */
export const GAP = 0.02;
/** The most pairs a report names. */
const MAX_PAIRS = 6;

export interface ZPair { a: string; b: string; text: string }

const level = (o: Obj3): boolean => Math.abs(o.pitch % 180) < 1 && Math.abs(o.roll % 180) < 1;
const right = (yaw: number): boolean => { const r = ((yaw % 90) + 90) % 90; return r < 1 || r > 89; };
const r2 = (n: number): number => Math.round(n * 100) / 100;

/** The corners of an object's footprint (x, z), turned by its yaw. */
function corners(o: Obj3): [number, number][] {
  const a = o.yaw * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), hw = o.w / 2, hd = o.d / 2;
  return [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([u, v]) => [o.x + u * c + v * s, o.z - u * s + v * c] as [number, number]);
}
/** Whether two footprints overlap by more than a sliver (separating axes of the two rectangles). */
function overlaps(a: Obj3, b: Obj3): boolean {
  const pa = corners(a), pb = corners(b);
  for (const p of [pa, pb]) for (let i = 0; i < 2; i++) {
    const [x1, z1] = p[i], [x2, z2] = p[i + 1];
    const len = Math.hypot(x2 - x1, z2 - z1) || 1, nx = -(z2 - z1) / len, nz = (x2 - x1) / len;
    const proj = (q: [number, number][]) => q.map(([x, z]) => x * nx + z * nz);
    const qa = proj(pa), qb = proj(pb);
    if (Math.min(Math.max(...qa), Math.max(...qb)) - Math.max(Math.min(...qa), Math.min(...qb)) <= SAME_PLANE) return false;
  }
  return true;
}
/** An overlap of two intervals by more than a sliver. */
const span = (a0: number, a1: number, b0: number, b1: number): boolean => Math.min(a1, b1) - Math.max(a0, b0) > SAME_PLANE;

const FLAT = new Set(['plane', 'box', 'bevel', 'cylinder']);
const SIDED = new Set(['box', 'bevel']);

/** The pairs of objects whose faces lie on each other, facing the same way. */
export function zFightPairs(objs: readonly Obj3[]): ZPair[] {
  const out: ZPair[] = [];
  const list = objs.filter(o => FLAT.has(o.shape) && o.w > 0 && o.d > 0);
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i], b = list[j];
    // level faces: the tops (a plane's only face is its top); bottoms face the ground, which the camera is above
    if (level(a) && level(b) && overlaps(a, b)) {
      if (Math.abs(a.top - b.top) < SAME_PLANE) {
        const y = a.top, which = 'top';
        const upper = a.w * a.d <= b.w * b.d ? a : b;   // the smaller one usually lies on the bigger one (a road on the ground)
        out.push({ a: a.name, b: b.name, text: `"${a.name}" (${a.shape}) and "${b.name}" (${b.shape}) have their ${which} at the same height (Y ${r2(y)})`
          + ` where they overlap. Raise the one that should show${upper.shape === 'plane' ? ` (${upper.name}.Y = ${r2(upper.top + GAP)})` : ''} or move them apart.` });
        continue;
      }
    }
    // sides of boxes that are not turned (or turned a multiple of 90 degrees)
    if (SIDED.has(a.shape) && SIDED.has(b.shape) && level(a) && level(b) && right(a.yaw) && right(b.yaw) && span(a.bottom, a.top, b.bottom, b.top)) {
      const box = (o: Obj3) => { const q = Math.round(o.yaw / 90) % 2 !== 0; const hx = (q ? o.d : o.w) / 2, hz = (q ? o.w : o.d) / 2;
        return { x0: o.x - hx, x1: o.x + hx, z0: o.z - hz, z1: o.z + hz }; };
      const p = box(a), q = box(b);
      const sideX = [p.x0, p.x1].find((x, k) => Math.abs(x - [q.x0, q.x1][k]) < SAME_PLANE);
      const sideZ = [p.z0, p.z1].find((z, k) => Math.abs(z - [q.z0, q.z1][k]) < SAME_PLANE);
      if ((sideX !== undefined && span(p.z0, p.z1, q.z0, q.z1)) || (sideZ !== undefined && span(p.x0, p.x1, q.x0, q.x1))) {
        const where = sideX !== undefined ? `X ${r2(sideX)}` : `Z ${r2(sideZ!)}`;
        out.push({ a: a.name, b: b.name, text: `"${a.name}" and "${b.name}" (boxes) have a side in the same place (${where}) where they overlap.`
          + ` Move one ${GAP} in or out, or make them one box.` });
      }
    }
  }
  return out;
}

/** What the model hears about the pairs (the first few, and how many more). */
export function zFightText(pairs: readonly ZPair[]): string {
  const more = pairs.length - MAX_PAIRS;
  return 'Flickering surfaces (z-fighting): VibeBasic ran the game and found faces that lie exactly on each other, so the renderer cannot'
    + ' tell which is in front and the texture flickers:\n' + pairs.slice(0, MAX_PAIRS).map(p => `- ${p.text}`).join('\n')
    + (more > 0 ? `\n- ... and ${more} more ${more === 1 ? 'pair' : 'pairs'} like these.` : '')
    + `\nKeep surfaces that lie on each other at least ${GAP} apart (the ground at Y 0, roads at ${GAP}, markings on them at ${2 * GAP}),`
    + ' and do not let boxes share a face.';
}

/** The instruction Ask AI adds when the flicker check is ticked. */
export const ZFIGHT_INSTRUCTION = `Avoid flickering surfaces (z-fighting) in the 3D view: never put two surfaces in the same plane where they overlap. Layer flat things that lie on each other at least ${GAP} apart in Y (ground 0, roads ${GAP}, markings ${2 * GAP}), and do not let boxes share a side, top or bottom face.`;

const MARK = '\u0001';
const num = (s: string | undefined): number => { const n = Number(String(s ?? '').trim().replace(',', '.')); return Number.isFinite(n) ? n : 0; };

/** Runs a copy of the game a moment and reads its objects; null when the form has no Game3DView or the run failed. */
export async function readObjects3d(project: Project, base: Backend, doc: Document, formName: string, o: { signal?: AbortSignal; warmupMs?: number } = {}): Promise<Obj3[] | null> {
  const p: Project = structuredClone(project);
  const form = p.forms.find(f => f.name.toLowerCase() === formName.toLowerCase());
  const view = form?.controls.find(c => c.type === 'Game3DView');
  if (!form || !view) return null;
  p.startupForm = form.name;
  let lines: string[] | null = null;
  const t = openTry(p, base, doc, { onPrint: text => { if (text.startsWith(MARK)) lines?.push(text.slice(1)); } });
  try {
    try { await t.session.start(); } catch { /* an error comes through onBreak */ }
    await settle(o.warmupMs ?? 800);
    if (o.signal?.aborted || t.found()) return null;
    lines = [];
    const g = `${form.name}.${view.name}`;
    // a one-line If would take the Next into it: every object is printed, with whether it is shown and on its own (no parent)
    await t.session.immediate(`For Each vbZf In ${g}.Objects(): Debug.Print Chr(1); vbZf.Name; Chr(9); vbZf.Shape;`
      + ' Chr(9); vbZf.X; Chr(9); vbZf.Z; Chr(9); vbZf.Bottom; Chr(9); vbZf.Top; Chr(9); vbZf.Width; Chr(9); vbZf.Depth; Chr(9); vbZf.Yaw; Chr(9); vbZf.Pitch; Chr(9); vbZf.Roll;'
      + ' Chr(9); vbZf.Visible; Chr(9); (vbZf.Parent Is Nothing): Next').catch(() => '');
    return lines.map(l => l.replace(/\r?\n$/, '').split('\t').map(s => s.trim())).filter(f => /true/i.test(f[11] ?? '') && /true/i.test(f[12] ?? '')).map(f => {
      return { name: f[0], shape: f[1].toLowerCase(), x: num(f[2]), z: num(f[3]), bottom: num(f[4]), top: num(f[5]), w: num(f[6]), d: num(f[7]), yaw: num(f[8]), pitch: num(f[9]), roll: num(f[10]) };
    });
  } finally { t.dispose(); }
}
