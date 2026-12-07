// Games to play while the AI works: Minesweeper and Pinball open from the Start menu of the waiting animation (aiAnimation.ts)
// as Win98 windows on its little desktop: a layer over the scene, under the Start menu. They are part of the modal waiting
// dialog, so they get the mouse; they take every key but Tab, so Enter and Esc never reach the dialog (Esc closes the game).
// Minesweeper is a window of its own size; Pinball fills the desktop and follows its size. Each game draws on one canvas and
// stops its timers once its window is gone (the dialog closed).

import { createTitleBar, h } from '../ui98/dom';

export type GameName = 'Minesweeper' | 'Pinball';
export const GAMES: readonly GameName[] = ['Minesweeper', 'Pinball'];
export const isGame = (label: string): label is GameName => (GAMES as readonly string[]).includes(label);

/** The size of the desktop the games are on: the scene above the taskbar. */
export interface Desk { w: number; h: number }
const TITLE = 18, FRAME = 3;   // a window's title bar, and its edge on every side

interface GameWindow { win: HTMLElement; body: HTMLElement; close(): void }
interface Game { keys(e: KeyboardEvent, down: boolean): void; fit?(desk: Desk): void }
const running = new WeakMap<HTMLElement, Game>();
let zTop = 1;

/** The desk's size, from its style (set by the animation, so it is known before layout). */
const deskSize = (layer: HTMLElement): Desk => ({ w: parseFloat(layer.style.width) || 0, h: parseFloat(layer.style.height) || 0 });
const toFront = (win: HTMLElement): void => { win.style.zIndex = String(++zTop); };

/** A Win98 window on `layer`; Esc closes it, the other keys but Tab go to `onKey`. The title bar moves it on the desktop. */
function gameWindow(doc: Document, layer: HTMLElement, name: GameName, onKey: (e: KeyboardEvent, down: boolean) => void): GameWindow {
  const close = (): void => { win.remove(); };
  const title = createTitleBar(name, { onClose: close });
  title.bar.style.height = `${TITLE}px`;
  const body = h('div', { class: 'window-body', style: 'margin:2px 0 0;padding:0;user-select:none;-webkit-user-select:none' });
  const win = h('div', {
    class: 'window ai-game', 'data-ai-game': name, tabindex: '-1', role: 'dialog', 'aria-label': name,
    style: `position:absolute;left:0;top:0;padding:${FRAME}px;box-sizing:border-box;outline:none;pointer-events:auto;box-shadow:var(--w98-window)`,
  }, title.bar, body);
  toFront(win);
  layer.appendChild(win);
  win.addEventListener('mousedown', () => toFront(win), true);
  win.addEventListener('keydown', e => {
    if (e.key === 'Tab') return;
    e.preventDefault();   // the dialog under it never sees Enter or Esc from a game
    if (e.key === 'Escape') { close(); return; }
    onKey(e, true);
  });
  win.addEventListener('keyup', e => { if (e.key !== 'Tab') { e.preventDefault(); onKey(e, false); } });
  title.bar.addEventListener('mousedown', e => {
    if (e.button !== 0 || (e.target as Element).closest('.title-bar-controls')) return;
    e.preventDefault();
    win.focus({ preventScroll: true });
    const sx = e.clientX, sy = e.clientY, x0 = win.offsetLeft, y0 = win.offsetTop;
    const move = (ev: MouseEvent): void => { win.style.left = `${x0 + ev.clientX - sx}px`; win.style.top = `${y0 + ev.clientY - sy}px`; keepOn(win, deskSize(layer)); };
    const up = (): void => { doc.removeEventListener('mousemove', move, true); doc.removeEventListener('mouseup', up, true); };
    doc.addEventListener('mousemove', move, true);
    doc.addEventListener('mouseup', up, true);
  });
  return { win, body, close };
}

/** Keeps a part of the title bar on the desktop, so a window can always be taken back. */
function keepOn(win: HTMLElement, desk: Desk): void {
  const w = win.offsetWidth || parseFloat(win.style.width) || 0;
  const x = parseFloat(win.style.left) || 0, y = parseFloat(win.style.top) || 0;
  win.style.left = `${Math.round(Math.min(desk.w - 40, Math.max(40 - w, x)))}px`;
  win.style.top = `${Math.round(Math.min(desk.h - TITLE, Math.max(0, y)))}px`;
}

/** A canvas of `w` x `h` CSS pixels, sharp on a high-density screen; `size` gives it another size. */
function canvas(doc: Document, w: number, ht: number) {
  const el = h('canvas', { style: 'display:block' });
  const dpr = Math.max(1, Math.round(doc.defaultView?.devicePixelRatio ?? 1));
  let g: CanvasRenderingContext2D | null = null;
  try { g = el.getContext('2d'); } catch { g = null; }   // none under jsdom
  const size = (cw: number, ch: number): void => {
    el.style.width = `${cw}px`; el.style.height = `${ch}px`;
    el.width = Math.max(1, cw * dpr); el.height = Math.max(1, ch * dpr);
    g?.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  size(w, ht);
  return { el, g, dpr, size };
}

/**
 * Opens `name` on the desktop `layer` of the waiting animation (the one already open comes to the front instead).
 * Answers its window.
 */
export function openGame(doc: Document, name: GameName, layer: HTMLElement): HTMLElement {
  const open = layer.querySelector<HTMLElement>(`.ai-game[data-ai-game="${name}"]`);
  if (open) { toFront(open); open.focus({ preventScroll: true }); return open; }
  let game: Game | null = null;
  const gw = gameWindow(doc, layer, name, (e, down) => game?.keys(e, down));
  const desk = deskSize(layer);
  game = name === 'Minesweeper' ? minesweeper(doc, gw, desk) : pinball(doc, gw, desk);
  running.set(gw.win, game);
  gw.win.focus({ preventScroll: true });
  return gw.win;
}

/** The desktop got another size: Pinball fills it again, the other windows stay on it. */
export function fitGames(layer: HTMLElement): void {
  const desk = deskSize(layer);
  for (const win of layer.querySelectorAll<HTMLElement>('.ai-game')) {
    running.get(win)?.fit?.(desk);
    keepOn(win, desk);
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Drawing helpers shared by the two games

type G = CanvasRenderingContext2D;
const fill = (g: G, x: number, y: number, w: number, ht: number, c: string): void => { g.fillStyle = c; g.fillRect(x, y, w, ht); };
/** A Win98 bevel `n` pixels deep: raised (light top left) or sunken. */
function bevel(g: G, x: number, y: number, w: number, ht: number, n: number, raised: boolean): void {
  const [tl, br] = raised ? ['#fff', '#808080'] : ['#808080', '#fff'];
  for (let i = 0; i < n; i++) {
    fill(g, x + i, y + i, w - 2 * i, 1, tl); fill(g, x + i, y + i, 1, ht - 2 * i, tl);
    fill(g, x + i, y + ht - 1 - i, w - 2 * i, 1, br); fill(g, x + w - 1 - i, y + i, 1, ht - 2 * i, br);
  }
}

const SEGMENTS: Record<string, string> = {
  '0': 'abcdef', '1': 'bc', '2': 'abged', '3': 'abgcd', '4': 'fgbc', '5': 'afgcd', '6': 'afgedc', '7': 'abc', '8': 'abcdefg', '9': 'abcdfg', '-': 'g',
};
const SEG_RECTS: Record<string, [number, number, number, number]> = {
  a: [2, 1, 9, 2], b: [10, 2, 2, 9], c: [10, 12, 2, 9], d: [2, 20, 9, 2], e: [1, 12, 2, 9], f: [1, 2, 2, 9], g: [2, 10, 9, 2],
};
/** A three-digit red LCD counter, 41 x 25, as on Minesweeper's panel. */
function lcd(g: G, x: number, y: number, value: number): void {
  fill(g, x, y, 41, 25, '#000');
  const v = Math.max(-99, Math.min(999, Math.trunc(value)));
  const text = v < 0 ? `-${String(-v).padStart(2, '0')}` : String(v).padStart(3, '0');
  [...text].forEach((ch, i) => {
    const on = SEGMENTS[ch] ?? '';
    for (const [s, [sx, sy, w, ht]] of Object.entries(SEG_RECTS)) fill(g, x + 1 + i * 13 + sx, y + 1 + sy, w, ht, on.includes(s) ? '#ff0000' : '#400000');
  });
}

// ---------------------------------------------------------------------------------------------------------------------
// Minesweeper: Beginner, 9 x 9 with 10 mines. Left click opens a square (the first one is never a mine), right click flags
// it, a click on a number whose flags are all placed opens the squares around it; the face starts a new game (F2 as well).

const MS_COLS = 9, MS_ROWS = 9, MS_MINES = 10, CELL = 16;
const NUMBER_INK = ['', '#0000ff', '#008000', '#ff0000', '#000080', '#800000', '#008080', '#000', '#808080'];

interface Square { mine: boolean; open: boolean; flag: boolean; near: number }

function minesweeper(doc: Document, gw: GameWindow, desk: Desk): Game {
  const W = 12 + MS_COLS * CELL + 6, PANEL = 37, FX = 9, FY = 6 + PANEL + 6 + 3;
  const H = FY + MS_ROWS * CELL + 3 + 6;
  const { el, g } = canvas(doc, W, H);
  el.style.cursor = 'default';
  gw.body.appendChild(el);
  // its own size, at the right of the desktop (the robot stays in sight on the left), with room above it for the sheep
  const ww = W + 2 * FRAME, wh = H + 2 * FRAME + TITLE + 2;
  Object.assign(gw.win.style, { width: `${ww}px`, height: `${wh}px`, left: `${Math.max(0, desk.w - ww - 6)}px`, top: `${Math.max(0, Math.min(22, desk.h - wh))}px` });
  const face = { x: Math.floor(W / 2) - 13, y: 6 + 6, w: 26, h: 26 };

  let squares: Square[] = [];
  let state: 'ready' | 'playing' | 'won' | 'lost' = 'ready';
  let seconds = 0, started = 0, exploded = -1;
  let pressCell = -1, pressFace = false, onFace = false, down = false;
  const at = (c: number, r: number): number => r * MS_COLS + c;
  const around = (i: number): number[] => {
    const c = i % MS_COLS, r = Math.floor(i / MS_COLS), out: number[] = [];
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      const cc = c + dc, rr = r + dr;
      if ((dc || dr) && cc >= 0 && rr >= 0 && cc < MS_COLS && rr < MS_ROWS) out.push(at(cc, rr));
    }
    return out;
  };
  const reset = (): void => {
    squares = Array.from({ length: MS_COLS * MS_ROWS }, () => ({ mine: false, open: false, flag: false, near: 0 }));
    state = 'ready'; seconds = 0; exploded = -1;
    draw();
  };
  /** The mines go down at the first click, never on that square nor next to it. */
  const layMines = (safe: number): void => {
    const keep = new Set([safe, ...around(safe)]);
    const free = squares.map((_, i) => i).filter(i => !keep.has(i));
    for (let n = 0; n < MS_MINES && free.length; n++) squares[free.splice(Math.floor(Math.random() * free.length), 1)[0]].mine = true;
    squares.forEach((s, i) => { s.near = around(i).filter(j => squares[j].mine).length; });
  };
  const flags = (): number => squares.filter(s => s.flag).length;
  const openSquare = (i: number): void => {
    const s = squares[i];
    if (s.open || s.flag) return;
    if (state === 'ready') { layMines(i); state = 'playing'; started = Date.now(); seconds = 1; }
    if (s.mine) { s.open = true; exploded = i; state = 'lost'; return; }
    // flood fill from an empty square
    const todo = [i];
    while (todo.length) {
      const j = todo.pop()!, q = squares[j];
      if (q.open || q.flag) continue;
      q.open = true;
      if (q.near === 0) todo.push(...around(j));
    }
    if (squares.every(q => q.mine || q.open)) { state = 'won'; for (const q of squares) if (q.mine) q.flag = true; }
  };
  const chord = (i: number): void => {
    const s = squares[i];
    if (!s.open || !s.near) return;
    const ring = around(i);
    if (ring.filter(j => squares[j].flag).length !== s.near) return;
    for (const j of ring) if (state === 'playing') openSquare(j);
  };

  const cellAt = (x: number, y: number): number => {
    const c = Math.floor((x - FX) / CELL), r = Math.floor((y - FY) / CELL);
    return c >= 0 && r >= 0 && c < MS_COLS && r < MS_ROWS ? at(c, r) : -1;
  };
  const inFace = (x: number, y: number): boolean => x >= face.x && y >= face.y && x < face.x + face.w && y < face.y + face.h;
  const point = (e: MouseEvent): [number, number] => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const over = (): boolean => state === 'won' || state === 'lost';

  el.addEventListener('contextmenu', e => e.preventDefault());
  el.addEventListener('mousedown', e => {
    const [x, y] = point(e);
    if (e.button === 2) {
      const i = cellAt(x, y);
      if (i >= 0 && !over() && !squares[i].open) { squares[i].flag = !squares[i].flag; draw(); }
      return;
    }
    if (e.button !== 0) return;
    down = true;
    onFace = pressFace = inFace(x, y);
    pressCell = over() ? -1 : cellAt(x, y);
    draw();
  });
  el.addEventListener('mousemove', e => {
    if (!down) return;
    const [x, y] = point(e);
    if (onFace) pressFace = inFace(x, y);
    else if (!over()) pressCell = cellAt(x, y);
    draw();
  });
  const release = (e: MouseEvent): void => {
    if (!down) return;
    down = false;
    const [x, y] = point(e);
    if (pressFace && inFace(x, y)) reset();
    else if (!over()) {
      const i = cellAt(x, y);
      if (i >= 0) { if (squares[i].open) chord(i); else openSquare(i); }
    }
    onFace = pressFace = false; pressCell = -1;
    draw();
  };
  doc.addEventListener('mouseup', release, true);

  const timer = setInterval(() => {
    if (!gw.win.isConnected) { clearInterval(timer); doc.removeEventListener('mouseup', release, true); return; }
    if (state === 'playing') {
      const s = Math.min(999, 1 + Math.floor((Date.now() - started) / 1000));
      if (s !== seconds) { seconds = s; draw(); }
    }
  }, 250);

  function drawFace(x: number, y: number, pressed: boolean): void {
    fill(g!, x, y, 26, 26, '#808080');
    fill(g!, x + 1, y + 1, 24, 24, '#c0c0c0');
    bevel(g!, x + 1, y + 1, 24, 24, 2, !pressed);
    const o = pressed ? 1 : 0, cx = x + 13 + o, cy = y + 13 + o;
    g!.fillStyle = '#ffff00'; g!.strokeStyle = '#000'; g!.lineWidth = 1;
    g!.beginPath(); g!.arc(cx, cy, 8, 0, Math.PI * 2); g!.fill(); g!.stroke();
    g!.fillStyle = '#000';
    const worried = down && pressCell >= 0;
    if (state === 'lost') {
      for (const ex of [-3, 3]) { g!.beginPath(); g!.moveTo(cx + ex - 1.5, cy - 4.5); g!.lineTo(cx + ex + 1.5, cy - 1.5); g!.moveTo(cx + ex + 1.5, cy - 4.5); g!.lineTo(cx + ex - 1.5, cy - 1.5); g!.stroke(); }
      g!.beginPath(); g!.arc(cx, cy + 5, 3, Math.PI, 0); g!.stroke();
    } else if (state === 'won') {
      fill(g!, cx - 6, cy - 4, 5, 3, '#000'); fill(g!, cx + 1, cy - 4, 5, 3, '#000'); fill(g!, cx - 7, cy - 4, 14, 1, '#000');
      g!.beginPath(); g!.arc(cx, cy + 1, 4, 0.2, Math.PI - 0.2); g!.stroke();
    } else {
      fill(g!, cx - 4, cy - 3, 2, 2, '#000'); fill(g!, cx + 2, cy - 3, 2, 2, '#000');
      g!.beginPath();
      if (worried) g!.arc(cx, cy + 3, 2, 0, Math.PI * 2);
      else g!.arc(cx, cy + 1, 4, 0.3, Math.PI - 0.3);
      g!.stroke();
    }
  }
  function drawMine(x: number, y: number): void {
    const cx = x + 8, cy = y + 8;
    g!.strokeStyle = '#000'; g!.lineWidth = 1;
    g!.beginPath(); g!.moveTo(cx - 6, cy); g!.lineTo(cx + 6, cy); g!.moveTo(cx, cy - 6); g!.lineTo(cx, cy + 6);
    g!.moveTo(cx - 4, cy - 4); g!.lineTo(cx + 4, cy + 4); g!.moveTo(cx + 4, cy - 4); g!.lineTo(cx - 4, cy + 4); g!.stroke();
    g!.fillStyle = '#000'; g!.beginPath(); g!.arc(cx, cy, 4, 0, Math.PI * 2); g!.fill();
    fill(g!, cx - 2, cy - 2, 2, 2, '#fff');
  }
  function drawFlag(x: number, y: number): void {
    fill(g!, x + 4, y + 11, 8, 2, '#000'); fill(g!, x + 6, y + 10, 4, 1, '#000'); fill(g!, x + 8, y + 4, 1, 7, '#000');
    g!.fillStyle = '#ff0000'; g!.beginPath(); g!.moveTo(x + 9, y + 3); g!.lineTo(x + 9, y + 9); g!.lineTo(x + 4, y + 6); g!.closePath(); g!.fill();
  }
  function draw(): void {
    if (!g) return;
    fill(g, 0, 0, W, H, '#c0c0c0');
    bevel(g, 0, 0, W, H, 3, true);
    bevel(g, 6, 6, W - 12, PANEL, 2, false);
    lcd(g, 12, 12, MS_MINES - flags());
    lcd(g, W - 12 - 41, 12, seconds);
    drawFace(face.x, face.y, pressFace);
    bevel(g, FX - 3, FY - 3, MS_COLS * CELL + 6, MS_ROWS * CELL + 6, 3, false);
    g.font = 'bold 12px Tahoma, Verdana, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    squares.forEach((s, i) => {
      const x = FX + (i % MS_COLS) * CELL, y = FY + Math.floor(i / MS_COLS) * CELL;
      const shown = s.open || (state === 'lost' && s.mine && !s.flag);
      const pressed = !shown && !s.flag && down && !over() && (i === pressCell || (pressCell >= 0 && squares[pressCell].open && around(pressCell).includes(i)));
      if (!shown && !pressed) {
        fill(g, x, y, CELL, CELL, '#c0c0c0');
        bevel(g, x, y, CELL, CELL, 2, true);
        if (s.flag) {
          drawFlag(x, y);
          if (state === 'lost' && !s.mine) { g.strokeStyle = '#ff0000'; g.beginPath(); g.moveTo(x + 2, y + 2); g.lineTo(x + 14, y + 14); g.moveTo(x + 14, y + 2); g.lineTo(x + 2, y + 14); g.stroke(); }
        }
        return;
      }
      fill(g, x, y, CELL, CELL, i === exploded ? '#ff0000' : '#c0c0c0');
      fill(g, x, y, CELL, 1, '#808080'); fill(g, x, y, 1, CELL, '#808080');
      if (pressed) return;
      if (s.mine) drawMine(x, y);
      else if (s.near) { g.fillStyle = NUMBER_INK[s.near]; g.fillText(String(s.near), x + 8.5, y + 9); }
    });
  }

  reset();
  return { keys: (e, isDown) => { if (isDown && e.key === 'F2') reset(); } };
}

// ---------------------------------------------------------------------------------------------------------------------
// Pinball: one table with three bumpers, two slingshots, three rollover lights and a plunger lane. Z or Left Arrow and
// / or Right Arrow work the flippers (a click on the left or right half of the table too), Space pulls the plunger (hold
// it for more power). Three balls; the game waits while its window does not have the focus.

const PW = 240, PH = 372, BALL_R = 5, GRAVITY = 520, MAX_SPEED = 1100;
const FLIP_LEN = 34, FLIP_REST = 0.5, FLIP_UP = -0.45;
const LANE_X = 212, RIGHT_X = 232, LANE_FLOOR = 358;
let pinballHigh = 0;

interface Wall { ax: number; ay: number; bx: number; by: number; e: number; kick?: number; score?: number; lit?: number }
interface Bumper { x: number; y: number; r: number; lit: number }
interface Flipper { px: number; py: number; side: 1 | -1; a: number; held: boolean }

/** A quarter circle as walls, from angle a0 to a1 around (cx, cy). */
function arc(cx: number, cy: number, r: number, a0: number, a1: number, n = 8): Wall[] {
  const out: Wall[] = [];
  for (let i = 0; i < n; i++) {
    const s = a0 + (a1 - a0) * i / n, t = a0 + (a1 - a0) * (i + 1) / n;
    out.push({ ax: cx + r * Math.cos(s), ay: cy + r * Math.sin(s), bx: cx + r * Math.cos(t), by: cy + r * Math.sin(t), e: 0.4 });
  }
  return out;
}

function tableWalls(): Wall[] {
  const wall = (ax: number, ay: number, bx: number, by: number, e = 0.4): Wall => ({ ax, ay, bx, by, e });
  return [
    wall(8, 60, 8, 290),                                  // left side
    ...arc(60, 60, 52, Math.PI, Math.PI * 1.5),           // top left corner
    wall(60, 8, 180, 8),                                  // top
    ...arc(180, 60, 52, Math.PI * 1.5, Math.PI * 2),      // top right corner: the plunger's shot turns left here
    wall(RIGHT_X, 60, RIGHT_X, LANE_FLOOR),               // right side
    wall(LANE_X, 112, LANE_X, LANE_FLOOR),                // the plunger lane
    wall(LANE_X, LANE_FLOOR, RIGHT_X, LANE_FLOOR, 0.1),   // the plunger
    wall(8, 290, 70, 334),                                // slopes down to the flippers
    wall(LANE_X, 290, 150, 334),
    // slingshots: they kick the ball back up
    { ax: 28, ay: 236, bx: 58, by: 296, e: 0.6, kick: 260, score: 50, lit: 0 },
    { ax: 192, ay: 236, bx: 162, by: 296, e: 0.6, kick: 260, score: 50, lit: 0 },
    // posts under the top lights
    wall(98, 30, 98, 48), wall(122, 30, 122, 48),
  ];
}

function closestOn(px: number, py: number, ax: number, ay: number, bx: number, by: number): [number, number, number] {
  const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
  const t = len2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2)) : 0;
  return [ax + t * dx, ay + t * dy, t];
}

function pinball(doc: Document, gw: GameWindow, desk: Desk): Game {
  const { el, g, dpr, size } = canvas(doc, PW, PH);
  el.style.cursor = 'pointer';
  el.setAttribute('role', 'img');
  gw.body.append(el);
  // The window fills the desktop: the table as tall as it fits (scale `k`), the score panel beside it.
  let k = 1, cw = PW, ch = PH;
  const fit = (d: Desk): void => {
    Object.assign(gw.win.style, { left: '0px', top: '0px', width: `${d.w}px`, height: `${d.h}px` });
    cw = Math.max(60, d.w - 2 * FRAME); ch = Math.max(60, d.h - 2 * FRAME - TITLE - 2);
    k = Math.min(ch / PH, (cw - 96) / PW);
    size(cw, ch);
  };
  fit(desk);

  const walls = tableWalls();
  const bumpers: Bumper[] = [{ x: 70, y: 118, r: 13, lit: 0 }, { x: 150, y: 118, r: 13, lit: 0 }, { x: 110, y: 172, r: 13, lit: 0 }];
  const lights = [{ x: 86, on: false }, { x: 110, on: false }, { x: 134, on: false }];
  const flippers: Flipper[] = [{ px: 70, py: 336, side: 1, a: FLIP_REST, held: false }, { px: 150, py: 336, side: -1, a: FLIP_REST, held: false }];
  const ball = { x: 222, y: LANE_FLOOR - BALL_R, vx: 0, vy: 0 };
  let score = 0, balls = 3, over = false, power = 0, charging = false, bonusFlash = 0, message = '';
  let shown = '';

  const newBall = (): void => { Object.assign(ball, { x: 222, y: LANE_FLOOR - BALL_R, vx: 0, vy: 0 }); };
  const newGame = (): void => { score = 0; balls = 3; over = false; message = ''; for (const l of lights) l.on = false; newBall(); };
  const inLane = (): boolean => ball.x > LANE_X && ball.y > LANE_FLOOR - 40 && Math.abs(ball.vy) < 30;
  const add = (n: number): void => { if (!over) score += n; };

  const flipperTip = (f: Flipper): [number, number] => [f.px + f.side * FLIP_LEN * Math.cos(f.a), f.py + FLIP_LEN * Math.sin(f.a)];

  /** Pushes the ball out of a capsule from (ax, ay) to (bx, by) and bounces it off; `surface` gives the moving surface's speed. */
  const bounce = (ax: number, ay: number, bx: number, by: number, thick: (t: number) => number, e: number,
    surface?: (cx: number, cy: number) => [number, number]): boolean => {
    const [cx, cy, t] = closestOn(ball.x, ball.y, ax, ay, bx, by);
    let dx = ball.x - cx, dy = ball.y - cy;
    const reach = BALL_R + thick(t), d = Math.hypot(dx, dy);
    if (d >= reach) return false;
    if (d < 1e-6) { dx = 0; dy = -1; } else { dx /= d; dy /= d; }
    ball.x = cx + dx * reach; ball.y = cy + dy * reach;
    const [sx, sy] = surface ? surface(cx, cy) : [0, 0];
    const rx = ball.vx - sx, ry = ball.vy - sy, vn = rx * dx + ry * dy;
    if (vn < 0) { ball.vx = sx + rx - (1 + e) * vn * dx; ball.vy = sy + ry - (1 + e) * vn * dy; }
    return true;
  };

  const step = (dt: number): void => {
    for (const f of flippers) {
      const before = f.a, target = f.held ? FLIP_UP : FLIP_REST;
      f.a = target < f.a ? Math.max(target, f.a - 22 * dt) : Math.min(target, f.a + 12 * dt);
      const w = (f.a - before) / dt * f.side;   // the world angle turns the other way for the right flipper
      bounce(f.px, f.py, ...flipperTip(f), t => 5 - 2.5 * t, 0.25, (cx, cy) => [-w * (cy - f.py), w * (cx - f.px)]);
    }
    ball.vy += GRAVITY * dt;
    ball.x += ball.vx * dt; ball.y += ball.vy * dt;
    for (const wl of walls) {
      if (bounce(wl.ax, wl.ay, wl.bx, wl.by, () => 1, wl.e) && wl.kick) {
        const nx = wl.by - wl.ay, ny = -(wl.bx - wl.ax), len = Math.hypot(nx, ny);
        const s = (ball.x - wl.ax) * nx + (ball.y - wl.ay) * ny < 0 ? -1 : 1;   // kick away from the side the ball is on
        ball.vx += s * nx / len * wl.kick; ball.vy += s * ny / len * wl.kick;
        wl.lit = 0.15; add(wl.score ?? 0);
      }
    }
    for (const b of bumpers) {
      const dx = ball.x - b.x, dy = ball.y - b.y, d = Math.hypot(dx, dy);
      if (d < b.r + BALL_R && d > 0) {
        const nx = dx / d, ny = dy / d;
        ball.x = b.x + nx * (b.r + BALL_R); ball.y = b.y + ny * (b.r + BALL_R);
        const vn = ball.vx * nx + ball.vy * ny;
        if (vn < 0) { ball.vx -= 2 * vn * nx; ball.vy -= 2 * vn * ny; }
        ball.vx += nx * 280; ball.vy += ny * 280;
        b.lit = 0.15; add(100);
      }
    }
    for (const l of lights) {
      if (!l.on && Math.hypot(ball.x - l.x, ball.y - 38) < 8) {
        l.on = true; add(250);
        if (lights.every(x => x.on)) { add(1000); bonusFlash = 1.2; for (const x of lights) x.on = false; }
      }
    }
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > MAX_SPEED) { ball.vx *= MAX_SPEED / speed; ball.vy *= MAX_SPEED / speed; }
  };

  const drain = (): void => {
    balls--;
    if (balls > 0) { message = `Ball ${4 - balls}`; newBall(); return; }
    over = true; message = 'GAME OVER';
    if (score > pinballHigh) pinballHigh = score;
  };

  const frame = (dt: number): void => {
    if (charging) power = Math.min(1, power + dt * 1.2);
    for (const wl of walls) if (wl.lit) wl.lit = Math.max(0, wl.lit - dt);
    for (const b of bumpers) b.lit = Math.max(0, b.lit - dt);
    bonusFlash = Math.max(0, bonusFlash - dt);
    if (over) return;
    const n = Math.max(1, Math.ceil(dt / 0.002));
    for (let i = 0; i < n; i++) step(dt / n);
    if (ball.y > PH + 20) drain();
  };

  const launch = (): void => {
    if (over) { newGame(); return; }
    if (inLane()) { ball.vy = -(650 + 330 * power); message = ''; }
  };
  const press = (key: string, isDown: boolean): void => {
    const k = key.toLowerCase();
    if (k === 'z' || k === 'arrowleft' || k === 'shift') flippers[0].held = isDown;
    else if (k === 'x' || k === '/' || k === '-' || k === 'arrowright') flippers[1].held = isDown;
    else if (k === ' ' || k === 'enter' || k === 'arrowdown') {
      if (isDown && !charging) { charging = true; power = 0; }
      else if (!isDown && charging) { charging = false; launch(); power = 0; }
    }
  };
  // The mouse: the left or right half works that flipper; on the plunger lane it pulls the plunger.
  let mouseSide: 'left' | 'right' | 'plunger' | null = null;
  el.addEventListener('mousedown', e => {
    if (e.button !== 0) return;
    e.preventDefault();
    gw.win.focus({ preventScroll: true });
    const x = (e.clientX - el.getBoundingClientRect().left) / k;   // in table units; the panel is past the table
    mouseSide = over || x > LANE_X ? 'plunger' : x < PW / 2 ? 'left' : 'right';
    if (mouseSide === 'plunger') press(' ', true); else flippers[mouseSide === 'left' ? 0 : 1].held = true;
  });
  const mouseUp = (): void => {
    if (mouseSide === 'plunger') press(' ', false);
    else if (mouseSide) flippers[mouseSide === 'left' ? 0 : 1].held = false;
    mouseSide = null;
  };
  doc.addEventListener('mouseup', mouseUp, true);

  const focused = (): boolean => gw.win.contains(doc.activeElement);
  const draw = (paused: boolean): void => {
    const ballNo = Math.min(3, 4 - balls);
    const text = `Score: ${score}, ball ${ballNo} of 3, high score: ${pinballHigh}`;
    if (text !== shown) { shown = text; el.setAttribute('aria-label', `Pinball. ${text}`); }
    if (!g) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawPanel(paused, ballNo);
    g.setTransform(dpr * k, 0, 0, dpr * k, 0, 0);
    const grad = g.createLinearGradient(0, 0, 0, PH);
    grad.addColorStop(0, '#101060'); grad.addColorStop(1, '#000020');
    g.fillStyle = grad; g.fillRect(0, 0, PW, PH);
    // the table's name, faint behind everything
    g.save(); g.fillStyle = bonusFlash > 0 && Math.floor(bonusFlash * 8) % 2 ? '#ffff00' : 'rgba(255,255,255,0.12)';
    g.font = 'bold 20px Tahoma, Verdana, sans-serif'; g.textAlign = 'center'; g.fillText('VIBE', 110, 236); g.fillText('PINBALL', 110, 258); g.restore();
    g.lineCap = 'round';
    for (const wl of walls) {
      g.strokeStyle = wl.kick ? (wl.lit ? '#ffffff' : '#ff8000') : '#c0c0c0';
      g.lineWidth = wl.kick ? 4 : 2;
      g.beginPath(); g.moveTo(wl.ax, wl.ay); g.lineTo(wl.bx, wl.by); g.stroke();
    }
    for (const l of lights) {
      g.fillStyle = l.on ? '#00ff00' : '#004000'; g.beginPath(); g.arc(l.x, 38, 4, 0, Math.PI * 2); g.fill();
    }
    for (const b of bumpers) {
      g.fillStyle = b.lit ? '#ffffff' : '#c00000'; g.beginPath(); g.arc(b.x, b.y, b.r, 0, Math.PI * 2); g.fill();
      g.strokeStyle = b.lit ? '#ff0000' : '#ffff00'; g.lineWidth = 3; g.beginPath(); g.arc(b.x, b.y, b.r - 3, 0, Math.PI * 2); g.stroke();
    }
    for (const f of flippers) {
      const [tx, ty] = flipperTip(f);
      g.strokeStyle = '#ffff00'; g.lineWidth = 8; g.beginPath(); g.moveTo(f.px, f.py); g.lineTo(tx, ty); g.stroke();
      g.fillStyle = '#800000'; g.beginPath(); g.arc(f.px, f.py, 2, 0, Math.PI * 2); g.fill();
    }
    // the plunger: its spring is drawn shorter the harder it is pulled
    const top = LANE_FLOOR + 1 + power * 8;
    g.fillStyle = '#808080'; g.fillRect(LANE_X + 6, top, 8, PH - top);
    g.fillStyle = '#c0c0c0'; g.fillRect(LANE_X + 3, top, 14, 3);
    const shade = g.createRadialGradient(ball.x - 2, ball.y - 2, 1, ball.x, ball.y, BALL_R);
    shade.addColorStop(0, '#ffffff'); shade.addColorStop(1, '#707070');
    g.fillStyle = shade; g.beginPath(); g.arc(ball.x, ball.y, BALL_R, 0, Math.PI * 2); g.fill();
  };
  /** The panel beside the table: score, ball, high score, what to do now, and the keys. */
  const drawPanel = (paused: boolean, ballNo: number): void => {
    if (!g) return;
    const x = Math.round(PW * k) + 4, w = cw - x;
    fill(g, 0, 0, cw, ch, '#c0c0c0');
    fill(g, x, 0, w, ch, '#000020');
    bevel(g, x, 0, w, ch, 1, false);
    const cx = x + w / 2;
    g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.font = 'bold 13px Tahoma, Verdana, sans-serif';
    g.fillStyle = bonusFlash > 0 && Math.floor(bonusFlash * 8) % 2 ? '#ffffff' : '#ffff00';
    g.fillText('VIBE PINBALL', cx, 17);
    // the score in a dot-matrix style box
    fill(g, x + 8, 26, w - 16, 24, '#000');
    g.font = 'bold 18px "Courier New", monospace'; g.fillStyle = '#ff8000';
    g.fillText(String(score).padStart(7, ' '), cx, 44);
    g.font = '11px Tahoma, Verdana, sans-serif'; g.fillStyle = '#c0c0c0';
    g.fillText(`Ball ${ballNo} of 3`, cx, 66);
    g.fillText(`High score ${pinballHigh}`, cx, 80);
    const say = paused ? ['Paused', 'click to play'] : over ? ['GAME OVER', 'Space: new game'] : message ? [message, ''] : inLane() ? ['Hold Space', 'to launch'] : ['', ''];
    g.font = 'bold 12px Tahoma, Verdana, sans-serif'; g.fillStyle = over ? '#ff4040' : '#ffff00';
    g.fillText(say[0], cx, 104);
    g.font = '11px Tahoma, Verdana, sans-serif'; g.fillText(say[1], cx, 118);
    const keys = [['Z  ←', 'left flipper'], ['X  →', 'right flipper'], ['Space', 'launch'], ['Esc', 'close']];
    g.font = '10px Tahoma, Verdana, sans-serif'; g.fillStyle = '#8080ff';
    const top = Math.max(128, ch - 6 - keys.length * 12);
    keys.forEach(([key, what], i) => {
      g.textAlign = 'left'; g.fillText(key, x + 8, top + 10 + i * 12);
      g.textAlign = 'right'; g.fillText(what, x + w - 8, top + 10 + i * 12);
    });
  };

  const win = doc.defaultView;
  let last = 0;
  const loop = (now: number): void => {
    if (!gw.win.isConnected) { doc.removeEventListener('mouseup', mouseUp, true); return; }
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    const paused = !focused();
    if (paused) { for (const f of flippers) f.held = false; charging = false; power = 0; }
    else frame(dt);
    draw(paused);
    win?.requestAnimationFrame(loop);
  };
  newGame();
  message = 'Ball 1';
  draw(false);
  win?.requestAnimationFrame(loop);
  return { keys: (e, isDown) => { if (!e.repeat || !isDown) press(e.key, isDown); }, fit: d => { fit(d); draw(!focused()); } };
}
