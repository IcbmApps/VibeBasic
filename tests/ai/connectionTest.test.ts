// The steps of Test Connection that AI Settings and the Get Started with AI guide share.
import { expect, test, vi } from 'vitest';
import { settingsFromTest, testServer } from '../../src/ai/connectionTest';
import { defaultAiSettings } from '../../src/ai/settings';
import type { AiModel } from '../../src/ai/types';

const listing = (ids: string[] | AiModel[]) => ({
  aiListModels: vi.fn(async () => (ids as (string | AiModel)[]).map(m => (typeof m === 'string' ? { id: m } : m))),
});

test('testServer picks the listed id matching wanted case-insensitively', async () => {
  const t = await testServer(listing(['Qwen4-35B', 'x']), 'http://h:8000/v1', '', 'qwen4-35b');
  expect(t.model).toBe('Qwen4-35B');
  expect(t.models.map(m => m.id)).toEqual(['Qwen4-35B', 'x']);
});

test('testServer falls back to the first listed model', async () => {
  expect((await testServer(listing(['a', 'b']), 'u', '', '')).model).toBe('a');
});

test('testServer keeps a typed model when the server lists none', async () => {
  const aiChat = vi.fn();
  const t = await testServer({ ...listing([]), aiChat }, 'u', 'k', 'deepseek-chat');
  expect(t.model).toBe('deepseek-chat');
  expect(t.vision).toBeUndefined();
  expect(aiChat).not.toHaveBeenCalled();
});

test('testServer reports vision from one probe', async () => {
  const aiChat = vi.fn(async () => 'OK');
  const t = await testServer({ ...listing(['m']), aiChat }, 'u', '', 'm');
  expect(t.vision).toBe(true);
  expect(aiChat).toHaveBeenCalledTimes(1);
});

test('testServer logs and rethrows a failed listing', async () => {
  const backend = { aiListModels: vi.fn(async () => { throw new Error('HTTP 401'); }) };
  await expect(testServer(backend, 'u', '', 'm')).rejects.toThrow('HTTP 401');
});

test('settingsFromTest stores vllm as serverKind and the context size', () => {
  const s = settingsFromTest({ models: [{ id: 'm', ownedBy: 'vllm', contextTokens: 32768 }], model: 'm', vision: false },
    defaultAiSettings(), 'http://h:8000/v1', 'key');
  expect(s).toMatchObject({ baseUrl: 'http://h:8000/v1', apiKey: 'key', model: 'm', serverKind: 'vllm', contextTokens: 32768, vision: false });
  const other = settingsFromTest({ models: [{ id: 'm', ownedBy: 'library' }], model: 'm' }, defaultAiSettings(), 'u', '');
  expect(other.serverKind).toBe('openai');
  const typed = settingsFromTest({ models: [], model: 'x' }, { ...defaultAiSettings(), contextTokens: 9, serverKind: 'vllm' }, 'u', '');
  expect(typed.contextTokens).toBeUndefined();
  expect(typed.serverKind).toBeUndefined();
});
