import assert from 'node:assert/strict';
import * as T from 'three';
import { families, defaults, validate, metrics } from '../families.js';
import { buildModel } from '../geometry.js';

// KM-1806049 … KM-1806069, in page order. The LSY18 drawing on p.86
// overrides the p.68 summary. The p.87 slot is vertical (20 wide, 87 tall).
const dimensions = [
  // pitch, width, height, thickness, opening width, opening height if rectangular
  [107, 321, 113, 62, 76], [107, 328, 117, 62, 80], [115, 338, 115, 55, 78],
  [105, 348, 112, 60, 77], [127, 368, 122, 62, 80], [107, 320, 130, 65, 77],
  [107, 318, 130, 77, 75], [107, 337, 134, 60, 84], [107, 335, 150, 50, 83],
  [110, 340, 170, 70, 76], [110, 360, 156, 75, 85], [120, 380, 160, 60, 83],
  [125, 382, 145, 50, 84], [130, 390, 150, 55, 83], [135, 440, 184, 78, 82],
  [135, 404, 172, 80, 78], [150, 470, 178, 80, 78], [150, 460, 162, 85, 83],
  [150, 462, 162, 85, 20, 87], [150, 417, 116, 55, 76], [140, 400, 140, 65, 80],
];
const entries = families.filter(f => f.series === 'LSY');
assert.equal(entries.length, dimensions.length);
function near(a, b, id) {
  assert.ok(Math.abs(a - b) < 1e-4, `${id} ${a} vs ${b}`);
}
function hit(group, x, z) {
  const ray = new T.Raycaster(new T.Vector3(x, -500, z), new T.Vector3(0, 1, 0));
  return ray.intersectObject(group, true).length > 0;
}
for (const [i, [pitch, W, H, THK, width, height = width]] of dimensions.entries()) {
  const n = i + 1;
  const id = `LSY${n}-10/${pitch}`;
  const f = entries.find(row => row.id === id);
  assert.equal(f.page, n + 68);
  assert.equal(f.drawing, `KM-${1806048 + n}`);
  const p = defaults(id);
  assert.deepEqual(validate(id, p), { errors: [], warnings: [] }, id);
  for (const key of ['W', 'H', 'THK', 'pitch', p.D_in ? 'D_in' : 'winW']) assert.ok(f.refKeys.includes(key));
  assert.deepEqual([p.pitch, p.W, p.H, p.THK, p.D_in || p.winW, p.D_in || p.winH],
    [pitch, W, H, THK, width, height]);
  const m = metrics(id, p);
  assert.ok(m.volume > 0 && m.volume < W * H * THK / 1000);
  near(m.weight, m.volume * .0035, id);
  assert.equal(m.opening, n === 19 ? '3×(20 × 87)' : '3×Ø' + width);

  const model = buildModel(id, p, 'product');
  const body = model.children[0];
  assert.equal(body.name, '壳体');
  assert.ok(model.children.filter(g => g.name === '端子座' && g.isGroup).length >= 3);
  const box = new T.Box3().setFromObject(body, true);
  const size = box.getSize(new T.Vector3());
  near(size.x, W, id); near(size.y, THK, id); near(size.z, H + (n === 10 ? 10 : 0), id);
  near(new T.Box3().setFromObject(model, true).min.z, 0, id);
  // Probe the full assembly, including terminal blocks and optional clips.
  for (const x of [-pitch, 0, pitch]) {
    assert.equal(hit(model, x, p.axisZ), false, id);
    for (const sign of [-1, 1]) {
      for (const delta of [-.3, .3]) {
        assert.equal(hit(model, x + sign * (width / 2 + delta), p.axisZ), delta > 0, id + ' width');
        assert.equal(hit(model, x, p.axisZ + sign * (height / 2 + delta)), delta > 0, id + ' height');
      }
    }
  }
  if (p.mountX) {
    const lower = ({ 6: 26, 10: 30, 17: 75 })[n] ?? (H - p.mountZ) / 2;
    const shift = n === 6 ? 3 : 0;
    for (const z of [lower, lower + p.mountZ]) for (const sign of [-1, 1]) {
      const x = shift + sign * p.mountX / 2;
      assert.equal(hit(body, x, z - .25), false, id);
      assert.equal(hit(body, x, z + .25), false, id);
      assert.equal(hit(body, x + p.mountD / 2 + .4, z + .25), true, id);
    }
  }
  const invalid = changes => assert.ok(validate(id, { ...p, ...changes }).errors.length, id);
  invalid({ W: 230 });
  invalid({ axisZ: 30 });
  if (p.mountX) invalid({ mountX: 550 });
  if (p.D_in) invalid({ pitch: 70 });
  const smaller = p.D_in ? { D_in: width - 1 } : { winW: width - 1 };
  assert.ok(metrics(id, { ...p, ...smaller }).volume > m.volume);
}
console.log('Verified LSY1–21 drawing dimensions, bore clearances, mounting holes and volume changes.');
