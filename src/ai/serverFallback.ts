// Server fallback: when the AI server cannot be reached (refused, or no connection at all: a LAN address away from home), the
// request is tried on the other presets that serve the same model (the same server over Tailscale, say). The first that answers
// takes the requests to that address for the rest of the session, and the user is told which. Probes (a reply of a few tokens:
// Test Connection's thinking-level probe) test the address they were given and never move. Errors other than "cannot connect"
// (the server answered with an error, timed out mid-answer, the user cancelled) are not retried elsewhere.
import type { Backend } from '../backend/backend';
import { classifyAiError } from './errors';
import { loadAiSettings } from './settings';
import type { AiPreset } from './types';

const PROBE_TOKENS = 64;
const norm = (url: string): string => url.trim().replace(/\/+$/, '').toLowerCase();
const same = (a: string | undefined, b: string): boolean => !!a && a.trim().toLowerCase() === b.trim().toLowerCase();

/** The server could not be reached at all (nothing was sent to a model). */
export const unreachable = (e: unknown): boolean => {
  const k = classifyAiError(e instanceof Error ? e.message : String(e));
  return k === 'connection_refused' || k === 'connection';
};

interface Target { baseUrl: string; apiKey: string; name?: string }

/** Makes `backend` try other presets with the same model when its server cannot be reached (its own aiChat is replaced).
 *  `onSwitch` is told the address that failed and the preset used instead. */
export function withServerFallback<B extends Pick<Backend, 'aiChat' | 'loadSettings'>>(backend: B,
  onSwitch: (from: string, to: AiPreset) => void): B {
  if (typeof backend.aiChat !== 'function') return backend;
  const chat = backend.aiChat.bind(backend);
  /** Where requests for an address and model go this session (after a switch). */
  const moved = new Map<string, Target>();
  backend.aiChat = async (baseUrl, apiKey, model, messages, effort, opts) => {
    if (opts?.maxTokens !== undefined && opts.maxTokens <= PROBE_TOKENS) return chat(baseUrl, apiKey, model, messages, effort, opts);
    const key = `${norm(baseUrl)} ${model.trim().toLowerCase()}`;
    const first: Target = moved.get(key) ?? { baseUrl, apiKey };
    try {
      return await chat(first.baseUrl, first.apiKey, model, messages, effort, opts);
    } catch (e) {
      if (!unreachable(e) || opts?.signal?.aborted) throw e;
      const presets = (await loadAiSettings(backend).catch(() => null))?.presets ?? [];
      const tried = new Set([norm(first.baseUrl)]);
      const others: Target[] = [{ baseUrl, apiKey }, ...presets.filter(p => same(p.model, model) || same(p.hardModel, model))];
      for (const t of others) {
        if (tried.has(norm(t.baseUrl))) continue;
        tried.add(norm(t.baseUrl));
        try {
          const reply = await chat(t.baseUrl, t.apiKey, model, messages, effort, opts);
          if (norm(t.baseUrl) === norm(baseUrl)) moved.delete(key);
          else { moved.set(key, t); onSwitch(first.baseUrl, t as AiPreset); }
          return reply;
        } catch (e2) {
          if (!unreachable(e2) || opts?.signal?.aborted) throw e2;
        }
      }
      throw e;
    }
  };
  return backend;
}
