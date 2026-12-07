// @vitest-environment jsdom
// Sampling: Auto per model and thinking level, the settings' own values in its place, kept per preset and in AI Settings.
import { expect, test, vi } from 'vitest';
import { buildAiTab } from '../../src/ai/optionsTab';
import { samplingOf } from '../../src/ai/sampling';
import { applyPreset, loadAiSettings, presetFrom, saveAiSettings } from '../../src/ai/settings';
import type { AiSettings } from '../../src/ai/types';

const base: AiSettings = { baseUrl: 'http://x/v1', model: 'Qwen/Qwen3.6-27B', apiKey: '', thinking: 'medium' };
const store = () => {
  const m = new Map<string, unknown>();
  return { m, loadSettings: async <T>(k: string) => (structuredClone(m.get(k)) as T) ?? null, saveSettings: async (k: string, v: unknown) => { m.set(k, structuredClone(v)); }, aiListModels: vi.fn(async () => []) };
};

test('Auto: Qwen gets its recommended values (thinking or not), other models temperature 0.2; set values replace them', () => {
  expect(samplingOf(base)).toEqual({ temperature: 0.6, top_p: 0.95, top_k: 20, min_p: 0 });
  expect(samplingOf(base, 'none')).toEqual({ temperature: 0.7, top_p: 0.8, top_k: 20, min_p: 0 });
  expect(samplingOf({ ...base, model: 'gpt-4o' })).toEqual({ temperature: 0.2 });
  expect(samplingOf({ ...base, model: 'llama', temperature: 1, topK: 40 })).toEqual({ temperature: 1, top_k: 40 });
  expect(samplingOf({ ...base, temperature: 9, topK: 2.5 })).toMatchObject({ temperature: 0.6, top_k: 20 });   // invalid: Auto
});

test('stored with the settings and in presets; invalid values dropped; the AI tab shows, checks and saves them', async () => {
  const b = store();
  await saveAiSettings(b, { ...base, temperature: 0.8, minP: 0.05 });
  expect(await loadAiSettings(b)).toMatchObject({ temperature: 0.8, minP: 0.05 });
  b.m.set('ai', { ...(b.m.get('ai') as object), topP: 3 });
  expect((await loadAiSettings(b)).topP).toBeUndefined();
  const p = presetFrom('Hot', { ...base, temperature: 1.1 });
  expect(applyPreset({ ...base, temperature: 0.3, presets: [p] }, p).temperature).toBe(1.1);
  expect(applyPreset({ ...base, temperature: 0.3 }, presetFrom('Auto', base)).temperature).toBeUndefined();

  const tab = buildAiTab(b as any, document);
  await new Promise(r => setTimeout(r, 0));
  const c = tab.controls.sampling;
  expect(c.temperature.value).toBe('0.8');
  expect(c.topK.value).toBe('');
  c.topK.value = '0.5';
  expect(tab.validate()).toMatch(/Top K must be a whole number from 1 to 1000/);
  c.topK.value = '40'; c.temperature.value = ''; c.temperature.dispatchEvent(new Event('input'));
  expect(tab.validate()).toBeNull();
  await tab.apply();
  const saved = await loadAiSettings(b);
  expect(saved.topK).toBe(40);
  expect(saved.temperature).toBeUndefined();
});
