// @vitest-environment jsdom
import { expect, test } from 'vitest';
import { showFontDialog } from '../../src/ide/propertyEditors';

test('OK in the Font dialog keeps an untouched fractional size and Strikethrough', async () => {
  const done = showFontDialog(document, { name: 'Arial', size: 8.25, bold: false, italic: false, underline: false, strikethrough: true });
  const ok = [...document.querySelectorAll<HTMLButtonElement>('.dlg98 button')].find(b => b.textContent === 'OK')!;
  ok.click();
  expect(await done).toEqual({ name: 'Arial', size: 8.25, bold: false, italic: false, underline: false, strikethrough: true });
});
