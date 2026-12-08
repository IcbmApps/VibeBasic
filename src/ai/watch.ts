// Ask AI's Debug mode: values watched over time. A snapshot after an action misses a value that goes wrong slowly (a speed that
// grows every Tick, a counter that never resets), so while the input plays, each watched expression is read every 100 ms on the
// running copy (through the read functions debugProbe.ts adds, so private variables are in reach) and the samples are kept
// compactly: a value that stays the same is one entry with its time span, and the input played is marked between them.
//   gSpeed: 0 (0.0-0.6 s) | click Add | 1, 2, 4, 8, 16 (0.7-1.1 s)
import type { TryRun } from './tryRun';

/** The most expressions watched, the time between samples, and the entries kept for an expression. */
export const MAX_WATCH = 8;
export const WATCH_MS = 100;
export const MAX_ENTRIES = 30;

/** The expressions of a Watch box or of watch lines (one a line, or split by commas outside brackets), and what was left out. */
export function parseWatch(exprs: string[]): { exprs: string[]; bad: string[] } {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const e of exprs.map(x => x.trim()).filter(Boolean)) {
    const key = e.replace(/\s+/g, '').toLowerCase();
    if (!seen.has(key)) { seen.add(key); out.push(e); }
  }
  const bad = out.length > MAX_WATCH ? [`only ${MAX_WATCH} expressions are watched; left out: ${out.slice(MAX_WATCH).join(', ')}`] : [];
  return { exprs: out.slice(0, MAX_WATCH), bad };
}

/** The module-level variables of `code` (its declarations section) whose names the request uses (`gSpeed` for "speed" too). */
export function namedVariables(code: string, request: string): string[] {
  const words = new Set((request.toLowerCase().match(/[\p{L}\p{N}_]+/gu) ?? []).filter(w => w.length >= 3));
  const out: string[] = [];
  for (const line of code.split(/\r\n|\n|\r/)) {
    if (/^\s*(?:Public|Private|Friend|Static)?\s*(?:Sub|Function|Property)\b/i.test(line)) break;
    const m = /^\s*(?:Dim|Private|Public|Global|Static)\s+(?!Const\b|Declare\b|Type\b|Enum\b|Sub\b|Function\b|WithEvents\b)(.+)$/i.exec(line);
    if (!m) continue;
    for (const part of m[1].split(',')) {
      const name = /^\s*(\w+)/.exec(part)?.[1];
      if (!name) continue;
      const bare = name.replace(/^(?:g_?|m_?|s_?)(?=[A-Z_])/, '').replace(/^_/, '').toLowerCase();
      if (words.has(name.toLowerCase()) || (bare.length >= 3 && words.has(bare))) out.push(name);
    }
  }
  return out.slice(0, MAX_WATCH);
}

interface Sample { ms: number; value: string }
interface Mark { ms: number; label: string }

/** Reads `reads` (an expression and the Immediate command that gives its value) every `everyMs` while the copy runs. */
export class Watcher {
  private readonly samples = new Map<string, Sample[]>();
  private readonly failed = new Map<string, string>();
  private readonly marks: Mark[] = [];
  private timer: ReturnType<typeof setInterval> | null = null;
  private busy = false;
  private t0 = 0;
  constructor(private readonly t: TryRun, private readonly reads: { expr: string; command: string }[], private readonly everyMs = WATCH_MS) {
    for (const r of reads) this.samples.set(r.expr, []);
  }
  /** Starts sampling (the first sample now). */
  start(): void {
    this.t0 = Date.now();
    void this.sample();
    this.timer = setInterval(() => { void this.sample(); }, this.everyMs);
  }
  /** Notes that `label` (an input) was played now. */
  mark(label: string): void { this.marks.push({ ms: Date.now() - this.t0, label }); }
  /** Stops sampling at once, without a last sample (for cleanup when the run throws). */
  halt(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
  /** Stops sampling, after one last sample. */
  async stop(): Promise<void> {
    this.halt();
    while (this.busy) await new Promise(r => setTimeout(r, 5));
    await this.sample();
  }
  private async sample(): Promise<void> {
    if (this.busy || this.t.ended() || this.t.found()) return;
    this.busy = true;
    try {
      const ms = Date.now() - this.t0;
      for (const r of this.reads) {
        if (this.failed.has(r.expr)) continue;
        const v = (await this.t.session.immediate(r.command).catch(e => `(error: ${e instanceof Error ? e.message : String(e)})`)).replace(/\r?\n$/, '').trim();
        // an expression that cannot be read is said once, and not read again
        if (/^\(error\b/.test(v)) { this.failed.set(r.expr, v); continue; }
        this.samples.get(r.expr)!.push({ ms, value: v });
      }
    } finally { this.busy = false; }
  }
  /** Each expression's values in order, equal neighbours merged, without times (to compare two runs: timing varies). */
  values(): string[] {
    // the values in between depend on when the samples fell; the end does not: its value once it holds still, else that it changes
    const from = this.tailFrom ?? Date.now() - this.t0 - 3 * this.everyMs;
    return this.reads.map(({ expr }) => {
      if (this.failed.has(expr)) return `${expr}: (error)`;
      const s = this.samples.get(expr) ?? [];
      const end = s.filter(x => x.ms >= from);
      return `${expr}: ${new Set(end.map(x => x.value)).size > 1 ? 'still changing at the end' : (s.at(-1)?.value ?? '?')}`;
    });
  }
  /** Whether any expression had more than one value. */
  changed(): boolean { return [...this.samples.values()].some(s => s.some(x => x.value !== s[0].value)); }
  private tailFrom: number | undefined;
  /** Notes that the input is over and the copy runs on, so `values` can tell a value that holds still from one that changes. */
  tail(): void { this.tailFrom = Date.now() - this.t0; }
  /** The report's lines: one an expression. */
  lines(): string[] {
    return this.reads.map(({ expr }) => {
      const failed = this.failed.get(expr);
      const s = this.samples.get(expr)!;
      if (failed && !s.length) return `${expr}: could not be read ${failed}`;
      return `${expr}: ${watchLine(s, this.marks)}${failed ? `; then it could not be read ${failed}` : ''}`;
    });
  }
}

const secs = (ms: number) => (ms / 1000).toFixed(1);

/** Samples as one line: equal neighbours merged with their time span, the marks between them, at most MAX_ENTRIES entries. */
export function watchLine(samples: Sample[], marks: Mark[] = []): string {
  if (!samples.length) return '(no sample: the program stopped first)';
  const runs: { value: string; from: number; to: number; n: number }[] = [];
  for (const s of samples) {
    const last = runs[runs.length - 1];
    if (last && last.value === s.value) { last.to = s.ms; last.n++; } else runs.push({ value: s.value, from: s.ms, to: s.ms, n: 1 });
  }
  if (runs.length === 1) return `${runs[0].value} the whole time (${samples.length} sample${samples.length === 1 ? '' : 's'}, ${secs(runs[0].from)}-${secs(runs[0].to)} s)`;
  // the values in time order; the input played before a value was read goes in front of it, between bars
  const entries: { text: string; before: string[] }[] = [];
  let m = 0;
  for (const r of runs) {
    const before: string[] = [];
    while (m < marks.length && marks[m].ms <= r.from) before.push(marks[m++].label);
    entries.push({ text: r.to - r.from >= 50 ? `${r.value} (${secs(r.from)}-${secs(r.to)} s)` : r.value, before });
  }
  const kept = entries.length > MAX_ENTRIES
    ? [...entries.slice(0, MAX_ENTRIES / 2), { text: `... ${entries.length - MAX_ENTRIES + 1} more ...`, before: [] }, ...entries.slice(entries.length - MAX_ENTRIES / 2 + 1)]
    : entries;
  return kept.map((e, i) => (e.before.length ? `${i ? ' ' : ''}| ${e.before.join(' | ')} | ${e.text}` : `${i ? ', ' : ''}${e.text}`)).join('');
}
