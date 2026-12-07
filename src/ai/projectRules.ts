// Project rules: standing instructions the user writes for one project (Project Properties > AI), such as "comments in Norwegian",
// "always WASD" or "never change Form2". The IDE wraps its backend (ide/main.ts) so that every AI request about the open project,
// Ask AI, Improve, Test and Fix, the wizard's rounds and the designers alike, carries them in its system message: no request builder
// has to remember them. Probes (a reply of a few tokens: Test Connection, the thinking-level probe) go without.
import type { Backend } from '../backend/backend';
import type { ChatMessage } from './types';

/** The longest rules text (characters). */
export const MAX_RULES = 4000;
/** A request with an output budget this small or smaller is a probe: no rules. */
const PROBE_TOKENS = 64;

export const rulesBlock = (rules: string): string =>
  `Project rules from the user. Follow them in everything you write for this project, unless the request itself asks otherwise:\n${rules.trim()}`;

/** `messages` with the rules in the system message (a new one first when there is none). */
export function withRules(messages: ChatMessage[], rules: string | undefined): ChatMessage[] {
  if (!rules?.trim()) return messages;
  const block = rulesBlock(rules);
  const i = messages.findIndex(m => m.role === 'system');
  if (i < 0) return [{ role: 'system', content: block }, ...messages];
  const m = messages[i];
  const content = typeof m.content === 'string' ? `${m.content}\n\n${block}` : [...m.content, { type: 'text' as const, text: `\n\n${block}` }];
  return messages.map((x, j) => (j === i ? { ...m, content } : x));
}

/** Makes `backend` add `rules()` to every AI request but probes (its own aiChat is replaced; everything else stays as it is). */
export function backendWithRules<B extends Pick<Backend, 'aiChat'>>(backend: B, rules: () => string | undefined): B {
  if (typeof backend.aiChat !== 'function') return backend;   // a backend without AI
  const chat = backend.aiChat.bind(backend);
  backend.aiChat = (baseUrl, apiKey, model, messages, effort, opts) =>
    chat(baseUrl, apiKey, model, opts?.maxTokens !== undefined && opts.maxTokens <= PROBE_TOKENS ? messages : withRules(messages, rules()), effort, opts);
  return backend;
}
