// A small AI request of a designer (Describe with AI in the sound and sprite designers): a short JSON answer, so little thinking
// and a small output budget. A model may still think until the budget is used up and answer nothing (live qwen at Thinking
// "low": 8192 tokens of thinking for "a fire-breathing dragon", where Server default answered in a second without thinking).
// Such a cut-off is asked once more at the server's own default level, before the designer gives up.
import { samplingOf } from './sampling';
import { effortFor, retryEffort } from './effort';
import type { Backend } from '../backend/backend';
import type { AiSettings } from './settings';
import { AI_CUT_OFF, AI_EMPTY_ANSWER } from './sse';
import type { AiChatOptions } from './sse';
import type { TextMessage, Thinking } from './types';

// Drawing a pixel grid makes a model think much more than picking a preset (live qwen at Server default: 5,600 to 7,900 thinking
// tokens for a chest, a trophy and a snowman, against none for a preset), so the budget leaves room for that.
export const SMALL_MAX_TOKENS = 16384;

/** The thinking level of a small request: the server's default when Thinking is Server default, else low. */
export const smallLevel = (settings: Pick<AiSettings, 'thinking'>): string | undefined => (settings.thinking === 'server' ? undefined : 'low');

/** Whether an error is the answer cut off by the output budget, or thinking with no answer. */
export const isCutOff = (e: unknown): boolean => { const m = e instanceof Error ? e.message : String(e); return m === AI_CUT_OFF || m === AI_EMPTY_ANSWER || /finish_reason = length/.test(m); };

export const THOUGHT_TOO_LONG = 'The AI thought too long without answering. Describe it more briefly, or set Thinking to Server default in Tools > Options > AI.';

/** What a designer may change about a small request: the thinking level and budget (its Effort), and live progress. */
export interface SmallTune extends Pick<AiChatOptions, 'onDelta' | 'onUsage'> {
  /** The thinking level ('server': the server's default); undefined: smallLevel. */
  thinking?: Thinking;
  /** The output budget; undefined: SMALL_MAX_TOKENS. Never more than the one in Options. */
  maxTokens?: number;
}

/** The output budget a small request is sent with. */
export const smallBudget = (settings: Pick<AiSettings, 'maxTokens'>, tune?: SmallTune): number =>
  Math.min(settings.maxTokens ?? 65536, tune?.maxTokens ?? SMALL_MAX_TOKENS);

/** Sends a small request; a cut-off at a set level is asked again at the server's default level (`onRetry` says so first). */
export async function askSmall(backend: Backend, settings: AiSettings, messages: TextMessage[], signal: AbortSignal, onRetry?: () => void, tune?: SmallTune): Promise<string> {
  const level = tune?.thinking === undefined ? smallLevel(settings) : tune.thinking === 'server' ? undefined : tune.thinking;
  const opts: AiChatOptions = { maxTokens: smallBudget(settings, tune), signal, sampling: samplingOf(settings, level ?? 'server'),
    ...(tune?.onDelta ? { onDelta: tune.onDelta } : {}), ...(tune?.onUsage ? { onUsage: tune.onUsage } : {}) };
  // a level the server does not take goes as the nearest one it does (learnt from its 400, kept for the session)
  let sent = effortFor(settings.baseUrl, level);
  const send = async () => {
    try { return await backend.aiChat(settings.baseUrl, settings.apiKey, settings.model, messages, sent, opts); }
    catch (e) {
      const next = signal.aborted ? undefined : retryEffort(settings.baseUrl, sent, e instanceof Error ? e.message : String(e));
      if (next === undefined) throw e;
      sent = next;
      return backend.aiChat(settings.baseUrl, settings.apiKey, settings.model, messages, sent, opts);
    }
  };
  try {
    return await send();
  } catch (e) {
    if (!isCutOff(e) || signal.aborted) throw e;
    if (level === undefined) throw new Error(THOUGHT_TOO_LONG);
    onRetry?.();
    try {
      return await backend.aiChat(settings.baseUrl, settings.apiKey, settings.model, messages, undefined, opts);
    } catch (e2) {
      throw isCutOff(e2) ? new Error(THOUGHT_TOO_LONG) : e2;
    }
  }
}
