// The text the model has streamed so far, drawn into the waiting dialog's inset box: thinking in grey, the answer in black.
import { h } from '../ui98/dom';
import type { AiDeltaKind } from './sse';

export const THINKING_COLOR = '#808080';
export const FIX_SEPARATOR = '--- Checking and fixing ---';

/** `node` holds `view`, what is shown of `text` (an answer in JSON readable); only the last segment still grows. */
type Seg = { kind: AiDeltaKind | 'sep'; text: string; node?: Text; shown: number; view?: string };

const JSON_ANSWER = /^\s*(?:```(?:json)?\s*)?\{/;
const ESCAPE = /\\(u[0-9a-fA-F]{4}|["\\/bfnrt])/g;
const ESCAPED: Record<string, string> = { n: '\n', t: '\t', r: '', b: '', f: '', '"': '"', '\\': '\\', '/': '/' };
/**
 * An answer in JSON (form mode) as it is read: its strings' escapes as the characters they stand for, so the code in it shows
 * with its lines and quotes (live 2026-12-07: the waiting window showed `\n` and `\"` all through the code). A backslash at
 * the end waits for the character after it, so what is shown only grows.
 */
export function readableAnswer(text: string): string {
  if (!JSON_ANSWER.test(text)) return text;
  // an odd run of backslashes at the end (with the start of a \\u escape): the last one starts an escape still to come
  const tail = /(\\+)(?:u[0-9a-fA-F]{0,3})?$/.exec(text);
  const whole = tail && tail[1].length % 2 ? text.slice(0, tail.index + tail[1].length - 1) : text;
  return whole.replace(ESCAPE, (_, e: string) => e.length === 5 ? String.fromCharCode(parseInt(e.slice(1), 16)) : ESCAPED[e]);
}

const requestFrame = (f: () => void): number =>
  typeof requestAnimationFrame === 'function' ? requestAnimationFrame(f) : (setTimeout(f, 16) as unknown as number);
const cancelFrame = (id: number): void => {
  if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(id); else clearTimeout(id);
};

/**
 * Survives from one waiting dialog to the next, so the check-and-fix retry continues in the same text.
 * DOM updates are batched per animation frame and only append what is new; the box follows the end of the text unless the user
 * scrolled up.
 */
export class StreamLog {
  private segs: Seg[] = [];
  private box: HTMLElement | null = null;
  private pending = 0;
  /** Segments before this one are finished and drawn in full. */
  private drawn = 0;

  add(kind: AiDeltaKind, text: string): void {
    const last = this.segs[this.segs.length - 1];
    if (last && last.kind === kind) last.text += text;
    else this.segs.push({ kind, text: (kind === 'content' && last?.kind === 'reasoning' ? '\n\n' : '') + text, shown: 0 });
    this.schedule();
  }

  /** Every character added so far (it only grows; the progress line is worked out again only when it changed). */
  get size(): number { return this.segs.reduce((n, g) => n + g.text.length, 0); }

  /** The answer text of the request now streaming: what came after the last separator, without the thinking. */
  answer(): string {
    let i = this.segs.length;
    while (i > 0 && this.segs[i - 1].kind !== 'sep') i--;
    return this.segs.slice(i).filter(g => g.kind === 'content').map(g => g.text).join('');
  }

  /** A line between the first answer and the retry. */
  separator(line = FIX_SEPARATOR): void {
    if (this.segs.length) this.segs.push({ kind: 'sep', text: `\n\n${line}\n\n`, shown: 0 });
    this.schedule();
  }

  /** A block of VibeBasic's own text before the answer (what the game probe saw); the answer starts after it. */
  note(text: string): void {
    this.segs.push({ kind: 'sep', text: `${text.trimEnd()}

`, shown: 0 });
    this.schedule();
  }

  /** Draws into `box` (a fresh element per dialog) and keeps it up to date until `detach`. */
  attach(box: HTMLElement): void {
    this.box = box;
    for (const g of this.segs) { g.node = undefined; g.shown = 0; g.view = undefined; }
    this.drawn = 0;
    this.flush();
  }

  detach(): void {
    this.box = null;
    if (this.pending) { cancelFrame(this.pending); this.pending = 0; }
  }

  private schedule(): void {
    if (!this.box || this.pending) return;
    this.pending = requestFrame(() => { this.pending = 0; this.flush(); });
  }

  private flush(): void {
    const box = this.box;
    if (!box) return;
    const atBottom = box.scrollTop + box.clientHeight >= box.scrollHeight - 4;
    for (let i = this.drawn; i < this.segs.length; i++) {
      const g = this.segs[i];
      if (!g.node) {
        g.node = document.createTextNode('');
        box.append(h('span', {
          class: g.kind === 'reasoning' ? 'ai-thinking' : g.kind === 'content' ? 'ai-answer' : 'ai-sep',
          style: `color:${g.kind === 'reasoning' ? THINKING_COLOR : '#000'}`,
        }, g.node));
      }
      if (g.shown < g.text.length) {
        const view = g.kind === 'content' ? readableAnswer(g.text) : g.text;
        const was = g.view ?? '';
        if (view.startsWith(was)) g.node.appendData(view.slice(was.length)); else g.node.data = view;
        g.view = view; g.shown = g.text.length;
      }
      if (i < this.segs.length - 1) this.drawn = i + 1;
    }
    if (atBottom) box.scrollTop = box.scrollHeight;
  }
}
