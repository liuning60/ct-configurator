import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { families, defaults, validate, metrics } from '../families.js';
import { buildModel } from '../geometry.js';

// Manual pp. 36–49. Casing diameter, bore, axial depth, labelled clear span.
const drawings = [
  [103, 67, 32, 60], [100, 57, 32, 51], [80, 40, 50], [85, 54, 50, 45],
  [105, 60, 50], [110, 53, 50, 50], [112, 58, 52, 50], [110, 35, 54],
  [135, 50, 50], [112, 58, 86, 50], [112, 58, 107, 50], [108, 52, 100, 45],
  [136, 65, 70], [105, 60, 100],
];
const near = (a, b) => assert.ok(Math.abs(a - b) < 0.005, a + ' vs ' + b);
const terminals = model => model.children.filter(c => c.name === '端子座');
const hit = (obj, z) => new THREE.Raycaster(new THREE.Vector3(250, 0, z), new THREE.Vector3(-1, 0, 0))
  .intersectObject(obj, true).length > 0;

drawings.forEach(([outer, bore, depth, span], i) => {
  const n = i + 1, id = 'LK' + n + '-10';
  test(id + ' drawing dimensions, opening, clamps and split motion', () => {
    const f = families.find(f => f.id === id);
    assert.equal(f.series, 'LK');
    assert.equal(f.page, 35 + n);
    assert.equal(f.drawing, 'KM-' + (1806019 + n));
    const p = defaults(id);
    const keys = ['D_out', 'D_in', 'W_ax'];
    if (span) keys.push('clear_span');
    if (n === 3) keys.push('boss_radius');
    assert.deepEqual(f.refKeys, keys);
    assert.deepEqual([p.D_out, p.D_in, p.W_ax], [outer, bore, depth]);
    if (span) assert.equal(p.clear_span, span);
    if (n === 3) assert.equal(p.boss_radius, 48);
    assert.deepEqual(validate(id, p), { errors: [], warnings: [] });
    const m = metrics(id, p);
    assert.ok(m.volume > 0 && m.opening.startsWith('Ø' + bore));
    near(m.weight, m.volume * 0.0035);

    const model = buildModel(id, p);
    const R = outer / 2, r = bore / 2;
    const shell = new THREE.Box3();
    let straps = 0, locks = 0;
    model.traverse(part => {
      if (!part.isMesh) return;
      assert.ok(part.geometry.attributes.position.array.every(Number.isFinite));
      if (['绝缘外壳', '浇注端面'].includes(part.name)) shell.expandByObject(part, true);
      if (part.name === '金属卡箍') straps++;
      if (part.name === '锁扣壳') {
        locks++;
        assert.ok(part.getWorldPosition(new THREE.Vector3()).y < -R);
      }
    });
    assert.equal(straps, n === 1 ? 0 : [10, 11, 14].includes(n) ? 4 : 2);
    assert.equal(locks, straps);
    near(shell.max.x, depth / 2);
    near(shell.min.x, -depth / 2);
    near(shell.max.y, R);
    near(shell.min.y, -R);
    near(shell.max.z, outer);
    near(shell.min.z, 0);
    if (n === 3) near(new THREE.Box3().setFromObject(model.getObjectByName('端子凸台'), true).max.z, R + 48);
    const height = p.clear_span ?? bore;
    const bottom = n === 1 ? R + r - height : R - r;
    const top = bottom + height;
    assert.equal(hit(model, R), false);
    assert.equal(hit(model, bottom + 0.2), false);
    assert.equal(hit(model, bottom - 0.2), true);
    assert.equal(hit(model, top - 0.2), false);
    assert.equal(hit(model, top + 0.2), true);
    const edit = { ...p, split_gap: 20 };
    const open = buildModel(id, edit, 'product');
    assert.deepEqual(metrics(id, edit), m);
    near(open.getObjectByName('上半环').position.z, R + 20);
    near(open.getObjectByName('下半环').position.z, R);
    assert.equal(hit(open, top + 0.2), false);
    assert.equal(hit(open, top + 20.2), true);
    assert.equal(terminals(model).length, n === 11 ? 2 : 1);
    terminals(model).forEach((block, j) => {
      assert.equal(block.userData.terminal, true);
      near(terminals(open)[j].position.z - block.position.z, n === 1 ? 0 : 20);
    });
  });
});

test('LK13 and LK14 use the drawing by default and allow the photographed two blocks', () => {
  for (const id of ['LK13-10', 'LK14-10']) {
    const p = { ...defaults(id), term_count: 2 };
    assert.deepEqual(validate(id, p).errors, []);
    assert.equal(terminals(buildModel(id, p)).length, 2);
  }
});

test('LK7 optional detached cover keeps its four printed dimensions', () => {
  const id = 'LK7-10', p = defaults(id);
  assert.equal(p.hood_count, 0);
  assert.equal(buildModel(id, p).getObjectByName('户外防护罩'), undefined);
  for (const D_out of [112, 125]) {
    const edit = { ...p, D_out, hood_count: 1 };
    assert.deepEqual(validate(id, edit).errors, []);
    const model = buildModel(id, edit);
    const hood = model.getObjectByName('户外防护罩');
    assert.equal(hood.parent, model);
    assert.ok(hood.userData.partKey);
    const body = hood.getObjectByName('防护罩壳体');
    const bounds = new THREE.Box3().setFromObject(body, true);
    near(bounds.max.x - bounds.min.x, 142);
    near(bounds.max.y - bounds.min.y, 120);
    const blocked = y => new THREE.Raycaster(new THREE.Vector3(250, hood.position.y + y, hood.position.z),
      new THREE.Vector3(-1, 0, 0)).intersectObject(body);
    assert.equal(blocked(9.9).length, 0);
    assert.ok(blocked(10.1).length);
    near(blocked(45)[0].point.x, 30);
    const back = new THREE.Raycaster(new THREE.Vector3(-250, hood.position.y + 45, hood.position.z),
      new THREE.Vector3(1, 0, 0)).intersectObject(body);
    near(back[0].point.x, -30);
  }
});

test('LK invalid flats, boss, bands and terminal overlap', () => {
  for (const [id, change] of [
    ['LK2-10', { clear_span: 58 }], ['LK3-10', { boss_radius: 39 }],
    ['LK10-10', { band_pitch: 75 }], ['LK10-10', { band_w: 18, band_pitch: 18 }],
    ['LK11-10', { term_spread: 30 }], ['LK12-10', { clear_span: 25 }],
  ]) assert.ok(validate(id, { ...defaults(id), ...change }).errors.length, id);
});
