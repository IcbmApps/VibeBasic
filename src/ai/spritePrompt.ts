// The sprite designer's "Describe with AI": a small request that turns a description ("a small purple bat with big eyes") into a few
// sprite looks to choose from. Short enough for a local model with a 4k context: the system prompt is the recipe language only, and
// the answer is a little JSON array. A wrong look gets one repair round with the parser's messages (repairSpriteRequest).
import { PRESET_KEYS, parseSprite } from '../sprite/recipe';
import { PRESETS, presetOf } from '../sprite/presets';
import { GRID_TEXT, PARTS_TEXT } from './spriteText';
import { readPixels, writePixels } from '../sprite/pixelEdit';
import { stripThinking } from './clean';
import type { EffortLevel, TextMessage, Thinking } from './types';

export const SPRITE_VARIANTS = 3;

/** How the game is seen: the AI draws (or picks presets) for that camera. 'any' says nothing about it. */
export type SpriteView = 'any' | 'side' | 'topdown' | 'front';
export const SPRITE_VIEWS: SpriteView[] = ['any', 'side', 'topdown', 'front'];
export const SPRITE_VIEW_LABELS: Record<SpriteView, string> = { any: 'Any', side: 'Side view', topdown: 'Top-down', front: 'Front view' };
export const SPRITE_VIEW_HINTS: Record<SpriteView, string> = {
  any: 'The AI picks the angle that suits the sprite.',
  side: 'A platformer or side-scroller: seen from the side, facing right, standing on the ground.',
  topdown: 'Seen from straight above, pointing up (the game turns it): shooters, racing, top-down RPGs.',
  front: 'Facing the viewer: menus, card and puzzle games, portraits.',
};
// what each view tells the AI; the presets' own angles are in their "about" text (presets.ts)
export const VIEW_TEXT: Record<SpriteView, string> = {
  any: '',
  side: 'The game is seen from the SIDE (a platformer): draw each sprite in side view, facing right, standing on the bottom row.'
    + ' Presets that fit: animal, fish, car, ufo, rocket, bat, ghost, slime, the characters and person, the items, tree, rock, crate, cloud, brick, grass.'
    + ' ship and bullet are seen from above: for a side-view vehicle or shot, draw a grid instead.',
  topdown: 'The game is seen from straight ABOVE (top-down): draw each sprite as seen from above, pointing UP (the game turns it).'
    + ' Presets that fit: ship, bullet, the items (coin, gem, heart, star, key, potion), rock, crate, slime, explosion, spark.'
    + ' animal, fish, car and the characters are seen from the side or front: for those draw a grid seen from above instead'
    + ' (a person is a head with shoulders and arms, a car is a roof with windows and four wheels at the corners, an animal is its back and head).',
  front: 'Draw each sprite seen from the FRONT, facing the viewer. Presets that fit: the characters and person, the items, robot, ghost, slime, alien.'
    + ' animal, fish and car are seen from the side: for a front view, draw a grid instead.',
};

/** What an Effort level changes about the request: thinking, budget, how many ideas, and how much drawing is asked for. */
export interface SpriteEffort { thinking?: Thinking; maxTokens: number; variants: number; text: string }
export const SPRITE_EFFORT: Record<EffortLevel, SpriteEffort> = {
  quick: { maxTokens: 8192, variants: 3,
    text: 'Be quick: use a preset (change its colours, seed and size); draw a grid only when nothing at all is close.' },
  normal: { maxTokens: 16384, variants: 3, text: '' },
  thorough: { thinking: 'medium', maxTokens: 32768, variants: 4,
    text: 'Take care with the design. When a preset is only roughly right, draw a grid instead; for this request a grid may have 14 to 20 rows of'
      + ' 8 to 12 letters (each row the same length), with a darker colour for shadows, a lighter one for highlights and clear eyes and details;'
      + ' give it size=2 so it is not too big in the game.' },
  max: { thinking: 'high', maxTokens: 65536, variants: 4,
    text: 'Make it as good as you can: draw a detailed grid for each variant (a preset only when it matches exactly); for this request a grid'
      + ' may have 16 to 24 rows of 10 to 14 letters, with 4 to 6 colours for shadows, highlights and details, and size=2.'
      + ' Before you answer, count the letters of every row: all rows must be the same length.' },
};
export const SPRITE_EFFORT_HINTS: Record<EffortLevel, string> = {
  quick: 'Presets only, so the AI hardly needs to think: the fastest.',
  normal: 'Presets where they fit, a simple grid otherwise.',
  thorough: 'Thinks more and draws bigger grids with shading. Slower.',
  max: 'Thinks the most and draws large detailed grids. The slowest.',
};

const SYSTEM = [
  'You design small pixel-art sprites for a 2D game. Each sprite is a look: "sprite:" and a preset, then optionally a colon and settings separated by commas.',
  `Presets: ${Object.entries(PRESETS).map(([n, p]) => `${n} (${p.about})`).join(', ')}.`,
  `Settings: ${PRESET_KEYS.map(k => `${k.key} (${k.help})`).join(', ')}. Colours are CSS names such as "purple" or "#rrggbb".`,
  'Examples: "sprite:bat:color=purple", "sprite:alien:color=orange,seed=7", "sprite:knight:color=navy,color2=gold", "sprite:tree:seed=3,size=4".',
  'Use a preset whenever one is close: change its colours, seed and size. For any animal or person, use animal or person and name its parts:',
  PARTS_TEXT,
  GRID_TEXT,
  'Answer with ONLY a JSON array, no prose: [{"name": "bat", "look": "sprite:bat:color=purple"}].',
  'name: one short lower-case word (letters and digits). Make each variant clearly different.',
].join('\n');

/** The request for `count` variants of the sprite `description`; a view and an Effort add a line each to the user's message. */
export function buildSpriteRequest(description: string, count = SPRITE_VARIANTS, o: { view?: SpriteView; effort?: EffortLevel } = {}): TextMessage[] {
  const lines = [`Make ${count} variants of this sprite: ${description.trim().replace(/\.+$/, '')}.`,
    VIEW_TEXT[o.view ?? 'any'], SPRITE_EFFORT[o.effort ?? 'normal'].text].filter(Boolean);
  return [{ role: 'system', content: SYSTEM }, { role: 'user', content: lines.join('\n') }];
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
    // a grid is given in full (rows of different lengths padded, a mirrored half written out), shaded and cleaned unless it says
    if (r.spec.kind === 'pixels') {
      const m = readPixels(look);
      if (m) {
        if (!/(^|[,:;])\s*(shade|shading)\s*=/i.test(look)) m.shade = 0.5;
        m.clean = true;
        look = writePixels(m); r = parseSprite(look);
      }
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
