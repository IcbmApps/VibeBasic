// @vitest-environment jsdom
import { afterEach, expect, test } from 'vitest';
import { createAiAnimation } from '../../src/ai/aiAnimation';
import { fitGames, openGame } from '../../src/ai/aiGames';

afterEach(() => { document.body.replaceChildren(); });

const click = (el: Element) => el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 }));
const item = (a: { el: HTMLElement }, path: string) => a.el.querySelector(`[data-ai-item="${path}"]`)!;
const openGames = (a: { el: HTMLElement }) => {
  click(a.el.querySelector('[data-ai-start]')!);
  click(item(a, '0')); click(item(a, '0.0')); click(item(a, '0.0.0'));   // Programs, Accessories, Games
};
/** A desktop layer as the animation makes it. */
const deskOf = (w: number, h: number) => {
  const desk = document.createElement('div');
  Object.assign(desk.style, { width: `${w}px`, height: `${h}px` });
  document.body.appendChild(desk);
  return desk;
};

test('Games lists Pinball; Minesweeper and Pinball open on the desktop inside the scene, under the Start menu', () => {
  const a = createAiAnimation(document);
  document.body.appendChild(a.el);
  openGames(a);
  expect(a.el.querySelectorAll('[data-ai-item^="0.0.0."]').length).toBe(5);
  expect(a.el.textContent).toContain('Pinball');
  click(item(a, '0.0.0.2'));    // Minesweeper
  const desk = a.el.querySelector('.ai-desk')!;
  expect(desk.querySelectorAll('.ai-game[data-ai-game="Minesweeper"]').length).toBe(1);
  expect(a.el.querySelector('[data-ai-menu]')).toBeNull();   // the menu closed
  openGames(a);
  // the menus are drawn over the desktop, so they stay usable with a game open
  const menus = a.el.querySelector('.ai-menus')!.closest('svg')!;
  expect(desk.compareDocumentPosition(menus) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  click(item(a, '0.0.0.3'));    // Pinball
  expect(desk.querySelectorAll('.ai-game').length).toBe(2);
  a.dispose();
});

test('Minesweeper sits at the right of the desktop at its own size; Pinball fills the desktop and follows its size', () => {
  const desk = deskOf(325, 246);
  const ms = openGame(document, 'Minesweeper', desk);
  expect(parseFloat(ms.style.left) + parseFloat(ms.style.width)).toBeLessThanOrEqual(325);
  expect(parseFloat(ms.style.top) + parseFloat(ms.style.height)).toBeLessThanOrEqual(246);
  const pin = openGame(document, 'Pinball', desk);
  expect([pin.style.width, pin.style.height]).toEqual(['325px', '246px']);
  desk.style.height = '300px';
  fitGames(desk);
  expect(pin.style.height).toBe('300px');
  expect(pin.querySelector('canvas')!.getAttribute('aria-label')).toContain('Score: 0, ball 1 of 3');
});

test('a game window keeps Enter and Esc from the dialog, Esc closes it, and opening it again brings back the same window', () => {
  const desk = deskOf(325, 246);
  let reached = 0;
  document.body.addEventListener('keydown', e => { if (!e.defaultPrevented) reached++; });
  const win = openGame(document, 'Minesweeper', desk);
  expect(openGame(document, 'Minesweeper', desk)).toBe(win);
  win.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
  win.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  expect(reached).toBe(0);
  expect(win.isConnected).toBe(false);
});
