import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRows, scheduleState, uaeToLocal } from '../lib/rows.js';
import { selectRange, nextUnfilled, describe, postKey } from '../lib/plan.js';

const now = new Date(2026, 11, 1, 23, 0);
const files = [{ name: 'a.png' }];
const rec = (date) => ({ date, text: `post ${date}`, imageName: 'a.png' });
const rows = buildRows(['30/11/2026 10:00', '10/12/2026 06:30', '30/12/2026 06:30', '02/01/2027 06:30', '12/12/2026 06:30'].map(rec), files, { now });

test('date limits', () => assert.deepEqual(rows.map((r) => r.state), ['past', 'ok', 'ok', 'far', 'ok']));
test('limit is adjustable', () => assert.equal(scheduleState(rows[3].date, now, 75), 'ok'));
test('range leaves out problem posts, either order', () => {
  for (const [a, b] of [[1, 4], [4, 1]]) assert.deepEqual(selectRange(rows, a, b), { picked: [2, 3], skipped: [1, 4] });
});
test('next unfilled skips filled and problem posts', () => assert.deepEqual(nextUnfilled(rows, new Set([postKey(rows[1])]), 2), [3, 5]));
test('post key ignores the time zone setting', () => {
  const [uae] = buildRows([rec('10/12/2026 06:30')], files, { now, zone: 'uae' });
  assert.equal(postKey(uae), postKey(buildRows([rec('10/12/2026 06:30')], files, { now })[0]));
});
test('UAE time converts to Pakistan time, across midnight too', () => {
  assert.deepEqual(uaeToLocal({ y: 2026, m: 12, d: 31, h: 23, min: 30 }), { y: 2027, m: 1, d: 1, h: 0, min: 30 });
});
test('number list is compact', () => assert.equal(describe([5, 1, 2, 3, 8, 9]), '1-3, 5, 8-9'));
