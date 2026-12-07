// Server fallback: a server that cannot be reached is replaced, for the session, by another preset with the same model.
import { expect, test, vi } from 'vitest';
import { withServerFallback } from '../../src/ai/serverFallback';

const LAN = 'http://192.168.1.184:8000/v1', TS = 'http://100.106.183.31:8000/v1', OTHER = 'http://10.0.0.9:8000/v1';
const presets = [
  { name: 'Home', baseUrl: LAN, model: 'qwen', apiKey: '' },
  { name: 'Other model', baseUrl: OTHER, model: 'llama', apiKey: '' },
  { name: 'Away', baseUrl: TS, model: 'Qwen', apiKey: 'k' },
];
function setup(down: string[], fail?: Error) {
  const calls: string[] = [];
  const aiChat = vi.fn(async (url: string, ..._r: unknown[]) => {
    calls.push(url);
    if (fail) throw fail;
    if (down.includes(url)) throw new Error(`Could not connect to ${url}: no answer within 10 seconds.`);
    return `from ${url}`;
  });
  const onSwitch = vi.fn();
  const b = withServerFallback({ aiChat, loadSettings: async () => ({ baseUrl: LAN, model: 'qwen', apiKey: '', presets }) } as any, onSwitch);
  const ask = (url = LAN, maxTokens = 8000) => b.aiChat(url, '', 'qwen', [{ role: 'user', content: 'q' }], undefined, { maxTokens });
  return { calls, aiChat, onSwitch, ask, down };
}

test('LAN down: the same model on the Away preset answers, the user is told once, and the session stays there', async () => {
  const s = setup([LAN]);
  expect(await s.ask()).toBe(`from ${TS}`);
  expect(s.calls).toEqual([LAN, TS]);
  expect(s.aiChat.mock.calls[1][1]).toBe('k');   // the preset's own key
  expect(s.onSwitch).toHaveBeenCalledWith(LAN, expect.objectContaining({ name: 'Away' }));
  expect(await s.ask()).toBe(`from ${TS}`);
  expect(s.calls).toEqual([LAN, TS, TS]);
  expect(s.onSwitch).toHaveBeenCalledOnce();
  // Away goes down later and Home is back: back home, quietly
  s.down.splice(0, 1, TS);
  expect(await s.ask()).toBe(`from ${LAN}`);
  expect(await s.ask()).toBe(`from ${LAN}`);
  expect(s.calls.slice(3)).toEqual([TS, LAN, LAN]);
});

test('probes, server errors and no other preset with the model: no switch', async () => {
  const p = setup([LAN]);
  await expect(p.ask(LAN, 1)).rejects.toThrow(/Could not connect/);
  expect(p.calls).toEqual([LAN]);
  const h = setup([], new Error('The AI server answered 500: boom'));
  await expect(h.ask()).rejects.toThrow(/500/);
  expect(h.calls).toEqual([LAN]);
  const n = setup([LAN, TS]);
  await expect(n.ask()).rejects.toThrow(`Could not connect to ${LAN}`);
  expect(n.calls).toEqual([LAN, TS]);
  expect(n.onSwitch).not.toHaveBeenCalled();
});
