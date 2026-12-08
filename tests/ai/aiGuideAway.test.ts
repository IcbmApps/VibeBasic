// Away from home: the same server over Tailscale, saved as a second preset so the fallback finds it.
import { expect, test } from 'vitest';
import { findTwin, isTailscaleHost, twinPresets } from '../../src/ai/aiGuideAway';
import { defaultAiSettings } from '../../src/ai/settings';

const server = (host: string, port: number, models: string[]) =>
  ({ host, port, baseUrl: `http://${host}:${port}/v1`, kind: 'vLLM', models, latencyMs: 9, requiresKey: false });

test('isTailscaleHost knows 100.64.0.0/10', () => {
  expect(isTailscaleHost('100.64.0.1')).toBe(true);
  expect(isTailscaleHost('100.127.255.255')).toBe(true);
  expect(isTailscaleHost('100.128.0.1')).toBe(false);
  expect(isTailscaleHost('100.63.255.255')).toBe(false);
  expect(isTailscaleHost('192.168.1.184')).toBe(false);
  expect(isTailscaleHost('localhost')).toBe(false);
});

test('findTwin matches the model case-insensitively on the same port', () => {
  const twin = server('100.106.183.31', 8000, ['Qwen/Qwen4-35B-A3B']);
  expect(findTwin([server('192.168.1.5', 8000, ['qwen/qwen4-35b-a3b']), twin], 8000, 'qwen/qwen4-35b-a3b')).toBe(twin);
  expect(findTwin([twin], 11434, 'Qwen/Qwen4-35B-A3B')).toBeUndefined();
  expect(findTwin([twin], 8000, 'other')).toBeUndefined();
});

test('twinPresets names home and Tailscale', () => {
  const home = { ...defaultAiSettings(), baseUrl: 'http://192.168.1.184:8000/v1', model: 'qwen4' };
  const [a, b] = twinPresets(home, 'http://100.106.183.31:8000/v1');
  expect([a.name, a.baseUrl, b.name, b.baseUrl]).toEqual(['qwen4 (home)', home.baseUrl, 'qwen4 (Tailscale)', 'http://100.106.183.31:8000/v1']);
  expect(b.model).toBe('qwen4');
});
