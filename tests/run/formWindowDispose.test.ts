// @vitest-environment jsdom
// A menu's Click still running when the form window goes away: whoever awaits the menu's opening must not hang.
import { expect, test, vi } from 'vitest';
import { newControl, newForm } from '../../src/model/controls';
import type { MenuBarHost } from '../../src/controls/menuBar';

let menuHost: MenuBarHost | undefined;
vi.mock('../../src/controls/render', async orig => {
  const real = await orig<typeof import('../../src/controls/render')>();
  return {
    ...real,
    renderFormSurface: (...a: Parameters<typeof real.renderFormSurface>) => {
      menuHost = (a[3] as { menu?: MenuBarHost } | undefined)?.menu;
      return real.renderFormSurface(...a);
    },
  };
});
const { mountFormWindow } = await import('../../src/run/formWindow');

test('dispose settles a menu Click the form window is still waiting for', async () => {
  const f = newForm('Form1', '');
  const m = newControl(f, 'Menu', { left: 0, top: 0 }, null);
  m.name = 'mnuFile'; m.props.Caption = '&File';
  f.controls.push(m);
  const root = document.body.appendChild(document.createElement('div'));
  const sent: unknown[] = [];
  const win = mountFormWindow(root, { key: 'f', form: f, assets: {}, handled: { [m.id]: ['Click'] }, mode: 'ide' }, x => sent.push(x));
  const p = menuHost!.beforeOpen!(m.id);
  expect(p).toBeInstanceOf(Promise);
  let done = false;
  void (p as Promise<void>).then(() => { done = true; });
  await Promise.resolve();
  expect(done).toBe(false);
  win.dispose();
  await new Promise(r => setTimeout(r, 0));
  expect(done).toBe(true);
});
