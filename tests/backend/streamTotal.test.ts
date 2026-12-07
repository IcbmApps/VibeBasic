// The cap of one whole streamed answer grows with the output budget (the same rule as stream_total in src-tauri/src/ai.rs).
import { expect, test } from 'vitest';
import { streamTotalSecs } from '../../src/backend/browserBackend';

test('20 minutes for small budgets, budget at 15 tokens a second plus the first wait above it, at most 4 hours', () => {
  expect(streamTotalSecs(4096)).toBe(1200);
  expect(streamTotalSecs()).toBe(720 + Math.floor(65536 / 15));
  expect(streamTotalSecs(262144)).toBe(720 + Math.floor(262144 / 15));
  expect(streamTotalSecs(1048576)).toBe(4 * 3600);
});
