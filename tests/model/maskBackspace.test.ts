import { expect, test } from 'vitest';
import { backspace, parseMask } from '../../src/model/mask';

test('backspace with the caret past the mask empties the last entry', () => {
  const slots = parseMask('##');
  expect(backspace(slots, '12', '_', 5, 0)).toMatchObject({ text: '1_', caret: 1 });
});
