import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { families, defaults, validate, metrics } from '../families.js';
import { buildModel } from '../geometry.js';
import { terminalRadius } from '../lc.js';

// Manual pp. 13–20. The casing depth excludes all terminal projections.
// [outer Ø, bore Ø, depth, core height, terminal pairs, plate width, core to foot]
const drawings = [
  [82, 30, 30, 46, 1],
  [85, 55, 50, 42.5, 1],
  [110, 50, 55, 55, 1],
  [110, 50, 100, 55, 2],
  [100, 45, 40, 69, 1, 40, 61],
  [100, 45, 85, 69, 2, 80, 61],
  [120, 45, 67, 86, 1, 40, 78],
  [130, 45, 100, 94, 2, 80, 85],
];
const bounds = part => new THREE.Box3().setFromObject(part, true);
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-4, a + ' vs ' + b);
function hit(part, origin, direction) {
  return new THREE.Raycaster(new THREE.Vector3(...origin), new THREE.Vector3(...direction))
    .intersectObject(part, true).length > 0;
}

function checkPlate(model, width, rise, pairs) {
  const plate = model.getObjectByName('底板');
  const box = bounds(plate);
  assert.deepEqual(box.min.toArray(), [-width / 2, -59, 0]);
  assert.deepEqual(box.max.toArray(), [width / 2, 59, rise]);
  const metal = (x, y) => hit(plate, [x, y, 50], [0, 0, -1]);
  for (const sign of [-1, 1]) {
    // Oblong slots, length 15 along Y, width 11 along X, pitch 95.
    const y = sign * 47.5;
    for (const dx of [-5.4, 0, 5.4]) assert.equal(metal(dx, y), false);
    for (const dx of [-5.6, 5.6]) assert.equal(metal(dx, y), true);
    for (const dy of [-7.4, 7.4]) assert.equal(metal(0, y + dy), false);
    for (const dy of [-7.6, 7.6]) assert.equal(metal(0, y + dy), true);
    // Two columns at 25 mm pitch, three rows across 50 mm on the wide plate.
    for (const x of pairs === 2 ? [-25, 0, 25] : [5]) {
      assert.equal(metal(x, sign * 12.5), false);
      assert.equal(metal(x + 2.9, sign * 12.5), false);
      assert.equal(metal(x + 3.1, sign * 12.5), true);
    }
  }
}

drawings.forEach(([outer, bore, depth, h, pairs, width, foot], i) => {
  const id = 'LC' + (i + 1) + '-10';
  test(id + ' manual dimensions, aperture, mounting pattern and terminals', () => {
    const family = families.find(f => f.id === id);
    assert.equal(family.series, 'LC');
    assert.equal(family.drawing, 'KM-180600' + (i + 1));
    assert.equal(family.page, 13 + i);
    const p = defaults(id);
    assert.deepEqual(validate(id, p), { errors: [], warnings: [] });
    assert.deepEqual([p.D_out, p.D_in, p.W_ax], [outer, bore, depth]);
    assert.ok(family.refKeys.every(key => key in p && !key.startsWith('term_')));
    assert.ok(family.refKeys.includes('D_in'));
    const report = metrics(id, p);
    assert.equal(report.opening, 'Ø' + bore);
    assert.ok(report.volume > 0);
    near(report.weight, report.volume * 0.0035);
    const model = buildModel(id, p);
    const body = model.getObjectByName('环体');
    const bb = bounds(body);
    near(bb.max.z, h + outer / 2);
    near(bb.min.z, width ? h - foot : 0);
    near(bb.max.x, depth / 2);
    near(bb.min.x, -depth / 2);
    near(bb.max.y - bb.min.y, outer);
    for (const side of [-1, 1]) {
      const blocked = y => hit(model, [200, side * y, h], [-1, 0, 0]);
      assert.equal(blocked(0), false);
      assert.equal(blocked(bore / 2 - 0.15), false);
      assert.equal(blocked(bore / 2 + 0.15), true);
    }
    const terminals = model.children.filter(g => g.userData.terminal);
    assert.equal(terminals.length, pairs);
    const screws = [];
    model.traverse(part => {
      if (part.name === '螺钉') screws.push(part);
      if (part.isMesh) assert.ok(part.geometry.attributes.position.array.every(Number.isFinite));
    });
    assert.equal(screws.length, 2 * pairs);
    for (const g of terminals) {
      near(g.position.x, depth / 2);
      assert.ok(g.position.z < h);
      near(Math.hypot(g.position.y, h - g.position.z), terminalRadius(id, p));
    }
    if (width) checkPlate(model, width, h - foot, pairs);
    const product = buildModel(id, p, 'product');
    assert.ok(product.getObjectByName('环体').geometry.attributes.color);
    assert.deepEqual(bounds(product), bounds(model));
  });
});

test('LC edits maintain assembly identities and reject incorrect mounting dimensions', () => {
  const id = 'LC6-10', p = defaults(id);
  for (const edit of [{ rise: 12, H_core: 61 }, { plate_t: 8 }, { pitch_X: 103 },
    { pitch_X: 60 }, { term_az: 90 }, { term_stud_sp: 10 }]) {
    assert.ok(validate(id, { ...p, ...edit }).errors.length);
  }
  const extended = { ...p, W_ax: 100 };
  const a = buildModel(id, p), b = buildModel(id, extended);
  assert.deepEqual(a.children.map(c => c.name), b.children.map(c => c.name));
  near(bounds(b.getObjectByName('环体')).max.x, 50);
  const legacy = { ...p, plate_W: 36, H_core: 71, plate_t: 4, neck_t: 36, neck_w_bot: 36,
    term_az: 50, term_tilt: 60, term_stud_sp: 13 };
  assert.deepEqual(validate(id, legacy).errors, []);
});
