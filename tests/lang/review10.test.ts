// Regressions of the tenth review round (dates past VB's range, `^` types, Collection indexes).

import { Program } from '../../src/lang/interp/program';
import { TestHost } from './testHost';

async function run(body: string) {
  const host = new TestHost();
  const src = `Sub Main()\n${body}\nEnd Sub\n`;
  const prog = new Program([{ name: 'Module1', kind: 'module', source: src }], host, { locale: 'en-US' });
  await prog.runEvent('Module1', 'Main');
  return host.lines();
}

test('DateAdd past 12/31/9999 or before 1/1/100 is error 5', async () => {
  expect(await run(`On Error Resume Next
Debug.Print DateAdd("d", 1, #12/30/9999#)
Debug.Print DateAdd("d", 1, #12/31/9999#)
Debug.Print Err.Number
Err.Clear
Debug.Print DateAdd("n", -1, #1/1/100#)
Debug.Print Err.Number
Debug.Print IsNull(DateAdd("d", 1, Null))`)).toEqual(['12/31/9999', ' 5 ', ' 5 ', 'True']);
});

test('Date arithmetic past VB\'s dates is Overflow', async () => {
  expect(await run(`Dim d As Date
On Error Resume Next
d = #12/31/9999#
d = d + 1
Debug.Print Err.Number; d
Err.Clear
Debug.Print #1/1/100# - 1
Debug.Print Err.Number`)).toEqual([' 6 12/31/9999', ' 6 ']);
});

test('^ is a Double for TypeName whatever its operands (Decimal, Variant)', async () => {
  expect(await run(`Dim v
v = 2
Debug.Print TypeName(CDec(2) ^ 2); " "; TypeName(v ^ 2); " "; VarType(v ^ 2)`)).toEqual(['Double Double  5 ']);
});

test('a Collection index rounds like VB (banker\'s rounding)', async () => {
  expect(await run(`Dim c As New Collection
c.Add "a": c.Add "b"
Debug.Print c(2.5); c(1.5)`)).toEqual(['bb']);
});
