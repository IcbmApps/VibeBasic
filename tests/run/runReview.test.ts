// @vitest-environment jsdom
import { describe, expect, test } from 'vitest';
import { VBRuntimeError } from '../../src/lang/errors';
import type { PropValue } from '../../src/model/types';
import { GameControl, type GameHost } from '../../src/run/objects/gameControl';
import { Game3DControl } from '../../src/run/objects/game3dControl';

/** A host whose scheduler counts the ticks still waiting (scheduled and not cancelled). */
function host(onTick: (g: { call(name: string, args: []): unknown }) => void) {
  let pending = 0;
  const p: Record<string, PropValue> = { Running: true, FrameRate: 60 };
  let g: { call(name: string, args: []): unknown } | null = null;
  const h: GameHost = {
    props: p, name: 'G',
    raise: async event => { if (event === 'Tick') onTick(g!); },
    send: () => {},
    openMedia: () => Promise.reject(new VBRuntimeError(53)),
    loadPicture: async () => { throw new VBRuntimeError(53); },
    resolveAsset: () => null,
    imageSize: async () => [32, 32],
    sizePx: () => ({ w: 320, h: 240 }),
    now: () => 1000,
    schedule: () => { pending++; let live = true; return () => { if (live) { live = false; pending--; } }; },
  };
  return { h, setG: (x: typeof g) => { g = x; }, pending: () => pending };
}

describe('game loops keep one tick chain', () => {
  for (const [label, Ctor] of [['GameView', GameControl], ['Game3DView', Game3DControl]] as const) {
    test(`${label}: Stop then Start inside Tick leaves one scheduled tick`, async () => {
      let restart = true;
      const x = host(g => { if (restart) { restart = false; g.call('stop', []); g.call('start', []); } });
      const g = new Ctor(x.h);
      x.setG(g);
      g.start();
      await g.tick();
      expect(x.pending()).toBe(1);
      g.dispose();
    });
  }
});
