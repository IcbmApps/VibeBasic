import { expect, test } from 'vitest';
import { buildSpriteRequest, normalizeLook, parseSpriteReply, repairSpriteRequest, SPRITE_EFFORT } from '../../src/ai/spritePrompt';

test('the request lists presets and settings, and asks for the description', () => {
  const r = buildSpriteRequest('a small purple bat', 3);
  expect(r[0].content).toContain('bat (');
  expect(r[0].content).toContain('seed (');
  expect(r[1].content).toBe('Make 3 variants of this sprite: a small purple bat.');
  expect(r[0].content.length).toBeLessThan(6000);   // fits a small local model's context
});

test('a reply in a fence, with thinking, names cleaned and made unique', () => {
  const reply = '<think>hmm</think>Here:\n```json\n[{"name":"Purple Bat!","look":"sprite:bat:color=purple"},{"name":"purple bat","look":"bat:color=indigo,seed=4"},{"look":"pixels:.r.|rrr"}]\n```';
  expect(parseSpriteReply(reply)).toEqual({ sprites: [
    { name: 'purplebat', look: 'sprite:bat:color=purple', warnings: [] },
    { name: 'purplebat2', look: 'sprite:bat:color=indigo,seed=4', warnings: [] },
    { name: 'sprite3', look: 'pixels:.r.|rrr:shade=0.5,clean=true', warnings: [] },
  ], problems: [] });
  expect(parseSpriteReply('{"sprites":[{"name":"a","recipe":"sprite:coin"}]}').sprites.map(s => s.look)).toEqual(['sprite:coin']);
});

test('wrong looks become problems for the repair round', () => {
  const r = parseSpriteReply('[{"name":"x","look":"sprite:batt"},{"name":"y"}]');
  expect(r.sprites).toEqual([]);
  expect(r.problems).toEqual(['"sprite:batt": Unknown sprite preset "batt". Did you mean "bat"?', 'Item 2 has no "look" string.']);
  expect(parseSpriteReply('no idea').problems[0]).toMatch(/not a JSON array/);
  const first = buildSpriteRequest('a bat');
  const repair = repairSpriteRequest(first, '<think>x</think>[]', r.problems);
  expect(repair.slice(0, 2)).toEqual(first);
  expect(repair[2]).toEqual({ role: 'assistant', content: '[]' });
  expect(repair[3].content).toContain('- "sprite:batt": Unknown sprite preset');
});

test('a pixels look with rows of different lengths comes back padded, so the code gets a clean look', () => {
  const r = parseSpriteReply('[{"name":"pig","look":"pixels:.p..|pppp.|.pp.:p=pink"}]');
  expect(r.sprites).toEqual([{ name: 'pig', look: 'pixels:.p...|pppp.|.pp..:p=pink,shade=0.5,clean=true', warnings: [] }]);
});

test('normalizeLook adds sprite: only before a preset', () => {
  expect(normalizeLook(' alien:color=red ')).toBe('sprite:alien:color=red');
  expect(normalizeLook('Pixels:rr')).toBe('Pixels:rr');
  expect(normalizeLook('banana:color=red')).toBe('banana:color=red');
});

test('a view and an Effort add their lines to the request; Normal and Any add none', () => {
  expect(buildSpriteRequest('a car', 3, { view: 'any', effort: 'normal' })[1].content).toBe('Make 3 variants of this sprite: a car.');
  const top = buildSpriteRequest('a car.', 4, { view: 'topdown', effort: 'max' })[1].content;
  expect(top.split('\n')[0]).toBe('Make 4 variants of this sprite: a car.');
  expect(top).toMatch(/straight ABOVE/);
  expect(top).toMatch(/16 to 24 rows/);
  expect(buildSpriteRequest('a cat', 3, { view: 'side' })[1].content).toMatch(/SIDE \(a platformer\)/);
  expect(SPRITE_EFFORT.thorough).toMatchObject({ thinking: 'medium', maxTokens: 32768, variants: 4 });
  expect(SPRITE_EFFORT.normal.thinking).toBeUndefined();
});

test('every preset a view names is a real preset', async () => {
  const { VIEW_TEXT } = await import('../../src/ai/spritePrompt');
  const { PRESETS } = await import('../../src/sprite/presets');
  const groups = new Set(['the', 'characters', 'and', 'person', 'items', 'coin', 'gem', 'heart', 'star', 'key', 'potion']);
  for (const text of Object.values(VIEW_TEXT).filter(Boolean)) {
    const list = /Presets that fit: ([^.]+)\./.exec(text)![1];
    for (const w of list.replace(/[(),]/g, ' ').split(/\s+/).filter(Boolean)) if (!groups.has(w)) expect(PRESETS[w], w).toBeDefined();
    for (const w of groups) if (!['the', 'characters', 'and', 'items'].includes(w)) expect(PRESETS[w], w).toBeDefined();
  }
});
