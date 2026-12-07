// Sampling (temperature, top_p, top_k, min_p) for chat requests. Empty settings mean Auto: Qwen models get the values Qwen
// recommends for thinking and non-thinking use (too low a temperature makes a thinking Qwen repeat itself), other models the
// temperature 0.2 VibeBasic always sent. Values set in AI Settings (per preset) replace the Auto ones field by field.
import type { AiSettings } from './types';

/** The request fields, as the server takes them. */
export interface Sampling { temperature?: number; top_p?: number; top_k?: number; min_p?: number }

/** The settings, their ranges, and the request field each one is. */
export const SAMPLING_SETTINGS = [
  { key: 'temperature', field: 'temperature', label: 'Temperature', min: 0, max: 2, whole: false },
  { key: 'topP', field: 'top_p', label: 'Top P', min: 0.01, max: 1, whole: false },
  { key: 'topK', field: 'top_k', label: 'Top K', min: 1, max: 1000, whole: true },
  { key: 'minP', field: 'min_p', label: 'Min P', min: 0, max: 1, whole: false },
] as const;
export type SamplingKey = typeof SAMPLING_SETTINGS[number]['key'];

/** A valid value of setting `key`. */
export function validSampling(key: SamplingKey, v: unknown): v is number {
  const d = SAMPLING_SETTINGS.find(s => s.key === key)!;
  return typeof v === 'number' && Number.isFinite(v) && v >= d.min && v <= d.max && (!d.whole || Number.isInteger(v));
}

/** What Auto sends for a model at a thinking level ('none': thinking off). */
export function autoSampling(model: string, thinking: string | undefined): Sampling {
  if (!/qwen/i.test(model)) return { temperature: 0.2 };
  return thinking === 'none' ? { temperature: 0.7, top_p: 0.8, top_k: 20, min_p: 0 } : { temperature: 0.6, top_p: 0.95, top_k: 20, min_p: 0 };
}

/** The sampling of a request: Auto, with the settings' own values in place of it. `level`: the thinking level sent. */
export function samplingOf(s: Pick<AiSettings, 'model' | 'thinking' | SamplingKey>, level?: string): Sampling {
  const out: Sampling = autoSampling(s.model, level ?? s.thinking);
  for (const d of SAMPLING_SETTINGS) if (validSampling(d.key, s[d.key])) out[d.field] = s[d.key] as number;
  return out;
}
