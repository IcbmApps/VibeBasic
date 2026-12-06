import { describe, expect, it, vi } from 'vitest';
import { formatEntry, SESSION_LOGS, SessionLog, sessionStamp } from '../../src/ide/sessionLog';
import { DEFAULT_OPTIONS } from '../../src/ide/ideState';

function fakeBackend() {
  const files: { stamp: string; keep: number; text: string }[] = [];
  let cur: (typeof files)[number] | null = null;
  return {
    files,
    sessionLogStart: vi.fn(async (stamp: string, keep: number) => { cur = { stamp, keep, text: '' }; files.push(cur); return `C:\\logs\\session-${stamp}.log`; }),
    sessionLogAppend: vi.fn(async (text: string) => { if (cur) cur.text += text; }),
    sessionLogStop: vi.fn(async () => { cur = null; }),
  };
}

describe('session log', () => {
  it('is on by default and keeps four sessions', () => {
    expect(DEFAULT_OPTIONS.sessionLog).toBe(true);
    expect(SESSION_LOGS).toBe(4);
  });

  it('names the file by the local time and indents the lines of an entry', () => {
    const d = new Date(2026, 11, 6, 9, 5, 7, 42);
    expect(sessionStamp(d)).toBe('20261206-090507');
    expect(formatEntry(d, 'Debug', 'The request\nclick Add\n')).toBe('09:05:07.042 [Debug] The request\n    click Add\n');
  });

  it('writes what came before the option was known, then new entries in batches', async () => {
    vi.useFakeTimers();
    try {
      const log = new SessionLog();
      const b = fakeBackend();
      log.write('Run', 'Start: Project1');
      await log.enable(b, true, new Date(2026, 11, 6, 12, 0, 0));
      expect(b.sessionLogStart).toHaveBeenCalledWith('20261206-120000', 4);
      expect(log.path).toBe('C:\\logs\\session-20261206-120000.log');
      log.write('Run', 'Ended');
      expect(b.sessionLogAppend).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(600);
      expect(b.sessionLogAppend).toHaveBeenCalledTimes(1);
      const text = b.files[0].text;
      expect(text).toMatch(/\[Session\] VibeBasic .* log started/);
      expect(text.indexOf('Start: Project1')).toBeGreaterThan(text.indexOf('[Session]'));
      expect(text.indexOf('Ended')).toBeGreaterThan(text.indexOf('Start: Project1'));
    } finally { vi.useRealTimers(); }
  });

  it('writes nothing when it is off, and a second enable does not start a second file', async () => {
    const off = new SessionLog();
    const b = fakeBackend();
    off.write('Run', 'early');
    await off.enable(b, false);
    off.write('Run', 'later');
    await off.flush();
    expect(b.sessionLogStart).not.toHaveBeenCalled();
    expect(b.sessionLogAppend).not.toHaveBeenCalled();

    const on = new SessionLog();
    await Promise.all([on.enable(b, true), on.enable(b, true)]);
    expect(b.sessionLogStart).toHaveBeenCalledTimes(1);
    await on.enable(b, false);
    expect(b.sessionLogStop).toHaveBeenCalled();
    expect(on.on).toBe(false);
  });

  it('stays quiet when the backend cannot write logs (the browser)', async () => {
    const log = new SessionLog();
    await log.enable({}, true);
    log.write('Run', 'x');
    await log.flush();
    expect(log.on).toBe(false);
  });
});
