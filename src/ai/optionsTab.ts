// The "AI" tab in Tools > Options.
import { SAMPLING_SETTINGS, validSampling, type SamplingKey } from './sampling';
import type { Backend } from '../backend/backend';
import { check, optionsTabs } from '../ide/optionsDialog';
import { field } from '../ide/projectDialogs';
import { createCombo } from '../ui98/combo';
import { inputBox98, messageBox98 } from '../ui98/dialogs';
import { h } from '../ui98/dom';
import { addAiLogEntry, redactUrl } from './aiLog';
import { probeVision } from './detect';
import { nearestEffort, probeEfforts } from './effort';
import { THINKING_LEVELS, THINKING_LABELS, MAX_OUTPUT_TOKENS, MAX_PRESET_NAME, validMaxTokens, defaultAiSettings, loadAiSettings, updateAiSettings,
  applyPreset, currentPreset, presetFrom, presetSummary, sameName, withPreset } from './settings';
import type { AiModel, AiPreset, AiSettings, FormPicture, ServerKind, Thinking } from './types';
import type { LanBackend } from './lanTypes';

export { THINKING_LABELS };
const thinkingOf = (label: string): Thinking => THINKING_LEVELS.find(t => THINKING_LABELS[t] === label) ?? 'medium';

type AiBackend = Pick<Backend, 'loadSettings' | 'saveSettings' | 'aiListModels'> & Partial<Pick<Backend, 'aiChat' | 'kind' | 'aiLanNetworks' | 'aiLanScan'>>;

const PICTURE_LABELS: Record<FormPicture, string> = { auto: 'Auto', off: 'Off' };

export function buildAiTab(backend: AiBackend, doc: Document = document) {
  const d = defaultAiSettings();
  const baseUrl = h('input', { type: 'text', value: d.baseUrl });
  const model = createCombo({ items: [], value: d.model, editable: true, onChange: () => { dirty.model = true; syncPreset(); } });
  const hardModel = createCombo({ items: [], value: '', editable: true, onChange: () => { dirty.hardModel = true; syncPreset(); } });
  const thinking = createCombo({ items: THINKING_LEVELS.map(t => THINKING_LABELS[t]), value: THINKING_LABELS[d.thinking], editable: false, onChange: () => { dirty.thinking = true; syncPreset(); } });
  const apiKey = h('input', { type: 'password', value: '', autocomplete: 'off' });
  const fast = check('Fast follow-up rounds', false);
  const maxTokens = h('input', { type: 'number', min: '1', max: String(MAX_OUTPUT_TOKENS), step: '1', value: String(d.maxTokens) });
  // Sampling: empty is Auto (ai/sampling.ts)
  const sampling = SAMPLING_SETTINGS.map(d => ({ d, input: h('input', { type: 'number', min: String(d.min), max: String(d.max), step: d.whole ? '1' : '0.05', placeholder: 'Auto',
    'aria-label': d.label, title: `${d.label} (${d.min} to ${d.max}); empty: Auto`, style: 'width:64px' }) as HTMLInputElement }));
  const showSampling = (s: Partial<AiSettings>) => { for (const { d, input } of sampling) input.value = s[d.key] === undefined ? '' : String(s[d.key]); };
  const shownSampling = (): Partial<AiSettings> => Object.fromEntries(sampling.filter(x => x.input.value.trim() !== '').map(x => [x.d.key, Number(x.input.value)]));
  const validate = (): string | null => {
    if (!(/^\d+$/.test(maxTokens.value.trim()) && validMaxTokens(Number(maxTokens.value)))) return `Output budget must be a whole number from 1 to ${MAX_OUTPUT_TOKENS} tokens.`;
    for (const { d, input } of sampling) {
      const t = input.value.trim();
      if (t !== '' && !validSampling(d.key, Number(t))) return `${d.label} must be ${d.whole ? 'a whole number' : 'a number'} from ${d.min} to ${d.max}, or empty for Auto.`;
    }
    return null;
  };
  const picture = createCombo({ items: [PICTURE_LABELS.auto, PICTURE_LABELS.off], value: PICTURE_LABELS.auto, editable: false, onChange: () => { dirty.picture = true; syncPreset(); } });
  // Presets: saved servers and models to switch between (Save As and Delete are stored at once; picking one fills the fields)
  let presets: AiPreset[] = [];
  const NONE = '(none)';
  const preset = createCombo({ items: [NONE], value: NONE, editable: false, onChange: v => { const p = presets.find(x => x.name === v); if (p) usePreset(p); syncPreset(); } });
  const savePreset = h('button', { type: 'button', title: 'Save the settings below as a preset, to switch back to them later' }, 'Save As Preset...');
  const deletePreset = h('button', { type: 'button', disabled: true }, 'Delete Preset');
  const test = h('button', { type: 'button' }, 'Test Connection');
  const canSearch = backend.kind === 'tauri' && !!backend.aiLanNetworks && !!backend.aiLanScan;
  const search = h('button', { type: 'button', disabled: !canSearch, title: canSearch ? 'Find AI servers on this computer, your LAN or Tailscale' : 'LAN search is available in the VibeBasic desktop app.' }, 'Search LAN...');
  let probing = false;
  const setProbing = (value: boolean) => {
    probing = value; test.disabled = value; search.disabled = value || !canSearch;
    baseUrl.disabled = apiKey.disabled = value;
    for (const input of model.el.querySelectorAll('input')) input.disabled = value;
  };
  const dirty = { baseUrl: false, apiKey: false, model: false, hardModel: false, thinking: false, fast: false, picture: false, maxTokens: false, sampling: false };
  for (const { input } of sampling) input.addEventListener('input', () => { dirty.sampling = true; syncPreset(); });
  maxTokens.addEventListener('input', () => { dirty.maxTokens = true; });
  baseUrl.addEventListener('input', () => { dirty.baseUrl = true; });
  fast.input.addEventListener('change', () => { dirty.fast = true; });
  apiKey.addEventListener('input', () => { dirty.apiKey = true; });
  // The models by lower-case id from the last Test Connection, and the stored settings (to keep their contextTokens and serverKind).
  let tested: Map<string, AiModel> | null = null;
  let testedUrl: string | undefined;
  /** Vision per lower-case model id, from the picture probe of the last Test Connection. */
  const visionTested = new Map<string, boolean>();
  let saved = d;
  const loading = loadAiSettings(backend).then(s => {
    saved = s;
    presets = s.presets ?? [];
    if (!dirty.baseUrl) baseUrl.value = s.baseUrl;
    if (!dirty.apiKey) apiKey.value = s.apiKey;
    if (!dirty.thinking) thinking.setValue(THINKING_LABELS[s.thinking]);
    if (!dirty.fast) fast.input.checked = s.fastFollowUp === true;
    if (!dirty.maxTokens) maxTokens.value = String(s.maxTokens);
    if (!dirty.picture) picture.setValue(PICTURE_LABELS[s.formPicture ?? 'auto']);
    if (!dirty.sampling) showSampling(s);
    if (!dirty.model) { model.setValue(s.model); if (s.model) model.setItems([s.model]); }
    if (!dirty.hardModel) { hardModel.setValue(s.hardModel ?? ''); hardModel.setItems(['', ...(s.hardModel ? [s.hardModel] : [])]); }
    syncPreset();
  }).catch(() => {});

  /** The settings as the fields show them now (with what Test Connection found for their server and model). */
  const shown = (): AiSettings => {
    const url = baseUrl.value.trim(), m = model.getValue().trim(), hard = hardModel.getValue().trim();
    return { baseUrl: url, model: m, ...(hard ? { hardModel: hard } : {}), apiKey: apiKey.value, thinking: thinkingOf(thinking.getValue()),
      maxTokens: Number(maxTokens.value) || d.maxTokens!, ...testedFor(url, m), fastFollowUp: fast.input.checked,
      ...(picture.getValue() === PICTURE_LABELS.off ? { formPicture: 'off' as const } : {}), ...shownSampling() };
  };
  /** The Preset box shows the preset the fields match (else none), and lists every preset. */
  const syncPreset = () => {
    preset.setItems([NONE, ...presets.map(p => p.name)]);
    const now = currentPreset({ ...shown(), presets });
    preset.setValue(now?.name ?? NONE);
    preset.el.title = now ? presetSummary(now) : '';
    deletePreset.disabled = !now;
  };
  /** Fills the fields from preset `p` (OK makes it the settings). */
  const usePreset = (p: AiPreset) => {
    const s = applyPreset(saved, p);
    // what the preset knows of its model (context size, server kind, vision) is kept, as for the stored settings
    saved = { ...saved, baseUrl: s.baseUrl, model: s.model, contextTokens: s.contextTokens, serverKind: s.serverKind, vision: s.vision };
    tested = null;
    baseUrl.value = s.baseUrl; apiKey.value = s.apiKey; thinking.setValue(THINKING_LABELS[s.thinking]);
    fast.input.checked = s.fastFollowUp === true; maxTokens.value = String(s.maxTokens); picture.setValue(PICTURE_LABELS[s.formPicture ?? 'auto']);
    showSampling(s);
    model.setValue(s.model); model.setItems(s.model ? [s.model] : []);
    hardModel.setValue(s.hardModel ?? ''); hardModel.setItems(['', ...(s.hardModel ? [s.hardModel] : [])]);
    for (const k of Object.keys(dirty) as (keyof typeof dirty)[]) dirty[k] = true;
  };
  /** Stores the preset list now (Save As and Delete do not wait for OK). */
  const storePresets = (list: AiPreset[]) => updateAiSettings(backend, cur => ({ ...cur, presets: list.length ? list : undefined }))
    .then(() => { presets = list; syncPreset(); })
    .catch(async e => { await messageBox98(doc, { prompt: `Could not save the AI presets: ${e instanceof Error ? e.message : String(e)}`, title: 'VibeBasic', buttons: 48 }); });
  savePreset.addEventListener('click', () => { void (async () => {
    await loading;
    const invalid = validate();
    if (invalid) { await messageBox98(doc, { prompt: invalid, title: 'VibeBasic', buttons: 48 }); return; }
    const s = shown();
    const suggested = currentPreset({ ...s, presets })?.name ?? (s.model || 'My AI');
    const name = (await inputBox98(doc, { prompt: `A name for this preset (${s.model || 'no model'}):`, title: 'Save As Preset', defaultText: suggested })).trim().slice(0, MAX_PRESET_NAME);
    if (!name) return;
    const old = presets.find(p => sameName(p.name, name));
    if (old && await messageBox98(doc, { prompt: `Replace the preset "${old.name}"?`, title: 'Save As Preset', buttons: 36 }) !== 6) return;
    await storePresets(withPreset(presets, presetFrom(old?.name ?? name, s)));
  })(); });
  deletePreset.addEventListener('click', () => { void (async () => {
    const p = presets.find(x => x.name === preset.getValue());
    if (!p || await messageBox98(doc, { prompt: `Delete the preset "${p.name}"? The settings below stay as they are.`, title: 'Delete Preset', buttons: 36 }) !== 6) return;
    await storePresets(presets.filter(x => x !== p));
  })(); });
  for (const el of [baseUrl, apiKey, maxTokens]) el.addEventListener('input', () => syncPreset());
  fast.input.addEventListener('change', () => syncPreset());
  for (const c of [model, hardModel, thinking, picture]) c.el.addEventListener('input', () => syncPreset());

  search.addEventListener('click', () => { void (async () => {
    if (!canSearch || probing) return;
    setProbing(true);
    try {
      await loading;
      const { searchLanDialog } = await import('./lanDialog');
      const found = await searchLanDialog(doc, backend as LanBackend, apiKey.value);
      if (!found) return;
      baseUrl.value = found.baseUrl; dirty.baseUrl = dirty.model = true;
      const previous = model.getValue();
      model.setItems(found.models); model.setValue(found.models.includes(previous) ? previous : found.models[0] ?? '');
      hardModel.setItems(['', ...found.models]);
      testedUrl = found.baseUrl;
      tested = new Map(found.models.map(id => [id.toLowerCase(), { id, ...(found.kind === 'vLLM' ? { ownedBy: 'vllm' } : {}) }]));
      visionTested.clear();
    } catch (e) {
      await messageBox98(doc, { prompt: `Could not search the network: ${e instanceof Error ? e.message : String(e)}`, title: 'VibeBasic', buttons: 48 });
    } finally { setProbing(false); }
  })(); });

  const testConnection = async (): Promise<void> => {
    if (probing) return;
    setProbing(true);
    const t0 = Date.now();
    try {
      const url = baseUrl.value.trim();
      const list = await backend.aiListModels(url, apiKey.value);
      testedUrl = url;
      visionTested.clear();
      const models = list.map(m => m.id);
      tested = new Map(list.map(m => [m.id.toLowerCase(), m]));
      model.setItems(models);
      hardModel.setItems(['', ...models]);
      const typed = model.getValue().trim();
      const match = models.find(m => m.toLowerCase() === typed.toLowerCase());
      if (match) { if (match !== typed) model.setValue(match); }
      else if (!typed && models.length > 0) model.setValue(models[0]);
      // one tiny picture: can the chosen model see?
      const chosen = model.getValue().trim();
      let seeing = '';
      if (backend.aiChat && tested.has(chosen.toLowerCase())) {
        const v = await probeVision(backend as Pick<Backend, 'aiChat'>, baseUrl.value.trim(), apiKey.value, chosen);
        if (v !== undefined) { visionTested.set(chosen.toLowerCase(), v); seeing = v ? ` ${chosen} can see pictures.` : ` ${chosen} cannot see pictures.`; }
        seeing += await thinkingLevels(chosen);
      }
      await messageBox98(doc, { prompt: `Connected. ${models.length} models found.${seeing}`, title: 'VibeBasic', buttons: 64 });
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      addAiLogEntry({ mode: 'test', model: model.getValue().trim(), seconds: Math.round((Date.now() - t0) / 100) / 10, status: 'error',
        sent: `GET ${redactUrl(baseUrl.value)}/models`, reply: '', reasoning: '', error: message }, apiKey.value);
      await messageBox98(doc, { prompt: message, title: 'VibeBasic', buttons: 48 });
    } finally { setProbing(false); }
  };
  test.addEventListener('click', () => { void testConnection(); });

  /**
   * The thinking levels the server takes, as a sentence for the Test Connection box (empty when it does not say). A model that
   * takes reasoning_effort while Thinking is still Server default gets Medium selected when supported; OK keeps it.
   */
  const thinkingLevels = async (chosen: string): Promise<string> => {
    const found = await probeEfforts(backend as Pick<Backend, 'aiChat'>, baseUrl.value.trim(), apiKey.value, chosen);
    if (!found) return '';
    const shown = found.levels.map(l => (l === found.default ? `${l} (default)` : l)).join(', ');
    let text = ` Thinking levels it accepts: ${shown}.`;
    const high = nearestEffort('high', found.levels);
    if (high && high !== 'high') text += ` High is sent as ${high}.`;
    if (thinkingOf(thinking.getValue()) === 'server' && found.levels.includes('medium')) {
      thinking.setValue(THINKING_LABELS.medium);
      dirty.thinking = true;
      text += ' Thinking is now set to Medium. Press OK to keep it.';
    }
    return text;
  };

  /** The context size and server kind to store for `m` at `url`: what the last Test Connection reported (owned_by "vllm" is vLLM,
   *  any other model a server found is "openai"), else the stored ones if nothing changed. */
  const testedFor = (url: string, m: string): { contextTokens?: number; serverKind?: ServerKind; vision?: boolean } => {
    const same = url === saved.baseUrl && m.toLowerCase() === saved.model.toLowerCase();
    const previous = same ? { contextTokens: saved.contextTokens, serverKind: saved.serverKind, vision: saved.vision } : {};
    if (tested && url === testedUrl) {
      const t = tested.get(m.toLowerCase());
      return t ? {
        contextTokens: t.contextTokens ?? previous.contextTokens,
        serverKind: t.ownedBy ? (t.ownedBy === 'vllm' ? 'vllm' : 'openai') : previous.serverKind ?? 'openai',
        vision: visionTested.get(m.toLowerCase()) ?? previous.vision,
      } : {};
    }
    return previous;
  };

  return {
    label: 'AI',
    content: h('div', { class: 'dlgform98' },
      field('Preset:', h('div', { style: 'display:flex;gap:8px;align-items:center' }, preset.el, savePreset, deletePreset)),
      field('Base URL:', baseUrl), field('Model:', model.el), field('Model for hard problems:', hardModel.el), field('API Key (optional):', apiKey), field('Thinking:', thinking.el),
      field('Output budget (tokens):', maxTokens), field('Send form picture:', picture.el),
      field('Sampling:', h('div', { style: 'display:flex;gap:6px;align-items:center;flex-wrap:wrap' },
        ...sampling.flatMap(({ d, input }) => [h('span', {}, `${d.label}:`), input]))), fast.el, h('div', { style: 'display:flex;gap:8px' }, test, search),
      h('div', {}, 'For Ollama on another PC use http://<its IP>:11434/v1'),
      h('div', {}, 'Thinking level is sent to vLLM/Qwen servers. Use Server default for other servers. Ask AI can change it per request.'),
      h('div', {}, 'Reasoning and the final answer share this budget. The context limit also includes input and images.'),
      h('div', {}, 'Fast follow-up rounds: the check-and-fix retry and Change... think Low.'),
      h('div', {}, 'Model for hard problems (optional, same server): Ask AI picks it, at Effort Thorough, when you ask about the same thing a third time.'),
      h('div', {}, 'Sampling: empty is Auto. Qwen models get Qwen\'s recommended values (temperature 0.6, top P 0.95, top K 20 when thinking), other models temperature 0.2.'),
      h('div', {}, 'Send form picture: Auto shows form mode a picture of the form when the model can see pictures.'),
      h('div', {}, 'Presets keep a server, model and these settings under a name. Pick one to fill the fields, or use AI > Switch AI Model.')),
    validate,
    apply() {
      return loading
        .then(() => {
          const invalid = validate();
          if (invalid) return messageBox98(doc, { prompt: invalid, title: 'VibeBasic', buttons: 48 }).then(() => {});
          const s = shown();
          // the presets as stored now (Save As and Delete stored them already); the current one learns what Test Connection found
          return updateAiSettings(backend, cur => {
            const list = (cur.presets ?? []).map(p => { const now = currentPreset({ ...s, presets: [p] }); return now ? presetFrom(p.name, { ...p, ...s }) : p; });
            return { ...s, ...(list.length ? { presets: list } : {}) };
          });
        })
        .catch(async e => { await messageBox98(doc, { prompt: `Could not save the AI settings: ${e instanceof Error ? e.message : String(e)}`, title: 'VibeBasic', buttons: 48 }); });
    },
    // exposed for tests
    controls: { sampling: Object.fromEntries(sampling.map(x => [x.d.key, x.input])) as Record<SamplingKey, HTMLInputElement>, maxTokens, baseUrl, model, hardModel, apiKey, thinking, fast: fast.input, picture, test, testConnection, preset, savePreset, deletePreset },
  };
}

export function registerAiOptionsTab(backend: AiBackend): void {
  optionsTabs.push((_ide, doc) => buildAiTab(backend, doc));
}
