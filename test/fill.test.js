import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// content/fill.js is a plain page script, so run it with a stand-in window.
const window = {};
vm.runInNewContext(readFileSync(new URL('../content/fill.js', import.meta.url), 'utf8'), { window });
const formats = () => window.__metaBulkFiller.formats;

const d = { y: 2027, m: 1, d: 3, h: 0, min: 5 };
const afternoon = { y: 2026, m: 12, d: 27, h: 13, min: 0 };

test('types the date in the order the date box asks for', () => {
  assert.equal(formats().dateText('dd/mm/yyyy', d), '03/01/2027');
  assert.equal(formats().dateText('mm/dd/yyyy', d), '01/03/2027');
});

test('recognises the row summary in every date and time style Meta uses', () => {
  const { shows } = formats();
  assert.ok(shows('Schedule\n3 Jan 2027, 00:05', d));
  assert.ok(shows('Schedule\n3 January 2027, 00:05', d));
  assert.ok(shows('Schedule\nJan 3, 2027, 12:05 AM', d));
  assert.ok(shows('Schedule\nDec 27, 2026 at 1:00\u202fPM', afternoon));
  assert.ok(shows('Schedule\nDec 27, 2026, 13:00', afternoon));
});

test('rejects a row with a different day, time, half of day or no schedule', () => {
  const { shows } = formats();
  assert.ok(!shows('Publish now', d));
  assert.ok(!shows('Schedule\n13 Jan 2027, 00:05', d));
  assert.ok(!shows('Schedule\nJan 3, 2027, 12:05 PM', d));
  assert.ok(!shows('Schedule\nDec 27, 2026, 1:00 AM', afternoon));
  assert.ok(!shows('Schedule\n27 Dec 2026, 01:00', afternoon));
});

test('works out the clock fields for 12-hour and 24-hour pop-ups', () => {
  const { clock } = formats();
  assert.deepEqual([...clock(d, true)].map((p) => [...p]), [['hours', 12], ['minutes', 5], ['meridiem', 0]]);
  assert.deepEqual([...clock(afternoon, true)].map((p) => [...p]), [['hours', 1], ['minutes', 0], ['meridiem', 1]]);
  assert.deepEqual([...clock(afternoon, false)].map((p) => [...p]), [['hours', 13], ['minutes', 0]]);
});
