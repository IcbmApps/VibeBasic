// @vitest-environment jsdom
// A run's time limit in a borrowed window (stopOn) ends the request in flight, aborts it, and leaves the window up.
import { afterEach, expect, test } from 'vitest';
import { WaitWindow } from '../../src/ai/askDialog';
import { StreamLog } from '../../src/ai/streamLog';

afterEach(() => { document.body.innerHTML = ''; });

test('stopOn ends a request in flight without closing a kept window', async () => {
  const win = new WaitWindow(document);
  win.keep();
  const limit = new AbortController();
  const unstop = win.stopOn(limit.signal);
  let requestSignal: AbortSignal | undefined;
  const waited = win.wait('m', o => { requestSignal = o.signal; return new Promise<string>(() => {}); }, new StreamLog());
  limit.abort();
  expect(await waited).toEqual({ kind: 'cancel' });
  expect(requestSignal?.aborted).toBe(true);
  expect(win.isOpen).toBe(true);
  // after unstop, the window takes requests again
  unstop();
  expect(await win.wait('m', async () => 'ok', new StreamLog())).toMatchObject({ kind: 'reply', text: 'ok' });
  win.release();
});
