import type { Backend } from '../backend/backend';
import { aiSettingsTurn } from '../backend/aiSettingsStore';
import { SAMPLING_SETTINGS, validSampling } from './sampling';
import { PRESET_FIELDS, type AiPreset, type AiSettings, type FormPicture, type ServerKind, type Thinking } from './types';

export type { AiPreset, AiSettings, FormPicture, ServerKind, Thinking };

export const THINKING_LEVELS: Thinking[] = ['server', 'none', 'minimal', 'low', 'medium', 'high', 'xhigh'];
export const THINKING_LABELS: Record<Thinking, string> = { server: 'Server default', none: 'None (no thinking)', minimal: 'Minimal', low: 'Low (fast)', medium: 'Medium', high: 'High (thorough)', xhigh: 'Extra high (xhigh)' };
/** Output budgets the Ask AI dialog offers besides the one in Options. */
export const OUTPUT_BUDGETS = [4096, 16384, 32768, 65536, 131072, 262144, 524288, 1048576];

export const DEFAULT_MAX_TOKENS = 65536;
export const MAX_OUTPUT_TOKENS = 1048576;
export const validMaxTokens = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 1 && value <= MAX_OUTPUT_TOKENS;

export const defaultAiSettings = (): AiSettings => ({ baseUrl: 'http://localhost:11434/v1', model: '', apiKey: '', thinking: 'medium', maxTokens: DEFAULT_MAX_TOKENS, fastFollowUp: false });

export async function loadAiSettings(b: Pick<Backend, 'loadSettings'>): Promise<AiSettings> {
  const s = await b.loadSettings<Partial<AiSettings>>('ai');
  const r = { ...defaultAiSettings(), ...(s ?? {}) };
  if (!THINKING_LEVELS.includes(r.thinking)) r.thinking = 'medium';
  if (!validMaxTokens(r.maxTokens)) r.maxTokens = DEFAULT_MAX_TOKENS;
  if (!(typeof r.contextTokens === 'number' && r.contextTokens > 0)) delete r.contextTokens;
  if (typeof r.fastFollowUp !== 'boolean') r.fastFollowUp = false;
  if (r.serverKind !== 'vllm' && r.serverKind !== 'openai') delete r.serverKind;
  if (typeof r.vision !== 'boolean') delete r.vision;
  if (r.formPicture !== 'off') delete r.formPicture;
  if (typeof r.hardModel === 'string' && r.hardModel.trim()) r.hardModel = r.hardModel.trim(); else delete r.hardModel;
  for (const d of SAMPLING_SETTINGS) if (!validSampling(d.key, r[d.key])) delete r[d.key];
  const presets = cleanPresets(r.presets);
  if (presets.length) r.presets = presets; else delete r.presets;
  return r;
}

/** The longest preset name. */
export const MAX_PRESET_NAME = 60;

/** The settings of a preset, checked as loadAiSettings checks the settings (a broken one is left out). */
function cleanPreset(v: unknown): AiPreset | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const name = typeof o.name === 'string' ? o.name.trim().slice(0, MAX_PRESET_NAME) : '';
  if (!name || typeof o.baseUrl !== 'string' || typeof o.model !== 'string') return null;
  const s: AiSettings = { ...defaultAiSettings(), baseUrl: o.baseUrl, model: o.model, apiKey: typeof o.apiKey === 'string' ? o.apiKey : '' };
  if (THINKING_LEVELS.includes(o.thinking as Thinking)) s.thinking = o.thinking as Thinking;
  if (validMaxTokens(o.maxTokens)) s.maxTokens = o.maxTokens;
  if (typeof o.contextTokens === 'number' && o.contextTokens > 0) s.contextTokens = o.contextTokens;
  if (typeof o.fastFollowUp === 'boolean') s.fastFollowUp = o.fastFollowUp;
  if (o.serverKind === 'vllm' || o.serverKind === 'openai') s.serverKind = o.serverKind;
  if (typeof o.vision === 'boolean') s.vision = o.vision;
  if (o.formPicture === 'off') s.formPicture = 'off';
  if (typeof o.hardModel === 'string' && o.hardModel.trim()) s.hardModel = o.hardModel.trim();
  for (const d of SAMPLING_SETTINGS) if (validSampling(d.key, o[d.key])) s[d.key] = o[d.key] as number;
  return presetFrom(name, s);
}

/** The valid presets of `v`, one per name (case ignored; the first wins). */
function cleanPresets(v: unknown): AiPreset[] {
  const out: AiPreset[] = [];
  for (const p of Array.isArray(v) ? v : []) {
    const c = cleanPreset(p);
    if (c && !out.some(x => sameName(x.name, c.name))) out.push(c);
  }
  return out;
}

export const sameName = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

/** A preset named `name` with the server and model settings of `s` (the ones `s` does not set are left out). */
export function presetFrom(name: string, s: AiSettings): AiPreset {
  const p: Record<string, unknown> = { name: name.trim().slice(0, MAX_PRESET_NAME) };
  for (const k of PRESET_FIELDS) if (s[k] !== undefined) p[k] = s[k];
  return p as AiPreset;
}

/** `s` switched to preset `p`: its server and model settings (defaults for those it does not set), the rest of `s` kept. */
export function applyPreset(s: AiSettings, p: AiPreset): AiSettings {
  const rest: Partial<AiSettings> = { ...s };
  for (const k of PRESET_FIELDS) delete rest[k];
  const { name: _name, ...fields } = presetFrom(p.name, p as AiSettings);
  return { ...rest, ...defaultAiSettings(), ...fields };
}

/** The settings a user chooses (not what Test Connection finds: context size, server kind, vision). */
const CHOSEN_FIELDS = PRESET_FIELDS.filter(k => k !== 'contextTokens' && k !== 'serverKind' && k !== 'vision');

/** The preset `s` is set to now: the one whose chosen settings are all the same as the settings' own, or undefined. */
export function currentPreset(s: AiSettings): AiPreset | undefined {
  const mine = applyPreset(s, presetFrom('', s));
  return s.presets?.find(p => { const theirs = applyPreset(s, p); return CHOSEN_FIELDS.every(k => (theirs[k] ?? '') === (mine[k] ?? '')); });
}

/** `presets` with `p` added, or put in place of the one with its name (case ignored; that one's name is kept). */
export const withPreset = (presets: readonly AiPreset[] | undefined, p: AiPreset): AiPreset[] => {
  const list = [...(presets ?? [])];
  const i = list.findIndex(x => sameName(x.name, p.name));
  if (i >= 0) list[i] = { ...p, name: list[i].name }; else list.push(p);
  return list;
};

/** A short line for a preset in a list: its model and server. */
export function presetSummary(p: AiPreset): string {
  let host = p.baseUrl;
  try { host = new URL(p.baseUrl).host; } catch { /* not a URL: shown as written */ }
  return `${p.model || '(no model)'} on ${host}`;
}

export async function saveAiSettings(b: Pick<Backend, 'saveSettings'>, s: AiSettings): Promise<void> {
  await b.saveSettings('ai', { baseUrl: s.baseUrl, model: s.model, apiKey: s.apiKey, thinking: s.thinking, maxTokens: validMaxTokens(s.maxTokens) ? s.maxTokens : DEFAULT_MAX_TOKENS, ...(s.contextTokens ? { contextTokens: s.contextTokens } : {}),
    fastFollowUp: s.fastFollowUp === true, ...(s.serverKind ? { serverKind: s.serverKind } : {}),
    ...(typeof s.vision === 'boolean' ? { vision: s.vision } : {}), ...(s.formPicture === 'off' ? { formPicture: 'off' } : {}),
    ...(s.hardModel?.trim() ? { hardModel: s.hardModel.trim() } : {}),
    ...Object.fromEntries(SAMPLING_SETTINGS.filter(d => validSampling(d.key, s[d.key])).map(d => [d.key, s[d.key]])), ...(s.presets?.length ? { presets: s.presets } : {}) });
}

/**
 * Read-merge-write of the settings, in turn with every other update (aiSettingsTurn): `change` gets the stored settings and
 * returns what to store, or null to store nothing.
 */
export function updateAiSettings(b: Pick<Backend, 'loadSettings' | 'saveSettings'>, change: (cur: AiSettings) => AiSettings | null): Promise<void> {
  return aiSettingsTurn(async () => {
    const next = change(await loadAiSettings(b));
    if (next) await saveAiSettings(b, next);
  });
}
