import { expect, test, vi } from 'vitest';
import { askSmall, smallLevel, THOUGHT_TOO_LONG } from '../../src/ai/smallRequest';
import { AI_CUT_OFF, AI_EMPTY_ANSWER } from '../../src/ai/sse';
import type { AiSettings } from '../../src/ai/settings';

const settings = (thinking: string) => ({ baseUrl: 'http://x/v1', apiKey: '', model: 'qwen', thinking, maxTokens: 65536 }) as unknown as AiSettings;
const msgs = [{ role: 'user' as const, content: 'a bat' }];

test('a small request thinks low (or as the server likes) with a small budget', async () => {
  const aiChat = vi.fn(async (..._a: unknown[]) => "[]");
  expect(await askSmall({ aiChat } as never, settings('high'), msgs, new AbortController().signal)).toBe('[]');
  expect(aiChat.mock.calls[0].slice(4)).toEqual(['low', { maxTokens: 16384, signal: expect.any(AbortSignal), sampling: expect.objectContaining({ temperature: expect.any(Number) }) }]);
  expect([smallLevel(settings('server')), smallLevel(settings('xhigh'))]).toEqual([undefined, 'low']);
});

test('thinking that uses up the budget is asked again at the server default (live qwen at low), once', async () => {
  const replies: (string | Error)[] = [new Error(AI_CUT_OFF), '[{"look":"sprite:bat"}]'];
  const aiChat = vi.fn(async (..._a: unknown[]) => { const r = replies.shift()!; if (r instanceof Error) throw r; return r; });
  const onRetry = vi.fn();
  expect(await askSmall({ aiChat } as never, settings('high'), msgs, new AbortController().signal, onRetry)).toBe('[{"look":"sprite:bat"}]');
  expect(aiChat.mock.calls.map(c => c[4])).toEqual(['low', undefined]);
  expect(onRetry).toHaveBeenCalledOnce();
  // cut off again, or already at the server default: a message that says what to do
  const cut = vi.fn(async () => { throw new Error(AI_EMPTY_ANSWER); });
  await expect(askSmall({ aiChat: cut } as never, settings('high'), msgs, new AbortController().signal)).rejects.toThrow(THOUGHT_TOO_LONG);
  expect(cut).toHaveBeenCalledTimes(2);
  const cut2 = vi.fn(async () => { throw new Error(AI_CUT_OFF); });
  await expect(askSmall({ aiChat: cut2 } as never, settings('server'), msgs, new AbortController().signal)).rejects.toThrow(THOUGHT_TOO_LONG);
  expect(cut2).toHaveBeenCalledOnce();
});

test('other errors and Stop are not retried', async () => {
  const down = vi.fn(async () => { throw new Error('connection refused'); });
  await expect(askSmall({ aiChat: down } as never, settings('high'), msgs, new AbortController().signal)).rejects.toThrow('connection refused');
  expect(down).toHaveBeenCalledOnce();
  const ctrl = new AbortController(); ctrl.abort();
  const cut = vi.fn(async () => { throw new Error(AI_CUT_OFF); });
  await expect(askSmall({ aiChat: cut } as never, settings('high'), msgs, ctrl.signal)).rejects.toThrow(AI_CUT_OFF);
  expect(cut).toHaveBeenCalledOnce();
});

test('a tune sets the thinking level and budget (never above Options) and streams', async () => {
  const aiChat = vi.fn(async (..._a: unknown[]) => '[]');
  const onDelta = () => {};
  await askSmall({ aiChat } as never, settings('high'), msgs, new AbortController().signal, undefined, { thinking: 'medium', maxTokens: 32768, onDelta });
  expect(aiChat.mock.calls[0][4]).toBe('medium');
  expect((aiChat.mock.calls[0][5] as unknown as { maxTokens: number; onDelta: unknown })).toMatchObject({ maxTokens: 32768, onDelta });
  await askSmall({ aiChat } as never, { ...settings('high'), maxTokens: 8192 }, msgs, new AbortController().signal, undefined, { thinking: 'server', maxTokens: 65536 });
  expect(aiChat.mock.calls[1][4]).toBeUndefined();
  expect((aiChat.mock.calls[1][5] as unknown as { maxTokens: number }).maxTokens).toBe(8192);
});
