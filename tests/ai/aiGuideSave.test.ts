// What Get Started with AI saves: the new server and model, the old setup kept as a preset, and the Tailscale twins.
import { expect, test } from 'vitest';
import { keepPrevious, saveGuideSetup } from '../../src/ai/aiGuideSave';
import { defaultAiSettings, loadAiSettings, presetFrom } from '../../src/ai/settings';
import type { AiSettings } from '../../src/ai/types';

const old: AiSettings = { ...defaultAiSettings(), baseUrl: 'http://192.168.1.10:8000/v1', model: 'qwen3:8b' };
const store = (initial?: unknown) => {
  const data = new Map<string, unknown>(initial ? [['ai', initial]] : []);
  return { data, loadSettings: async <T>(k: string) => (data.get(k) ?? null) as T | null, saveSettings: async (k: string, v: unknown) => { data.set(k, v); } };
};

test('keepPrevious adds "<model> (previous)" for an unsaved setup', () => {
  expect(keepPrevious(old)?.map(p => [p.name, p.baseUrl, p.model])).toEqual([['qwen3:8b (previous)', old.baseUrl, 'qwen3:8b']]);
});

test('keepPrevious adds nothing when the setup is already a preset', () => {
  const saved = { ...old, presets: [presetFrom('Home', old)] };
  expect(keepPrevious(saved)).toEqual(saved.presets);
});

test('keepPrevious adds nothing without a model', () => {
  expect(keepPrevious(defaultAiSettings())).toBeUndefined();
});

test('keepPrevious replaces an old "(previous)" of the same name', () => {
  const stale = presetFrom('qwen3:8b (previous)', { ...old, baseUrl: 'http://elsewhere/v1' });
  const list = keepPrevious({ ...old, presets: [stale] })!;
  expect(list).toHaveLength(1);
  expect(list[0].baseUrl).toBe(old.baseUrl);
});

test('saveGuideSetup keeps Thinking and the output budget', async () => {
  const b = store({ ...old, thinking: 'high', maxTokens: 16384, hardModel: 'big' });
  await saveGuideSetup(b, { ...defaultAiSettings(), baseUrl: 'http://localhost:11434/v1', model: 'qwen4:35b-a3b', vision: true });
  const s = await loadAiSettings(b);
  expect(s).toMatchObject({ baseUrl: 'http://localhost:11434/v1', model: 'qwen4:35b-a3b', vision: true, thinking: 'high', maxTokens: 16384 });
  expect(s.hardModel).toBeUndefined();
  expect(s.presets?.map(p => p.name)).toEqual(['qwen3:8b (previous)']);
});

test('saveGuideSetup keeps no "(previous)" of the setup it saves again', async () => {
  const b = store(old);
  await saveGuideSetup(b, { ...old }, [presetFrom('qwen3:8b (home)', old)]);
  expect((await loadAiSettings(b)).presets?.map(p => p.name)).toEqual(['qwen3:8b (home)']);
});

test('saveGuideSetup adds the extra presets', async () => {
  const b = store();
  const next = { ...defaultAiSettings(), baseUrl: 'http://192.168.1.184:8000/v1', model: 'm' };
  await saveGuideSetup(b, next, [presetFrom('m (home)', next), presetFrom('m (Tailscale)', { ...next, baseUrl: 'http://100.106.183.31:8000/v1' })]);
  expect((await loadAiSettings(b)).presets?.map(p => p.name)).toEqual(['m (home)', 'm (Tailscale)']);
});
