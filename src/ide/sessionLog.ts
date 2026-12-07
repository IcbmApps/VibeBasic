// The session log: what the IDE did in this session (runs, breaks, run-time errors, Ask AI requests and their Debug logs,
// script errors), written to a text file a session in the app's log folder, for troubleshooting. Tools > Options > General,
// "Keep a log of each session" (on by default); the newest SESSION_LOGS files are kept. Not the AI's prompts or answers.
import type { Backend } from '../backend/backend';

/** How many session files are kept (this one included); starting a session deletes the oldest. */
export const SESSION_LOGS = 4;
/** Lines written before the log starts (the saved option is not known yet) are kept, up to this many. */
const EARLY_MAX = 500;
/** Lines are sent to the file in batches, at most this often. */
const FLUSH_MS = 500;

type LogBackend = Pick<Backend, 'sessionLogStart' | 'sessionLogAppend' | 'sessionLogStop'>;

const pad = (n: number, w = 2) => String(n).padStart(w, '0');
/** 20261206-114800, the file's name (local time). */
export const sessionStamp = (d: Date): string =>
  `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
const clock = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}.${pad(d.getMilliseconds(), 3)}`;

/** One entry: `11:48:00.123 [Run] text`, a text of several lines indented under it. */
export function formatEntry(d: Date, topic: string, text: string): string {
  const lines = text.replace(/\r\n?/g, '\n').trimEnd().split('\n');
  return `${clock(d)} [${topic}] ${lines[0]}\n${lines.slice(1).map(l => `    ${l}\n`).join('')}`;
}

export class SessionLog {
  private backend: LogBackend | null = null;
  /** 'early' until the saved option is known; then on or off. */
  private state: 'early' | 'on' | 'off' = 'early';
  private queue: string[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;
  private sending: Promise<void> = Promise.resolve();
  /** enable() calls run one after another (the saved options and a change in Options can both ask at start). */
  private enabling: Promise<void> = Promise.resolve();
  /** The file of this session, when it is written. */
  path: string | null = null;

  /** Turns the log on (a new file, the lines so far first) or off. */
  enable(backend: LogBackend, on: boolean, now = new Date()): Promise<void> {
    this.enabling = this.enabling.then(() => this.enableNow(backend, on, now));
    return this.enabling;
  }

  private async enableNow(backend: LogBackend, on: boolean, now: Date): Promise<void> {
    this.backend = backend;
    if (!on || !backend.sessionLogStart) {
      if (this.state === 'on') await backend.sessionLogStop?.().catch(() => {});
      this.state = 'off'; this.queue = []; this.path = null;
      return;
    }
    if (this.state === 'on') return;
    try { this.path = await backend.sessionLogStart(sessionStamp(now), SESSION_LOGS); }
    catch { this.state = 'off'; this.queue = []; return; }
    this.state = 'on';
    this.queue.unshift(formatEntry(now, 'Session', `VibeBasic ${__APP_VERSION__} log started ${now.toString()}`
      + (typeof navigator !== 'undefined' ? `\n${navigator.userAgent}` : '')));
    this.schedule();
  }

  get on(): boolean { return this.state === 'on'; }

  /** Adds an entry. Free when the log is off. */
  write(topic: string, text: string, now = new Date()): void {
    // development only (npm run dev, where there is no log file): the entries for checks in the browser's console
    if (import.meta.env?.DEV) ((globalThis as Record<string, unknown>).__vbLog as string[] | undefined ?? ((globalThis as Record<string, unknown>).__vbLog = [] as string[]) as string[]).push(formatEntry(now, topic, text));
    if (this.state === 'off') return;
    if (this.state === 'early' && this.queue.length >= EARLY_MAX) return;
    this.queue.push(formatEntry(now, topic, text));
    if (this.state === 'on') this.schedule();
  }

  private schedule(): void {
    if (this.timer) return;
    this.timer = setTimeout(() => { this.timer = null; void this.flush(); }, FLUSH_MS);
  }

  /** Sends what is queued now (in order: one send at a time). */
  flush(): Promise<void> {
    if (this.state !== 'on' || !this.queue.length) return this.sending;
    const text = this.queue.join('');
    this.queue = [];
    const b = this.backend;
    this.sending = this.sending.then(() => b?.sessionLogAppend?.(text)).catch(() => {});
    return this.sending;
  }
}

/** The IDE's one session log. */
export const sessionLog = new SessionLog();
