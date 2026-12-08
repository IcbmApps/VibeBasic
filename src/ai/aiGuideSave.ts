// What Get Started with AI saves: the server and model it connected to, with the old setup kept as a preset (unless it already
// is one) and any extra presets (the home and Tailscale twins).
import type { Backend } from '../backend/backend';
import { currentPreset, MAX_PRESET_NAME, presetFrom, updateAiSettings, withPreset } from './settings';
import type { AiPreset, AiSettings } from './types';

/** `cur.presets` with the current setup added as "<model> (previous)" when it has a model and is not one of the presets yet. */
export function keepPrevious(cur: AiSettings): AiPreset[] | undefined {
  if (!cur.model.trim() || currentPreset(cur)) return cur.presets;
  return withPreset(cur.presets, presetFrom(`${cur.model.trim()} (previous)`.slice(0, MAX_PRESET_NAME), cur));
}

/** The same server, key and model (the model's case ignored, as servers do). */
export const sameSetup = (a: Pick<AiSettings, 'baseUrl' | 'apiKey' | 'model'>, b: Pick<AiSettings, 'baseUrl' | 'apiKey' | 'model'>): boolean =>
  a.baseUrl.trim() === b.baseUrl.trim() && a.apiKey.trim() === b.apiKey.trim() && a.model.trim().toLowerCase() === b.model.trim().toLowerCase();

/**
 * Stores the server, key and model of `next` and what its test found (context size, server kind, vision). The user's own choices
 * (Thinking, output budget, sampling, fast follow-up) stay; the harder-problems model belonged to the old server and is cleared.
 */
export function saveGuideSetup(backend: Pick<Backend, 'loadSettings' | 'saveSettings'>, next: AiSettings, extra: readonly AiPreset[] = []): Promise<void> {
  return updateAiSettings(backend, cur => {
    // the same setup again (the away page adding its twins) is no "previous" setup
    let presets = sameSetup(cur, next) ? cur.presets : keepPrevious(cur);
    for (const p of extra) presets = withPreset(presets, p);
    return {
      ...cur, baseUrl: next.baseUrl, apiKey: next.apiKey, model: next.model,
      contextTokens: next.contextTokens, serverKind: next.serverKind, vision: next.vision, hardModel: undefined,
      presets: presets?.length ? presets : undefined,
    };
  });
}
