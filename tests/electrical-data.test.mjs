import assert from 'node:assert/strict';
import { test } from 'node:test';
import { families } from '../families.js';
import { ratingsFor } from '../electrical-data.js';

// Non-empty, unambiguous VA cells in order of printed page.
const counts = {
  LC: [34, 40, 61, 112, 51, 94, 117, 140],
  LK: [22, 31, 47, 13, 35, 64, 66, 27, 22, 67, 124, 67, 22, 124],
  LSY: [74, 78, 75, 75, 74, 75, 68, 73, 60, 35, 61, 73, 72, 72, 72, 61, 77, 72, 72, 71, 72],
};

test('all 43 LC, LK and LSY models have unique rated combinations', () => {
  let total = 0;
  for (const [series, expected] of Object.entries(counts)) {
    const models = families.filter(f => f.series === series).sort((a, b) => a.page - b.page);
    assert.equal(models.length, expected.length);
    for (const [i, { id }] of models.entries()) {
      const ratings = ratingsFor(id);
      assert.equal(ratings.length, expected[i], id);
      const seen = new Set();
      for (const { primary, secondary, usage, grade, va } of ratings) {
        assert.ok(Number.isInteger(primary) && primary > 0);
        assert.ok(secondary === 5 || secondary === 1);
        assert.ok(['测量', '保护', '双绕组'].includes(usage));
        assert.equal(typeof grade, 'string');
        assert.ok(['0.2S', '0.2', '0.5', '1', '3', '10P5', '10P10', '10P15', '10P20'].includes(grade));
        if (usage !== '双绕组') assert.equal(grade.includes('P'), usage === '保护');
        assert.ok(Number.isFinite(va) && va > 0);
        const key = [primary, secondary, usage, grade].join('/');
        assert.equal(seen.has(key), false, id + ' ' + key);
        seen.add(key);
        total++;
      }
    }
  }
  assert.equal(total, 2842);
  assert.deepEqual(ratingsFor('BH8-0.66/100'), []);
  assert.deepEqual(ratingsFor('unknown'), []);
});

function row(id, primary, secondary) {
  return ratingsFor(id).filter(r => r.primary === primary && r.secondary === secondary)
    .map(r => [r.usage, r.grade, r.va]);
}

test('manual p.86 LSY18 200/5 row preserves all three purposes and blank grades', () => {
  const id = 'LSY18-10/150';
  assert.deepEqual(row(id, 200, 5), [
    ['测量', '0.2S', 2.5], ['测量', '0.2', 2.5], ['测量', '0.5', 2.5],
    ['保护', '10P10', 1.5], ['双绕组', '0.5', 2.5], ['双绕组', '10P10', 2.5],
  ]);
  assert.deepEqual(row(id, 50, 5), []);
  assert.deepEqual(row(id, 75, 5), []);
});

test('grades follow each printed header, including reversed dual-winding columns', () => {
  assert.deepEqual(row('LC1-10', 200, 5), [['测量', '0.5', 2.5], ['保护', '10P10', 1.5]]);
  assert.deepEqual(row('LC6-10', 100, 5).slice(-2), [['双绕组', '10P10', 2.5], ['双绕组', '10P5', 5]]);
  assert.deepEqual(row('LC8-10', 600, 1).slice(-2), [['双绕组', '10P15', 20], ['双绕组', '10P10', 10]]);
  assert.deepEqual(row('LK1-10', 500, 1), [['测量', '0.5', 2.5], ['测量', '1', 3.75], ['测量', '3', 5]]);
  assert.deepEqual(row('LK10-10', 100, 1).slice(-2), [['双绕组', '1', 1], ['双绕组', '10P10', 0.5]]);
  assert.deepEqual(row('LSY2-10/107', 600, 5).slice(-2), [['双绕组', '0.5', 2.5], ['双绕组', '10P10', 2.5]]);
});

test('omit conflicting 200/1 rows on pp.77 and 79 without inventing 300/1', () => {
  for (const id of ['LSY9-10/107', 'LSY11-10/110']) {
    assert.deepEqual(row(id, 200, 1), []);
    assert.deepEqual(row(id, 300, 1), []);
    assert.ok(row(id, 200, 5).length);
    assert.ok(row(id, 300, 5).length);
  }
});
