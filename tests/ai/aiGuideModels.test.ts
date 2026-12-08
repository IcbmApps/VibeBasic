// @vitest-environment jsdom
// The model table of Get Started with AI, and the model it preselects; and opening its links.
import { expect, test, vi } from 'vitest';
import { GUIDE_MODELS, recommendedModel } from '../../src/ai/aiGuideModels';
import { BrowserBackend } from '../../src/backend/browserBackend';

test('recommendedModel prefers a Qwen 4 id', () => {
  expect(recommendedModel(['llama3', 'Qwen/Qwen4-35B-A3B'])).toBe('Qwen/Qwen4-35B-A3B');
  expect(recommendedModel(['qwen4:35b-a3b', 'qwen4:latest'])).toBe('qwen4:35b-a3b');
});

test('recommendedModel matches qwen-4 too', () => {
  expect(recommendedModel(['x', 'qwen-4-35b'])).toBe('qwen-4-35b');
});

test('recommendedModel is undefined without Qwen 4', () => {
  expect(recommendedModel(['qwen3:8b', 'qwen2.5-coder:14b'])).toBeUndefined();
});

test('GUIDE_MODELS has three rows, largest first, Qwen 4 on top', () => {
  expect(GUIDE_MODELS).toHaveLength(3);
  expect(GUIDE_MODELS.map(r => parseInt(r.memory))).toEqual([32, 16, 8]);
  expect(GUIDE_MODELS[0].model).toMatch(/Qwen 4/);
});

test('the browser opens https links in a new tab and refuses others', async () => {
  const open = vi.spyOn(window, 'open').mockReturnValue(null);
  const b = new BrowserBackend();
  await b.openUrl('https://ollama.com');
  expect(open).toHaveBeenCalledWith('https://ollama.com', '_blank', 'noopener');
  await expect(b.openUrl('javascript:alert(1)')).rejects.toThrow();
  open.mockRestore();
});
