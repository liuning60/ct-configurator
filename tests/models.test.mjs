import assert from 'node:assert/strict';
import * as THREE from 'three';
import { STLExporter } from 'three/addons/exporters/STLExporter.js';
import { families, defaults, validate } from '../families.js';
import { buildModel } from '../geometry.js';

const LC6 = 'LC6-10', LC3 = 'LC3-10', BH8 = 'BH8-0.66/100';
const bounds = {
  [LC6]: [[-42.5, -59, 0], [52.5, 59, 119]],
  [LC3]: [[-27.5, -55, 0], [37.5, 55, 110]],
  [BH8]: [[-70.5, -25, 0], [70.5, 25, 112]],
};

function near(actual, expected, label) {
  assert.ok(Math.abs(actual - expected) < 1e-5, `${label}: ${actual} vs ${expected}`);
}

function checkBounds(box, [min, max], label) {
  for (let i = 0; i < 3; i++) {
    near(box.min.getComponent(i), min[i], label + ' min ' + i);
    near(box.max.getComponent(i), max[i], label + ' max ' + i);
  }
}

// Pair edges within a single default part, welding coincident vertices at 0.0001 mm.
// This does not check intersections between parts or assert a manifold assembly.
function checkPartEdges(geometry, label) {
  const edges = new Map();
  const points = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const count = geometry.index?.count ?? geometry.attributes.position.count;
  for (let i = 0; i < count; i += 3) {
    const keys = points.map((v, j) => {
      v.fromBufferAttribute(geometry.attributes.position, geometry.index?.getX(i + j) ?? i + j);
      return v.toArray().map(x => Math.round(x * 1e4)).join(',');
    });
    const [a, b, c] = points;
    assert.ok(b.sub(a).cross(c.sub(a)).length() > 1e-7, label + ' degenerate triangle');
    for (let j = 0; j < 3; j++) {
      const u = keys[j], v = keys[(j + 1) % 3];
      const key = u < v ? u + '/' + v : v + '/' + u;
      edges.set(key, (edges.get(key) ?? 0) + 1);
    }
  }
  for (const [key, count] of edges) assert.equal(count, 2, label + ' edge ' + key);
}

function checkMeshes(model, checkEdges = false) {
  const seen = new Set();
  let triangles = 0;
  model.traverse(part => {
    if (!part.isMesh) return;
    const g = part.geometry;
    const count = g.index?.count ?? g.attributes.position.count;
    const label = model.name + ' ' + part.name;
    assert.ok(count > 0 && count % 3 === 0, label);
    triangles += count / 3;
    assert.ok(part.matrixWorld.elements.every(Number.isFinite), label);
    if (seen.has(g)) return;
    seen.add(g);
    for (const attr of ['position', 'normal']) {
      assert.ok(g.attributes[attr].array.every(Number.isFinite), label + ' ' + attr);
    }
    if (checkEdges) checkPartEdges(g, label);
  });
  assert.ok(triangles > 0);
  return triangles;
}

function checkSTL(model, triangles, sourceBox) {
  const data = new STLExporter().parse(model, { binary: true });
  assert.equal(data.getUint32(80, true), triangles);
  assert.equal(data.byteLength, 84 + 50 * triangles);
  const box = new THREE.Box3(), vertex = new THREE.Vector3();
  for (let face = 84; face < data.byteLength; face += 50) {
    // Each record holds a normal, three vertices and two bytes of attributes.
    for (let i = face; i < face + 48; i += 12) {
      vertex.set(data.getFloat32(i, true), data.getFloat32(i + 4, true), data.getFloat32(i + 8, true));
      assert.ok(Number.isFinite(vertex.lengthSq()), model.name + ' STL coordinates');
      if (i !== face) box.expandByPoint(vertex);
    }
  }
  // For the rest of the catalogue, compare exported float32 vertices with
  // their world-space bounds. Drawing dimensions are tested per series.
  const expected = bounds[model.name] ?? [sourceBox.min, sourceBox.max].map(v => v.toArray().map(Math.fround));
  checkBounds(box, expected, model.name + ' STL');
}

function hit(object, from, direction) {
  const ray = new THREE.Raycaster(new THREE.Vector3(...from), new THREE.Vector3(...direction));
  return ray.intersectObject(object, true).length > 0;
}

function checkTerminals(id, model, p) {
  const mounted = id === LC6;
  const zc = mounted ? p.H_core : p.baseZ + p.D_out / 2;
  const radius = mounted ? p.term_rc || p.D_in / 2 + 12 : p.term_rc0 || p.D_in / 2 + 16;
  const az = THREE.MathUtils.degToRad(mounted ? p.term_az : p.term_az0);
  const terminals = model.children.filter(c => c.userData.terminal === true);
  assert.deepEqual(terminals.map(t => t.userData.side).sort(), mounted ? [-1, 1] : [1]);
  for (const t of terminals) {
    near(t.position.x, p.W_ax / 2, id + ' face');
    near(t.position.y, t.userData.side * radius * Math.cos(az), id + ' lateral');
    near(t.position.z, zc + (mounted ? -1 : p.term_up) * radius * Math.sin(az), id + ' height');
    near(t.rotation.x, mounted ? THREE.MathUtils.degToRad(t.userData.side * p.term_tilt) : 0, id + ' tilt');
    assert.ok(hit(t, [200, t.position.y, t.position.z], [-1, 0, 0]), id + ' pick');
  }
  assert.equal(hit(model, [200, 0, zc], [-1, 0, 0]), false);
  assert.equal(hit(model, [200, 0, zc + p.D_in / 2 - 0.5], [-1, 0, 0]), false);
  assert.equal(hit(model, [200, 0, zc + p.D_in / 2 + 0.5], [-1, 0, 0]), true);
}

for (const { id, fields, series } of families) {
  const p = defaults(id);
  const model = buildModel(id, p);
  const box = new THREE.Box3().setFromObject(model, true);
  assert.equal(model.name, id);
  checkSTL(model, checkMeshes(model, series === 'LC' || id === BH8), box);
  if (!bounds[id]) continue;
  checkBounds(box, bounds[id], id);
  if (id === LC6 || id === LC3) checkTerminals(id, model, p);
  if (id === LC6) {
    const plate = model.getObjectByName('底板');
    for (const side of [-1, 1]) {
      assert.equal(hit(plate, [0, side * 47.5, 10], [0, 0, -1]), false);
      assert.equal(hit(plate, [5.4, side * 47.5, 10], [0, 0, -1]), false);
      assert.equal(hit(plate, [5.6, side * 47.5, 10], [0, 0, -1]), true);
    }
  }
  for (const { key, min, max } of fields) {
    for (const value of [min, max]) {
      const changed = { ...p, [key]: value };
      if (validate(id, changed).errors.length === 0) checkMeshes(buildModel(id, changed, 'product'));
    }
  }
}

for (const [id, moved] of [
  [LC6, { term_az: 35, term_rc: 36.5, term_tilt: 25 }],
  [LC3, { term_az0: 124, term_rc0: 39.5, term_up: 1 }],
]) {
  const p = { ...defaults(id), ...moved };
  assert.deepEqual(validate(id, p).errors, []);
  checkTerminals(id, buildModel(id, p), p);
}

const asymmetric = { ...defaults(BH8), WIN_L: 22, WIN_R: 9, WIN_T: 44, WIN_B: 32 };
assert.deepEqual(validate(BH8, asymmetric).errors, []);
const bh = buildModel(BH8, asymmetric);
const blocked = (x, z) => hit(bh, [x, -200, z], [0, 1, 0]);
// Probe both sides of each opening edge, away from the corner radii.
for (const [x, z] of [[-42, 45], [55, 45], [0, 32.5], [0, 62.5]]) assert.equal(blocked(x, z), false);
for (const [x, z] of [[-43, 45], [56, 45], [0, 31.5], [0, 63.5]]) assert.equal(blocked(x, z), true);
for (const x of [-58.5, 58.5]) {
  for (const z of [6, 101]) {
    assert.equal(blocked(x, z), false);
    assert.equal(blocked(x, z + 3), false);
    assert.equal(blocked(x, z + 5), true);
  }
}
const wider = buildModel(BH8, { ...defaults(BH8), W: 140 });
checkBounds(new THREE.Box3().setFromObject(wider, true), [[-76, -25, 0], [76, 25, 112]], 'BH8 resize');
console.log(`Passed ${families.length} finite model and STL checks, LC/BH part edges and selected bounds, holes and terminal tests.`);
