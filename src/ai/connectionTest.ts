// The steps of Test Connection that AI Settings (optionsTab.ts) and the Get Started with AI guide share: list the server's
// models, pick one, and ask once whether it sees pictures.
import type { Backend } from '../backend/backend';
import { addAiLogEntry, redactUrl } from './aiLog';
import { probeVision } from './detect';
import type { AiModel, AiSettings } from './types';

export interface ServerTest { models: AiModel[]; model: string; vision?: boolean }

/**
 * Lists the models at `baseUrl`. `model` is the listed id matching `wanted` (case ignored), else `wanted` itself when given (a
 * typed id, or a cloud service without /models), else the first listed id, else ''. `wanted` may be chosen from the listed ids.
 * Probes vision only for a listed model. A failed listing is logged (AI Log, 'test') and rethrown.
 */
export async function testServer(backend: Pick<Backend, 'aiListModels'> & Partial<Pick<Backend, 'aiChat'>>, baseUrl: string,
  apiKey: string, wanted: string | ((ids: readonly string[]) => string | undefined),
  o: { onListed?: (models: AiModel[], model: string) => void } = {}): Promise<ServerTest> {
  const t0 = Date.now();
  const url = baseUrl.trim();
  const logged = typeof wanted === 'string' ? wanted.trim() : '';
  let models: AiModel[];
  try {
    models = await backend.aiListModels(url, apiKey);
  } catch (e) {
    addAiLogEntry({ mode: 'test', model: logged, seconds: Math.round((Date.now() - t0) / 100) / 10, status: 'error',
      sent: `GET ${redactUrl(url)}/models`, reply: '', reasoning: '', error: e instanceof Error ? e.message : String(e) }, apiKey);
    throw e;
  }
  const typed = (typeof wanted === 'function' ? wanted(models.map(m => m.id)) ?? '' : wanted).trim();
  const match = models.find(m => m.id.toLowerCase() === typed.toLowerCase());
  // a typed id the server does not list stays (as Test Connection always did); unlisted, it is not probed
  const model = match?.id ?? (typed || models[0]?.id || '');
  const listed = models.some(m => m.id === model);
  o.onListed?.(models, model);
  const vision = listed && backend.aiChat ? await probeVision(backend as Pick<Backend, 'aiChat'>, url, apiKey, model) : undefined;
  return { models, model, ...(vision === undefined ? {} : { vision }) };
}

/** `base` with the server, key and model of a test, and what the test found for that model (unknown values cleared). */
export function settingsFromTest(t: ServerTest, base: AiSettings, baseUrl: string, apiKey: string): AiSettings {
  const m = t.models.find(x => x.id.toLowerCase() === t.model.toLowerCase());
  return {
    ...base, baseUrl: baseUrl.trim(), apiKey, model: t.model,
    contextTokens: m?.contextTokens,
    serverKind: m ? (m.ownedBy === 'vllm' ? 'vllm' : 'openai') : undefined,
    vision: t.vision,
  };
}
