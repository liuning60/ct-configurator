import assert from 'node:assert/strict';
import { families, defaults, validate, metrics } from '../families.js';

const LC6 = 'LC6-10';
const LC3 = 'LC3-10';
const BH8 = 'BH8-0.66/100';
const expected = [
  [LC6, 15, 'Ø45', '617.8', '2.16'],
  [LC3, 8, 'Ø50', '419.8', '1.47'],
  [BH8, 11, '102 × 32', '523.3', '1.83'],
];

for (const [id, count, opening, volume, weight] of expected) {
  const fields = families.find(f => f.id === id).fields;
  const p = defaults(id);
  assert.strictEqual(fields.length, count);
  const m = metrics(id, p);
  assert.strictEqual(m.opening, opening);
  assert.strictEqual(m.volume.toFixed(1), volume);
  assert.strictEqual(m.weight.toFixed(2), weight);
}

assert.equal(new Set(families.map(f => f.id)).size, families.length);
let fieldCount = 0;
for (const { id, fields } of families) {
  const p = defaults(id);
  assert.equal(Object.keys(p).length, fields.length, id);
  assert.deepEqual(validate(id, p), { errors: [], warnings: [] }, id);
  const { volume, weight } = metrics(id, p);
  assert.ok(Number.isFinite(volume) && volume > 0, id);
  assert.ok(Number.isFinite(weight) && weight > 0, id);
  for (const { key, min, max, step, value } of fields) {
    fieldCount++;
    assert.strictEqual(p[key], value);
    for (const bad of [undefined, NaN, Infinity, -Infinity, String(value), min - step, max + step, min + step / 2]) {
      const changed = { ...p, [key]: bad };
      assert.ok(validate(id, changed).errors.length, `${id} accepted ${key} = ${bad}`);
      assert.throws(() => metrics(id, changed), RangeError);
    }
    const missing = { ...p };
    delete missing[key];
    assert.ok(validate(id, missing).errors.length);
  }
  p[fields[0].key] += 1;
  assert.strictEqual(defaults(id)[fields[0].key], fields[0].value);
}

function checkError(id, change, reason) {
  const result = validate(id, { ...defaults(id), ...change });
  assert.ok(result.errors.some(e => reason.test(e)), JSON.stringify({ id, change, result }));
}

assert.throws(() => defaults('toString'), RangeError);
assert.ok(validate('unknown', {}).errors.length);
for (const bad of [null, 0, '1', [], {}, Object.create(defaults(LC6))]) {
  assert.ok(validate(LC6, bad).errors.length);
}
checkError(LC6, { unexpected: 'arbitrary text' }, /不支持/);
checkError(LC6, { D_in: 100 }, /孔径/);
checkError(LC6, { D_in: 92 }, /壁厚/);
checkError(LC6, { H_core: 52 }, /底板重叠/);
checkError(LC6, { rise: 1.5 }, /折弯板顶高/);
checkError(LC6, { pitch_X: 110 }, /安装孔距/);
checkError(LC6, { pitch_X: 61 }, /安装孔距/);
checkError(LC6, { term_az: 90 }, /端子座重叠/);
checkError(LC6, { term_stud_sp: 10.5 }, /接线柱中心距/);
checkError(LC3, { term_rc0: 20 }, /端子中心/);
checkError(LC3, { term_up: 0 }, /端子朝向/);
assert.equal(defaults(LC3).term_up, -1);
assert.deepStrictEqual(validate(LC3, { ...defaults(LC3), term_up: 1 }).errors, []);
checkError(LC3, { term_stud_sp: 11.5 }, /接线柱中心距/);
checkError(BH8, { W: 40 }, /壳体宽/);
checkError(BH8, { WIN_L: 90 }, /孔宽/);
checkError(BH8, { WIN_B: 65 }, /孔高/);
checkError(BH8, { WIN_T: 8, WIN_L: 6 }, /四角孔相交/);
checkError(BH8, { WIN_B: 5 }, /卡槽/);
checkError(BH8, { W: 70 }, /卡槽相交/);
checkError(BH8, { P: 4 }, /孔半径/);
checkError(BH8, { m6cc: 30 }, /方孔/);
checkError(BH8, { m6cc: 55 }, /接线盒宽/);
checkError(BH8, { boxD: 26 }, /方孔长度/);
const resize = metrics(BH8, { ...defaults(BH8), W: 140 });
assert.strictEqual(resize.opening, '113 × 32');
assert.strictEqual(resize.volume.toFixed(1), '564.5');
assert.strictEqual(resize.weight.toFixed(2), '1.98');
assert.strictEqual(metrics(BH8, { ...defaults(BH8), WIN_L: 20 }).opening, '95.5 × 32');
const warning = validate(BH8, { ...defaults(BH8), THK: 80 });
assert.strictEqual(warning.errors.length, 0);
assert.ok(warning.warnings.some(w => w.includes('厚度')));
console.log(`Passed 3 estimate baselines, ${fieldCount} field bounds across ${families.length} models and geometry constraints.`);
