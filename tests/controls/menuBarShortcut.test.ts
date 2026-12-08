// @vitest-environment jsdom
// A menu item whose items are all hidden is a command: its Shortcut key works, as drawing and clicking treat it.
import { expect, test } from 'vitest';
import { createMenuBar } from '../../src/controls/menuBar';
import { newControl, newForm } from '../../src/model/controls';
import type { ControlDef, PropValue } from '../../src/model/types';

test('the Shortcut of an item whose children are all hidden chooses it', async () => {
  const f = newForm('Form1', '');
  const menu = (name: string, caption: string, parent: ControlDef | null, props: Record<string, PropValue> = {}): ControlDef => {
    const c = newControl(f, 'Menu', { left: 0, top: 0 }, parent?.id ?? null);
    c.name = name;
    Object.assign(c.props, { Caption: caption, ...props });
    return c;
  };
  const file = menu('mnuFile', '&File', null);
  const open = menu('mnuOpen', '&Open', file, { Shortcut: 15 });   // Ctrl+O
  const hidden = menu('mnuSub', 'Sub', open, { Visible: false });
  const chosen: string[] = [];
  const bar = createMenuBar(document, 'run', { choose: id => chosen.push(id) });
  bar.set([file, open, hidden]);
  const took = bar.keyDown(new KeyboardEvent('keydown', { key: 'o', code: 'KeyO', ctrlKey: true, metaKey: true }));
  await new Promise(r => setTimeout(r, 0));
  expect(took).toBe(true);
  expect(chosen).toEqual([open.id]);
  bar.dispose();
});
