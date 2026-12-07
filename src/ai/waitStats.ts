// The live numbers beside the animation in the AI waiting dialog: what the AI is doing, how long it took to start, how fast it
// writes, how much of the output budget it used, and where the server is (this PC, the LAN or the internet) with its HTTP
// ping. Token counts while the reply streams are counted from the streamed pieces (about one token each on vLLM, Ollama and
// llama.cpp), shown with "≈"; the server's exact counts replace them when it sends them at the end.
import { h } from '../ui98/dom';
import type { AnswerProgress } from './progress';
import type { AiUsage } from './sse';

/** What the dialog knows about the server and the request (the same for every round of one conversation). */
export interface WaitInfo {
  baseUrl: string;
  /** The output budget (max_tokens) of the request, when known. */
  maxTokens?: number;
  /** The HTTP round trip to the server in ms (null when it could not be measured); asked once per conversation. */
  ping?: () => Promise<number | null>;
  /** The server's queue and memory now (vLLM's or llama.cpp's /metrics); null when it does not say. */
  load?: () => Promise<ServerLoad | null>;
}

/** What a server's /metrics says about its work now. */
export interface ServerLoad {
  running: number;
  waiting: number;
  /** How full its KV cache is, 0 to 1, when it says. */
  kvCache?: number;
}

/** What the request in flight is: set by the request itself, so a retry shows as one. */
export interface RequestInfo {
  model: string;
  /** The Effort's name (Quick, Normal, Thorough, Maximum). */
  effort?: string;
  /** The thinking level sent (reasoning_effort), when one is. */
  level?: string;
  /** Which try this is (1 for the first), and why it is tried again. */
  attempt: number;
  why?: string;
  /** Best of N: which of the answers streams here. */
  answerOf?: [number, number];
  /** The request's size in characters (its prompt, estimated in tokens until the server counts it). */
  promptChars: number;
  /** The model's context in tokens, when known. */
  contextTokens?: number;
  /** The thinking budget: past it, with no answer yet, the request is stopped and goes on from its thinking. */
  thinkingBudget?: number;
}

/** Characters per token of streamed text, for the counts before the server sends its own. */
export const STREAM_CHARS_PER_TOKEN = 4;

export type HostKind = 'this PC' | 'LAN' | 'internet';

/** Where the server at `baseUrl` is: this PC (localhost), the LAN (a private address or a .local/.lan name), else the internet. */
export function hostKind(baseUrl: string): HostKind {
  let host: string;
  try { host = new URL(baseUrl).hostname.toLowerCase().replace(/^\[|\]$/g, ''); } catch { return 'internet'; }
  if (host === 'localhost' || host === '::1' || /^127\./.test(host) || host.endsWith('.localhost')) return 'this PC';
  if (/^10\./.test(host) || /^192\.168\./.test(host) || /^172\.(1[6-9]|2\d|3[01])\./.test(host) || /^169\.254\./.test(host)
    || /^f[cd][0-9a-f]{2}:/.test(host) || /^fe80:/.test(host) || /\.(local|lan|home|internal)$/.test(host) || !host.includes('.')) return 'LAN';
  return 'internet';
}

/** The host part of a base URL ("192.168.1.50:8000"), for the dialog. */
export function hostLabel(baseUrl: string): string {
  try { return new URL(baseUrl).host; } catch { return baseUrl; }
}

const n = (v: number) => Math.round(v).toLocaleString('en-US');
const secs = (ms: number) => (ms < 10_000 ? `${(ms / 1000).toFixed(1)} s`
  : ms < 120_000 ? `${Math.round(ms / 1000)} s` : `${Math.floor(ms / 60_000)} min ${String(Math.round((ms % 60_000) / 1000)).padStart(2, '0')} s`);
const k = (v: number) => (v >= 10_000 ? `${Math.round(v / 1000)}k` : n(v));
const pct = (part: number, whole: number) => { const p = (part / whole) * 100; return `${Math.min(100, p).toFixed(p < 10 ? 1 : 0)} %`; };

/** Speed while streaming: the tokens of the last this many ms, so a pause shows at once instead of slowly sinking the average. */
export const SPEED_WINDOW_MS = 5000;
/** No token for this long: the request is waiting (a queue at the server, a retry), and no speed is shown. */
export const STALL_MS = 3000;

/** The counts the dialog keeps while a reply streams in. */
export class StreamStats {
  /** Estimated tokens so far: the streamed pieces, or their characters / STREAM_CHARS_PER_TOKEN when that is more (a server
   * such as radiance sends about three tokens a piece: counting pieces showed a third of its speed). */
  get thinking(): number { return Math.round(Math.max(this.pieces.reasoning, this.chars.reasoning / STREAM_CHARS_PER_TOKEN)); }
  get answer(): number { return Math.round(Math.max(this.pieces.content, this.chars.content / STREAM_CHARS_PER_TOKEN)); }
  private pieces = { content: 0, reasoning: 0 };
  private chars = { content: 0, reasoning: 0 };
  request: RequestInfo | null = null;
  firstAt: number | null = null;
  lastAt: number | null = null;
  usage: AiUsage | undefined;
  /** The recent pieces: when each came and its estimated tokens (the last SPEED_WINDOW_MS of them, oldest first). */
  private recent: { at: number; tokens: number }[] = [];
  constructor(readonly t0: number) {}
  /** A streamed piece; without its `text` it counts as one token. */
  add(kind: 'content' | 'reasoning', now: number, text?: string): void {
    if (this.firstAt === null) this.firstAt = now;
    this.lastAt = now;
    const before = this.thinking + this.answer;
    this.pieces[kind]++;
    this.chars[kind] += text?.length ?? 0;
    this.recent.push({ at: now, tokens: this.thinking + this.answer - before });
    while (this.recent.length && this.recent[0].at < now - SPEED_WINDOW_MS) this.recent.shift();
  }
  /** Whether tokens came and then stopped coming for STALL_MS (and the reply is not done). */
  stalled(now: number): boolean {
    return !this.usage && this.lastAt !== null && now - this.lastAt >= STALL_MS;
  }
  /**
   * Tokens per second: over the last SPEED_WINDOW_MS while it streams (null in a pause), and from the first token to the last
   * once the server sent its exact counts (null before half a second of output).
   */
  rate(now: number): number | null {
    if (this.firstAt === null || this.lastAt === null) return null;
    if (this.usage) {
      const ms = this.lastAt - this.firstAt;
      return ms >= 500 && this.usage.completionTokens > 0 ? (this.usage.completionTokens * 1000) / ms : null;
    }
    if (this.stalled(now)) return null;
    // the gaps between the tokens of the window: a pause before it (a queue, a retry) does not count
    const recent = this.recent.filter(t => t.at > now - SPEED_WINDOW_MS);
    const ms = recent.length ? now - recent[0].at : 0;
    // the tokens after the first piece of the window, over the time from it
    return ms >= 500 ? (recent.slice(1).reduce((sum, t) => sum + t.tokens, 0) * 1000) / ms : null;
  }
  /**
   * The lines of the panel at `now`. `more`: the whole conversation's time (from the first request) and the server's load.
   */
  lines(now: number, info?: WaitInfo, ping?: number | null, progress?: AnswerProgress | null, more: { totalMs?: number; load?: ServerLoad | null } = {}): [string, string][] {
    const phase = this.firstAt === null ? 'Waiting for the first token'
      : this.stalled(now) ? `Waiting for the server (no tokens for ${secs(now - this.lastAt!)})`
      : this.answer ? 'Writing the answer' : 'Thinking';
    const elapsed = now - this.t0;
    const first = this.firstAt === null ? '' : ` (first token after ${secs(this.firstAt - this.t0)})`;
    const rate = this.rate(now);
    const exact = !!this.usage;
    const out = this.usage?.completionTokens ?? this.thinking + this.answer;
    const thought = this.usage?.reasoningTokens ?? this.thinking;
    const split = exact
      ? `${n(out)}${this.usage?.reasoningTokens !== undefined ? ` (${n(this.usage.reasoningTokens)} thinking)` : ''}`
      : `≈ ${n(this.thinking)} thinking, ${n(this.answer)} answer`;
    const r = this.request;
    const rows: [string, string][] = [
      ['Now:', phase],
      ['Time:', `${secs(elapsed)}${first}`],
    ];
    if (more.totalMs !== undefined && more.totalMs - elapsed >= 1000) rows.push(['Total:', `${secs(more.totalMs)} since the first request`]);
    rows.push(['Speed:', rate === null ? '-' : `${exact ? '' : '≈ '}${rate.toFixed(1)} tokens/s`], ['Tokens:', split]);
    if (r?.thinkingBudget && !this.answer && !exact) rows.push(['Thinking:', `${pct(thought, r.thinkingBudget)} of the ${k(r.thinkingBudget)} budget`]);
    // what the answer holds so far and where it is (progress.ts), once it has started
    if (progress) rows.push(['Answer:', progress.shown?.sofar ?? progress.sofar], ['At:', progress.shown?.at ?? progress.at]);
    if (info?.maxTokens) rows.push(['Budget:', `${pct(out, info.maxTokens)} of ${n(info.maxTokens)} used`]);
    const prompt = this.usage?.promptTokens ?? (r ? r.promptChars / STREAM_CHARS_PER_TOKEN : undefined);
    if (prompt !== undefined) rows.push(['Prompt:', `${exact ? '' : '≈ '}${n(prompt)} tokens${this.usage?.cachedTokens !== undefined ? ` (${n(this.usage.cachedTokens)} cached)` : ''}`]);
    if (prompt !== undefined && r?.contextTokens) rows.push(['Context:', `${exact ? '' : '≈ '}${k(prompt + out)} of ${k(r.contextTokens)} (${pct(prompt + out, r.contextTokens)})`]);
    if (r) rows.push(['Model:', [r.model, r.effort, r.level ? `thinking ${r.level}` : ''].filter(Boolean).join(' · ')]);
    if (r && (r.attempt > 1 || r.why || r.answerOf)) {
      rows.push(['Request:', [r.answerOf ? `answer ${r.answerOf[0]} of ${r.answerOf[1]}` : '', r.attempt > 1 ? `attempt ${r.attempt}` : '', r.why ?? ''].filter(Boolean).join(' · ')]);
    }
    if (more.load) rows.push(['Load:', `${more.load.running} running, ${more.load.waiting} waiting${more.load.kvCache !== undefined ? ` · cache ${Math.round(more.load.kvCache * 100)} %` : ''}`]);
    if (info) rows.push(['Server:', `${hostLabel(info.baseUrl)} (${hostKind(info.baseUrl)})${ping === undefined || ping === null ? '' : ` · ping ${ping < 1 ? '<1' : n(ping)} ms`}`]);
    return rows;
  }
}

/** The most rows StreamStats.lines gives at once: Now, Time, Total, Speed, Tokens, Answer, At, Budget, Prompt, Context, Model,
 * Request, Load and Server (Thinking shows only before the answer, Answer and At only after it starts). */
export const STATS_ROWS = 14;
const ROW_PX = 13, PAD_PX = 3;

/**
 * The panel: a sunken grey box of label and value rows, refreshed by `update`. It is as tall as all STATS_ROWS from the
 * start, so the rows that come later (the answer's progress, the prompt size) do not make it grow: it did, and with it the
 * animation stretched beside it (which then drew its scene again) and the whole waiting dialog.
 */
export function statsPanel(): { el: HTMLElement; update(rows: [string, string][]): void } {
  const el = h('div', {
    class: 'ai-wait-stats', 'aria-live': 'off',
    style: `flex:1 1 auto;min-width:240px;height:${STATS_ROWS * ROW_PX + 2 * PAD_PX}px;box-sizing:border-box;padding:${PAD_PX}px 6px;overflow:hidden;align-self:flex-start;`
      + `display:grid;grid-template-columns:auto 1fr;column-gap:6px;align-content:start;font-size:11px;line-height:${ROW_PX}px;`
      + 'box-shadow:inset -1px -1px #fff,inset 1px 1px #808080',
  });
  let shown = '';
  return {
    el,
    update(rows) {
      const key = rows.map(r => r.join('\t')).join('\n');
      if (key === shown) return;
      shown = key;
      el.replaceChildren(...rows.flatMap(([k, v]) => [h('span', { style: 'color:#404040;white-space:nowrap' }, k), h('span', { style: 'white-space:nowrap;overflow:hidden;text-overflow:ellipsis' }, v)]));
    },
  };
}

/** One HTTP round trip to the server (GET /models), at most once per `key` for a minute. */
const pings = new Map<string, { at: number; ms: Promise<number | null> }>();
export function pingOnce(key: string, probe: () => Promise<unknown>): Promise<number | null> {
  const hit = pings.get(key);
  if (hit && Date.now() - hit.at < 60_000) return hit.ms;
  const t0 = performance.now();
  const ms = Promise.resolve().then(probe).then(() => performance.now() - t0, () => null);
  pings.set(key, { at: Date.now(), ms });
  return ms;
}
