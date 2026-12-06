// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { buildAiTab } from '../../src/ai/optionsTab';
import { applyPreset, currentPreset, loadAiSettings, presetFrom, presetSummary, saveAiSettings, withPreset } from '../../src/ai/settings';
import { switchAiDialog } from '../../src/ai/switchDialog';
import type { AiSettings } from '../../src/ai/types';

afterEach(() => { document.body.innerHTML = ''; });
const fakeBackend = () => {
  const store = new Map<string, unknown>();
  return {
    store,
    loadSettings: async <T>(k: string) => (structuredClone(store.get(k)) as T) ?? null,
    saveSettings: async (k: string, v: unknown) => { store.set(k, structuredClone(v)); },
    aiListModels: vi.fn(async () => []),
  };
};
const flush = () => new Promise(r => setTimeout(r, 0));
const press = (label: string) => [...document.querySelectorAll<HTMLButtonElement>('.dlg98 button')].find(b => b.textContent === label)!.click();

const local: AiSettings = { baseUrl: 'http://localhost:11434/v1', model: 'qwen3:8b', apiKey: '', thinking: 'low', maxTokens: 16384, fastFollowUp: true, contextTokens: 32768, serverKind: 'openai' };
const lan: AiSettings = { baseUrl: 'http://192.168.1.50:8000/v1', model: 'paiton', apiKey: 'k1', thinking: 'medium', maxTokens: 65536, fastFollowUp: false, vision: true, hardModel: 'paiton-big' };

test('a preset keeps the server and model settings; applying it switches them and keeps the presets', () => {
  const p = presetFrom(' Home PC ', local);
  expect(p).toEqual({ name: 'Home PC', ...local });
  const s = applyPreset({ ...lan, presets: [p] }, p);
  expect(s).toEqual({ ...local, presets: [p] });
  expect(currentPreset(s)?.name).toBe('Home PC');
  // what Test Connection finds is not part of the choice: a preset matches without it
  expect(currentPreset({ ...s, contextTokens: 4096, vision: false })?.name).toBe('Home PC');
  expect(currentPreset({ ...s, model: 'other' })).toBeUndefined();
  // switching from a preset with a hard model to one without leaves none
  expect(applyPreset({ ...lan, presets: [p] }, p).hardModel).toBeUndefined();
  expect(presetSummary(p)).toBe('qwen3:8b on localhost:11434');
});

test('presets are stored with the settings, broken or duplicate ones left out', async () => {
  const b = fakeBackend();
  const presets = withPreset(withPreset([], presetFrom('Home', local)), presetFrom('LAN', lan));
  expect(withPreset(presets, presetFrom('home', lan)).map(p => [p.name, p.model])).toEqual([['Home', 'paiton'], ['LAN', 'paiton']]);   // replaced, under its own name
  await saveAiSettings(b, { ...local, presets });
  expect((b.store.get('ai') as AiSettings).presets).toHaveLength(2);
  b.store.set('ai', { ...local, presets: [...presets, { name: 'home', baseUrl: 'x', model: 'y' }, { name: '', baseUrl: 'x', model: 'y' }, { name: 'Bad', model: 3 }, 'junk',
    { name: 'Old', baseUrl: 'http://old/v1', model: 'm', thinking: 'nonsense', maxTokens: -1 }] });
  const s = await loadAiSettings(b);
  expect(s.presets!.map(p => p.name)).toEqual(['Home', 'LAN', 'Old']);
  expect(s.presets![2]).toMatchObject({ thinking: 'medium', maxTokens: 65536, apiKey: '' });
});

test('Options: Save As Preset stores at once, picking a preset fills the fields, OK makes it the settings', async () => {
  const b = fakeBackend();
  b.store.set('ai', { ...local });
  const tab = buildAiTab(b, document); document.body.append(tab.content);
  await flush();
  expect(tab.controls.preset.getValue()).toBe('(none)');
  tab.controls.savePreset.click();
  await vi.waitFor(() => expect(document.querySelector<HTMLInputElement>('.dlg98-input')?.value).toBe('qwen3:8b'));
  document.querySelector<HTMLInputElement>('.dlg98-input')!.value = 'Home';
  press('OK');
  await vi.waitFor(() => expect((b.store.get('ai') as AiSettings).presets?.map(p => p.name)).toEqual(['Home']));
  expect(tab.controls.preset.getValue()).toBe('Home');
  expect(tab.controls.deletePreset.disabled).toBe(false);

  // another server, saved as LAN
  tab.controls.baseUrl.value = lan.baseUrl; tab.controls.baseUrl.dispatchEvent(new Event('input'));
  expect(tab.controls.preset.getValue()).toBe('(none)');
  tab.controls.model.setValue('paiton'); tab.controls.apiKey.value = 'k1';
  tab.controls.savePreset.click();
  await vi.waitFor(() => expect(document.querySelector('.dlg98-input')).toBeTruthy());
  document.querySelector<HTMLInputElement>('.dlg98-input')!.value = 'LAN';
  press('OK');
  await vi.waitFor(() => expect((b.store.get('ai') as AiSettings).presets?.map(p => p.name)).toEqual(['Home', 'LAN']));
  // the settings themselves are not changed until OK
  expect((b.store.get('ai') as AiSettings).baseUrl).toBe(local.baseUrl);

  // picking Home fills the fields from it; OK stores them with the presets kept
  const items = () => [...document.querySelectorAll('.cb98-item')];
  tab.controls.preset.open();
  expect(items().map(i => i.textContent)).toEqual(['(none)', 'Home', 'LAN']);
  items().find(i => i.textContent === 'Home')!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
  await vi.waitFor(() => expect(tab.controls.baseUrl.value).toBe(local.baseUrl));
  expect(tab.controls.model.getValue()).toBe('qwen3:8b');
  expect(tab.controls.apiKey.value).toBe('');
  await tab.apply();
  const stored = b.store.get('ai') as AiSettings;
  expect(stored).toMatchObject({ baseUrl: local.baseUrl, model: 'qwen3:8b', thinking: 'low', fastFollowUp: true, contextTokens: 32768 });
  expect(stored.presets?.map(p => p.name)).toEqual(['Home', 'LAN']);

  // Delete takes the preset away and leaves the fields
  tab.controls.deletePreset.click();
  await vi.waitFor(() => expect(document.body.textContent).toContain('Delete the preset "Home"?'));
  press('Yes');
  await vi.waitFor(() => expect((b.store.get('ai') as AiSettings).presets?.map(p => p.name)).toEqual(['LAN']));
  expect(tab.controls.baseUrl.value).toBe(local.baseUrl);
});

test('Switch AI makes the picked preset the settings; with no presets it offers Options', async () => {
  const b = fakeBackend();
  const presets = [presetFrom('Home', local), presetFrom('LAN', lan)];
  b.store.set('ai', { ...local, presets });
  const r = switchAiDialog(b, document);
  await vi.waitFor(() => expect(document.querySelector('.ai-preset-list')).toBeTruthy());
  const list = document.querySelector<HTMLSelectElement>('.ai-preset-list')!;
  expect(list.value).toBe('Home');
  expect(document.body.textContent).toContain('In use: Home.');
  expect(list.options[1].textContent).toBe('LAN – paiton on 192.168.1.50:8000');
  list.value = 'LAN';
  list.dispatchEvent(new MouseEvent('dblclick'));
  expect(await r).toBe('switched');
  expect(b.store.get('ai')).toMatchObject({ baseUrl: lan.baseUrl, model: 'paiton', apiKey: 'k1', hardModel: 'paiton-big', vision: true });
  expect((b.store.get('ai') as AiSettings).presets).toHaveLength(2);

  const empty = fakeBackend();
  empty.store.set('ai', { ...local });
  const e = switchAiDialog(empty, document);
  await vi.waitFor(() => expect(document.body.textContent).toContain('There are no AI presets yet.'));
  press('Yes');
  expect(await e).toBe('options');
});
