// A short note at the bottom right of the window that goes away by itself (or on a click): for news that needs no answer.
import { h } from './dom';

export function showNotice(doc: Document, text: string, ms = 10000): HTMLElement {
  const el = h('div', { class: 'notice98', role: 'status', title: 'Click to close' }, text);
  el.style.cssText = 'position:fixed;right:12px;bottom:12px;max-width:420px;z-index:100000;padding:8px 10px;background:#ffffe1;'
    + 'color:#000;border:1px solid #000;box-shadow:2px 2px 0 rgba(0,0,0,.4);font:12px "MS Sans Serif",Tahoma,sans-serif;cursor:default';
  el.addEventListener('click', () => el.remove());
  doc.body.appendChild(el);
  setTimeout(() => el.remove(), ms);
  return el;
}
