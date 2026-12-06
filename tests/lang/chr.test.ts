import { expect, test } from 'vitest';
import { chr1252 } from '../../src/lang/builtins/strings';
import { VBRuntimeError } from '../../src/lang/errors';

const err = (n: number) => { try { chr1252(n); return null; } catch (e) { return e as VBRuntimeError; } };

test('Chr above 255 is error 5 that names ChrW (a model draws a heart with Chr(10084))', () => {
  expect(chr1252(65)).toBe('A');
  expect(err(10084)).toBeInstanceOf(VBRuntimeError);
  expect([err(10084)!.number, err(10084)!.message]).toEqual([5, 'Invalid procedure call or argument: Chr takes a character code from 0 to 255; use ChrW(10084) for the character 10084']);
  expect(err(-1)!.message).toBe('Invalid procedure call or argument: Chr takes a character code from 0 to 255');
});
