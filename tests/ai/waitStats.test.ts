import { expect, test } from 'vitest';
import { hostKind, hostLabel, pingOnce, STATS_ROWS, statsPanel, StreamStats } from '../../src/ai/waitStats';

test('hostKind tells this PC, the LAN and the internet apart', () => {
  expect(hostKind('http://localhost:11434/v1')).toBe('this PC');
  expect(hostKind('http://127.0.0.1:8000/v1')).toBe('this PC');
  expect(hostKind('http://192.168.1.50:8000/v1')).toBe('LAN');
  expect(hostKind('http://10.0.0.7/v1')).toBe('LAN');
  expect(hostKind('http://172.20.1.1/v1')).toBe('LAN');
  expect(hostKind('http://aipc.local:8000/v1')).toBe('LAN');
  expect(hostKind('http://aipc:8000/v1')).toBe('LAN');
  expect(hostKind('https://api.openai.com/v1')).toBe('internet');
  expect(hostKind('http://172.40.1.1/v1')).toBe('internet');
  expect(hostLabel('http://192.168.1.50:8000/v1')).toBe('192.168.1.50:8000');
});

test('StreamStats: phase, first token, speed and tokens; exact counts once the server sends them', () => {
  const s = new StreamStats(0);
  const info = { baseUrl: 'http://192.168.1.50:8000/v1', maxTokens: 1000 };
  expect(Object.fromEntries(s.lines(1000, info))).toMatchObject({ 'Now:': 'Waiting for the first token', 'Speed:': '-', 'Server:': '192.168.1.50:8000 (LAN)' });
  s.add('reasoning', 2000);
  for (let i = 0; i < 49; i++) s.add('reasoning', 2500);
  for (let i = 0; i < 50; i++) s.add('content', 3000);
  const live = Object.fromEntries(s.lines(4000, info, 2.4));
  expect(live['Now:']).toBe('Writing the answer');
  expect(live['Time:']).toBe('4.0 s (first token after 2.0 s)');
  expect(live['Speed:']).toBe('≈ 49.5 tokens/s');
  expect(live['Tokens:']).toBe('≈ 50 thinking, 50 answer');
  expect(live['Budget:']).toBe('10 % of 1,000 used');
  expect(live['Server:']).toBe('192.168.1.50:8000 (LAN) · ping 2 ms');
  s.usage = { promptTokens: 1200, completionTokens: 120, cachedTokens: 800, reasoningTokens: 60 };
  const done = Object.fromEntries(s.lines(4000, info));
  expect(done['Tokens:']).toBe('120 (60 thinking)');
  expect(done['Speed:']).toBe('120.0 tokens/s');   // from the first token (2 s) to the last (3 s)
  expect(done['Prompt:']).toBe('1,200 tokens (800 cached)');
});

test('StreamStats: the speed is of the last seconds, and a pause shows as waiting instead of a sinking speed', () => {
  const s = new StreamStats(0);
  for (let t = 1000; t <= 20_000; t += 10) s.add('reasoning', t);   // 100 tokens/s for 19 s
  expect(Object.fromEntries(s.lines(20_000))['Speed:']).toBe('≈ 100.0 tokens/s');
  const paused = Object.fromEntries(s.lines(60_000));
  expect(paused['Speed:']).toBe('-');
  expect(paused['Now:']).toBe('Waiting for the server (no tokens for 40 s)');
  for (let t = 60_000; t <= 62_000; t += 20) s.add('reasoning', t);   // 50 tokens/s again
  expect(Object.fromEntries(s.lines(62_000))['Speed:']).toBe('≈ 50.0 tokens/s');
});

test('pingOnce measures one round trip per key, and a failed probe gives null', async () => {
  let calls = 0;
  const probe = async () => { calls++; };
  expect(typeof await pingOnce('a', probe)).toBe('number');
  await pingOnce('a', probe);
  expect(calls).toBe(1);
  expect(await pingOnce('b', () => Promise.reject(new Error('down')))).toBeNull();
  expect(await pingOnce('c', () => { throw new Error('no such method'); })).toBeNull();
});

// The panel is as tall as STATS_ROWS from the start: rows that came later made it, the animation beside it and the dialog grow
test('the panel has room for every row it can show, and keeps one height while rows come and go', () => {
  const s = new StreamStats(0);
  s.add('content', 1000);
  s.usage = { promptTokens: 1200, completionTokens: 300, reasoningTokens: 100, cachedTokens: 0 };
  s.request = { model: 'm', attempt: 2, promptChars: 4000, contextTokens: 8192, thinkingBudget: 5000 };
  const all = s.lines(5000, { baseUrl: 'http://192.168.1.50:8000/v1', maxTokens: 1000 }, 3, { sofar: '12 lines', at: 'code' },
    { totalMs: 60_000, load: { running: 1, waiting: 0 } });
  expect(all).toHaveLength(STATS_ROWS);
  const panel = statsPanel();
  const height = panel.el.style.height;
  expect(height).toMatch(/^\d+px$/);
  expect(parseInt(height, 10)).toBeGreaterThanOrEqual(STATS_ROWS * 13);
  panel.update(all.slice(0, 4));
  panel.update(all);
  expect(panel.el.style.height).toBe(height);
});

test('StreamStats counts tokens from the characters when a piece holds several (radiance sends about three a piece)', () => {
  const s = new StreamStats(0);
  for (let t = 1000; t <= 2000; t += 10) s.add('reasoning', t, 'abcdefghijkl');   // 101 pieces of 12 characters
  expect(s.thinking).toBe(303);
  const one = new StreamStats(0);
  one.add('content', 1000, 'a');   // a short piece is still one token
  expect(one.answer).toBe(1);
});

test('StreamStats shows the request, the whole time, the thinking budget, the context and the server load', () => {
  const s = new StreamStats(10_000);
  s.request = { model: 'qwen', effort: 'Maximum', level: 'xhigh', attempt: 2, why: 'after a loop', answerOf: [2, 3], promptChars: 80_000, contextTokens: 262_144, thinkingBudget: 100_000 };
  for (let t = 11_000; t <= 12_000; t += 10) s.add('reasoning', t, 'abcd');
  const rows = Object.fromEntries(s.lines(12_000, { baseUrl: 'http://192.168.1.50:8000/v1' }, null, null, { totalMs: 95_000, load: { running: 1, waiting: 2, kvCache: 0.5 } }));
  expect(rows['Total:']).toBe('95 s since the first request');
  expect(rows['Thinking:']).toBe('0.1 % of the 100k budget');
  expect(rows['Prompt:']).toBe('≈ 20,000 tokens');
  expect(rows['Context:']).toBe('≈ 20k of 262k (7.7 %)');
  expect(rows['Model:']).toBe('qwen · Maximum · thinking xhigh');
  expect(rows['Request:']).toBe('answer 2 of 3 · attempt 2 · after a loop');
  expect(rows['Load:']).toBe('1 running, 2 waiting · cache 50 %');
  expect(Object.keys(rows)).not.toContain('Answer:');
});
