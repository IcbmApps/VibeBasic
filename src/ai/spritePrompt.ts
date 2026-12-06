// The sprite designer's "Describe with AI": a small request that turns a description ("a small purple bat with big eyes") into a few
// sprite looks to choose from. Short enough for a local model with a 4k context: the system prompt is the recipe language only, and
// the answer is a little JSON array. A wrong look gets one repair round with the parser's messages (repairSpriteRequest).
import { KEYS, parseSprite } from '../sprite/recipe';
import { PRESETS, presetOf } from '../sprite/presets';
import { BUILTIN_LETTERS } from '../sprite/pixels';
import { readPixels, writePixels } from '../sprite/pixelEdit';
import { stripThinking } from './clean';
import type { TextMessage } from './types';

export const SPRITE_VARIANTS = 3;

const SYSTEM = [
  'You design small pixel-art sprites for a 2D game. Each sprite is a look: "sprite:" and a preset, then optionally a colon and settings separated by commas.',
  `Presets: ${Object.entries(PRESETS).map(([n, p]) => `${n} (${p.about})`).join(', ')}.`,
  `Settings: ${KEYS.map(k => `${k.key} (${k.help})`).join(', ')}. Colours are CSS names such as "purple" or "#rrggbb".`,
  'Examples: "sprite:bat:color=purple", "sprite:alien:color=orange,seed=7", "sprite:knight:color=navy,color2=gold", "sprite:tree:seed=3,size=4".',
  'Use a preset whenever one is close: change its colours, seed and size. Only when no preset fits, draw a grid: "pixels:" then rows split by |,',
  `one letter a pixel, . for empty, every row the same length, then a colon and colours for the letters: "pixels:.rr.|rrrr|.rr.:r=red". Built-in letters: ${BUILTIN_LETTERS}.`,
  'Answer with ONLY a JSON array, no prose: [{"name": "bat", "look": "sprite:bat:color=purple"}].',
  'name: one short lower-case word (letters and digits). Make each variant clearly different.',
].join('\n');

/** The request for `count` variants of the sprite `description`. */
export function buildSpriteRequest(description: string, count = SPRITE_VARIANTS): TextMessage[] {
  return [{ role: 'system', content: SYSTEM }, { role: 'user', content: `Make ${count} variants of this sprite: ${description.trim()}.` }];
}

export interface SpriteIdea { name: string; look: string; warnings: string[] }
export interface SpriteReply { sprites: SpriteIdea[]; problems: string[] }

/** The JSON of a reply: a ```json fence, else the outermost [ ] (or { } holding a list). */
function jsonOf(reply: string): unknown {
  const text = stripThinking(reply);
  const fence = /```(?:json)?\s*\n([\s\S]*?)```/i.exec(text);
  if (fence) return JSON.parse(fence[1]);
  const a = text.indexOf('['), b = text.lastIndexOf(']');
  if (a >= 0 && b > a) return JSON.parse(text.slice(a, b + 1));
  const c = text.indexOf('{'), d = text.lastIndexOf('}');
  if (c >= 0 && d > c) return JSON.parse(text.slice(c, d + 1));
  throw new Error('no JSON');
}

const cleanName = (v: unknown, i: number): string => {
  const n = typeof v === 'string' ? v.toLowerCase().replace(/[^a-z0-9]/g, '') : '';
  return /^[a-z]/.test(n) ? n.slice(0, 24) : `sprite${i + 1}`;
};

/** A look as a model may write it: "alien:color=red" without "sprite:" is a preset look. */
export function normalizeLook(text: string): string {
  const t = text.trim();
  if (/^(sprite|pixels)\s*:/i.test(t)) return t;
  return presetOf(t.split(/[:,;]/)[0]) ? `sprite:${t}` : t;
}

/** The sprites of a reply, each look checked by the parser; problems are what the repair round is told. */
export function parseSpriteReply(reply: string): SpriteReply {
  let json: unknown;
  try { json = jsonOf(reply); } catch {
    return { sprites: [], problems: ['The answer was not a JSON array. Answer with only [{"name": "...", "look": "sprite:..."}].'] };
  }
  const obj = json && typeof json === 'object' && !Array.isArray(json) ? json as Record<string, unknown> : null;
  const inner = obj ? Object.values(obj).find(Array.isArray) : undefined;
  const list = Array.isArray(json) ? json : inner ?? [json];
  const sprites: SpriteIdea[] = [], problems: string[] = [];
  const used = new Set<string>();
  list.forEach((item, i) => {
    const o = (item && typeof item === 'object' ? item : { look: item }) as { name?: unknown; look?: unknown; recipe?: unknown };
    const raw = typeof o.look === 'string' ? o.look : typeof o.recipe === 'string' ? o.recipe : '';
    if (!raw.trim()) { problems.push(`Item ${i + 1} has no "look" string.`); return; }
    let look = normalizeLook(raw);
    let r = parseSprite(look);
    if (!r.spec) { problems.push(`"${raw.trim()}": ${r.errors[0]}`); return; }
    // rows of different lengths are drawn padded: give the look with the padding, so it is clean when used
    if (r.spec.kind === 'pixels' && r.warnings.length) {
      const m = readPixels(look);
      if (m) { look = writePixels(m); r = parseSprite(look); }
    }
    let name = cleanName(o.name, i);
    for (let k = 2; used.has(name); k++) name = `${cleanName(o.name, i)}${k}`;
    used.add(name);
    sprites.push({ name, look, warnings: r.warnings });
  });
  if (!sprites.length && !problems.length) problems.push('The answer had no sprites.');
  return { sprites, problems };
}

/** The repair round: the conversation so far, the reply, and what was wrong with it. */
export function repairSpriteRequest(first: TextMessage[], reply: string, problems: string[]): TextMessage[] {
  return [...first, { role: 'assistant', content: stripThinking(reply) },
    { role: 'user', content: `Fix these and answer with the whole JSON array again:\n${problems.map(p => `- ${p}`).join('\n')}` }];
}
