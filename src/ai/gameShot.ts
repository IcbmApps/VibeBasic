// Pictures of a running game for a model that sees pictures: what the GameView or Game3DView of a hidden run (tryRun.ts) shows at a
// moment, taken from its canvas (both views draw on an ordinary 2D canvas, the 3D one with its own software renderer), made at most
// MAX_SHOT_EDGE px on its longest side. The game probe (gameProbe.ts) and the game check (gamePlay.ts) take them next to their text
// reports, so the model can see what the numbers cannot say: a sprite drawn off screen or far too small, a black 3D scene, text over
// the player. Improve (improve.ts) shows the game to its reviews and its judge. A canvas that cannot be read (no canvas in the tests,
// a picture from another origin) gives no picture, and the reports go without it.
import type { Backend } from '../backend/backend';
import type { Project } from '../model/types';
import type { ContentPart } from './types';
import { openTry, settle } from './tryRun';

/** A picture of the game and what it shows (the moment, the input before it). */
export interface GameShot { label: string; url: string }

/** The longest side of a picture (px): about 500 prompt tokens on Qwen, as the form picture. */
export const MAX_SHOT_EDGE = 800;
/** How long `lookAtGame` lets the game run before the picture (ms). */
export const LOOK_WARMUP_MS = 800;

/** The game control's canvas in a hidden run's box. */
export const gameCanvas = (box: HTMLElement, controlId: string): HTMLCanvasElement | null =>
  box.querySelector<HTMLCanvasElement>(`[data-control-id="${controlId}"] canvas`);

/** How pictures are taken (tests replace `take`: jsdom has no canvas). */
export const gameShots = {
  take(box: HTMLElement, controlId: string): string | null {
    const src = gameCanvas(box, controlId);
    if (!src || !src.width || !src.height) return null;
    // the game runs on timers but paints only in animation frames, which stop while VibeBasic's window is hidden or minimised:
    // the canvas would show an old frame (or nothing), and the model would take that for what the game shows now
    const doc = src.ownerDocument;
    if (doc.visibilityState === 'hidden') return null;
    const dpr = doc.defaultView?.devicePixelRatio || 1;
    if (src.width !== Math.round(src.clientWidth * dpr) || src.height !== Math.round(src.clientHeight * dpr)) return null;   // never painted at its size
    try {
      const k = Math.min(1, MAX_SHOT_EDGE / Math.max(src.width, src.height));
      const out = src.ownerDocument.createElement('canvas');
      out.width = Math.max(1, Math.round(src.width * k));
      out.height = Math.max(1, Math.round(src.height * k));
      const g = out.getContext('2d');
      if (!g) return null;
      g.imageSmoothingEnabled = k < 1;
      g.drawImage(src, 0, 0, out.width, out.height);
      const url = out.toDataURL('image/jpeg', 0.85);
      return url.startsWith('data:image/') ? url : null;
    } catch { return null; }   // a canvas tainted by a picture from elsewhere
  },
};

/** A picture of the game control `controlId` in `box`, as a GameShot, or null. */
export function shoot(box: HTMLElement, controlId: string, label: string): GameShot | null {
  const url = gameShots.take(box, controlId);
  return url ? { label, url } : null;
}

/** The parts of a message for `shots`: each picture after a line that says what it shows. */
export const shotParts = (shots: readonly GameShot[]): ContentPart[] =>
  shots.flatMap(s => [{ type: 'text' as const, text: `\n${s.label}:` }, { type: 'image_url' as const, image_url: { url: s.url } }]);

/**
 * Runs a copy of `project` (the form `formName` as its start form) for a moment and takes a picture of its GameView or Game3DView,
 * without any input. Null when the form has no game control, the picture could not be taken or the run was cancelled.
 */
export async function lookAtGame(project: Project, base: Backend, doc: Document,
  o: { formName: string; signal?: AbortSignal; warmupMs?: number }): Promise<string | null> {
  if (o.signal?.aborted) return null;
  const p: Project = structuredClone(project);
  const form = p.forms.find(f => f.name.toLowerCase() === o.formName.toLowerCase());
  const game = form?.controls.find(c => c.type === 'GameView' || c.type === 'Game3DView');
  if (!form || !game) return null;
  p.startupForm = form.name;
  const t = openTry(p, base, doc, { signal: o.signal });
  try {
    try { await t.session.start(); } catch { /* an error comes through onBreak */ }
    await settle(o.warmupMs ?? LOOK_WARMUP_MS);
    return o.signal?.aborted ? null : gameShots.take(t.box, game.id);
  } finally { t.dispose(); }
}
