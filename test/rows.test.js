import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readXlsx } from '../lib/xlsx.js';
import { parseDate, matchImage, toRecords, buildRows } from '../lib/rows.js';

const at = (y, m, d, h, min) => ({ y, m, d, h, min });

test('text dates are day first', () => assert.deepEqual(parseDate('02/12/2026 06:30'), at(2026, 12, 2, 6, 30)));
test('impossible and incomplete dates are rejected', () => {
  for (const v of ['31/02/2026 10:00', '02/12/2026', 'soon', '', 0, '02/12/2026 24:00']) assert.equal(parseDate(v), null, String(v));
});
test('am/pm text', () => assert.deepEqual(parseDate('2/12/2026 12:05 AM'), at(2026, 12, 2, 0, 5)));
test('excel serial keeps wall-clock time', () => assert.deepEqual(parseDate(46356 + 23.5 / 24), at(2026, 11, 30, 23, 30)));

test('image matching', () => {
  const files = [{ name: 'A.png' }, { name: 'b.PNG' }, { name: 'c.png' }, { name: 'C.png' }];
  assert.equal(matchImage('A.png', files).file, files[0]);
  assert.equal(matchImage(' B.png ', files).file, files[1]);
  assert.equal(matchImage('c.png', files).file, files[2]);
  assert.match(matchImage('C.PNG', files).problem, /More than one/);
  assert.match(matchImage('z.png', files).problem, /not found/);
});

test('reads xlsx and flags rows', async () => {
  const b = readFileSync(new URL('./sample.xlsx', import.meta.url));
  const { rows, date1904 } = await readXlsx(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  const built = buildRows(toRecords(rows), [{ name: '1-Professional furniture movers in Dubai.png' }], { now: new Date(2026, 11, 1, 22, 35), date1904 });
  assert.equal(built.length, 2);
  assert.equal(built[0].text, 'Title 🚚\n\nA & B <tag>\n#Dubai');
  assert.deepEqual(built[0].date, at(2026, 11, 30, 23, 30));
  assert.equal(built[0].state, 'past');
  assert.ok(built[0].file);
  assert.equal(built[1].state, 'ok');
  assert.match(built[1].problems.join(), /not found/);
});

test('missing columns give a clear error', () => assert.throws(() => toRecords([['a', 'b']]), /columns/));
