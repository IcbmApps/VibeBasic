import { afterEach, expect, test, vi } from 'vitest';
import { BrowserBackend } from '../../src/backend/browserBackend';
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

/** A fetch that waits until its signal aborts. */
const hangingFetch = () => vi.fn((_url: string, init: RequestInit) => new Promise((_res, rej) => init.signal!.addEventListener('abort', () => rej(new Error('aborted')))));
const req = (id: string, timeoutSecs = 0) => ({ id, url: 'http://h/', method: 'GET', headers: '', body: new Uint8Array(), timeoutSecs, userName: '', password: '' });

// as inet.rs: Cancel is 35764, only the timer is 35761
test('Inet Cancel reports cancelled, the timeout reports timed out', async () => {
  vi.stubGlobal('fetch', hangingFetch());
  const b = new BrowserBackend();
  const p = b.inetRequest(req('a'));
  await b.inetCancel('a');
  await expect(p).rejects.toThrow('35764|Operation cancelled');
  vi.useFakeTimers();
  const t = b.inetRequest(req('b', 1));
  const done = expect(t).rejects.toThrow('35761|Request timed out');
  await vi.advanceTimersByTimeAsync(1000);
  await done;
});
