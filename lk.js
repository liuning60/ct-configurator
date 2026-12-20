import * as THREE from 'three';

// Printed pp. 36–49. The nominal diameter and the flat-to-arc clear span are
// separate dimensions. The flat faces the terminals or the cable exit.
// No., OD, bore, depth, flat span, stud, bands, terminal blocks, projecting boss.
const sizes = [
  [1,  103, 67,  32, 60, 0, 0, 0, 0],
  [2,  100, 57,  32, 51, 6, 1, 1, 0],
  [3,   80, 40,  50,  0, 5, 1, 1, 8],
  [4,   85, 54,  50, 45, 5, 1, 1, 0],
  [5,  105, 60,  50,  0, 6, 1, 1, 6],
  [6,  110, 53,  50, 50, 5, 1, 1, 0],
  [7,  112, 58,  52, 50, 6, 1, 1, 0],
  [8,  110, 35,  54,  0, 6, 1, 1, 0],
  [9,  135, 50,  50,  0, 6, 1, 1, 0],
  [10, 112, 58,  86, 50, 6, 2, 1, 0],
  [11, 112, 58, 107, 50, 6, 2, 2, 0],
  [12, 108, 52, 100, 45, 5, 1, 1, 0],
  [13, 136, 65,  70, 60, 6, 1, 1, 0],
  [14, 105, 60, 100,  0, 6, 2, 1, 6],
];

const specifications = new Map(sizes.map(([n, outer, bore, depth, span, stud, bands, blocks, boss]) =>
  [`LK${n}-10`, { n, outer, bore, depth, span, stud, bands, blocks, boss }]));

const field = (key, label, group, value, min, max, step = 1, unit = 'mm') =>
  ({ key, label, group, value, min, max, step, unit });

export const lkFamilies = Array.from(specifications, ([id, spec]) => {
  const { n, outer, bore, depth, span, stud, bands, blocks, boss } = spec;
  const fields = [
    field('D_out', '环体外径', '选型', outer, 60, 260),
    field('D_in', '穿芯孔径', '选型', bore, 20, 220),
    field('W_ax', '轴向厚度', '选型', depth, 24, 180),
  ];
  const refKeys = ['D_out', 'D_in', 'W_ax'];
  if (span) {
    fields.push(field('clear_span', '平边至对侧净距', '选型', span, 10, 220, 0.5));
    if (n !== 13) refKeys.push('clear_span');
  }
  if (n === 3) {
    fields.push(field('boss_radius', '环心至凸台顶面', '选型', 48, 30, 160, 0.5));
    refKeys.push('boss_radius');
  }
  fields.push(field('split_gap', '开启间距', '结构', 0, 0, 120));
  if (boss && n !== 3) fields.push(field('boss_h', '凸台伸出高度', '结构', boss, 0, 25, 0.5));
  if (bands) fields.push(field('band_w', '卡箍带宽', '结构', 12, 8, 18, 0.5));
  if (bands === 2) fields.push(field('band_pitch', '卡箍中心距', '结构', n === 10 ? 32 : 40, 18, 140));
  if (n === 7) fields.push(field('hood_count', '选配防护罩', '结构', 0, 0, 1, 1, '件'));
  if (n >= 13) fields.push(field('term_count', '端子座数量', '端子', 1, 1, 2, 1, '组'));
  if (blocks) fields.push(field('term_stud_sp', `M${stud} 接线柱中心距`, '端子',
    stud === 5 ? 14 : n >= 13 ? 16 : 20, 11, 26, 0.5));
  if (blocks === 2 || n >= 13) fields.push(field('term_spread', '双座夹角', '端子', n === 11 ? 90 : 64, 30, 120, 1, '°'));
  const shape = bands === 2 ? '双卡箍' : '单卡箍';
  const note = [
    '开启间距仅作分体演示，体积按闭合状态估算。',
    n !== 1 && '带宽、箍位、端子座尺寸及接线柱间距为示意值。',
    n === 1 && '弹扣、引线走向及接插件按实物示意，线长未标注。',
    n === 7 && '选配罩外径120、总长142、筒长60、孔径20 mm，壁厚与筋位示意。分开放置，不计入体积和重量。',
    n === 13 && '平边至对侧净距未标注，按图形比例估算。',
    n >= 13 && '默认按图纸单座，可切换为照片中的双座。',
    [5, 14].includes(n) && '凸台伸出高度为估值。',
  ].filter(Boolean).join('');
  return {
    id, name: id, series: 'LK', drawing: `KM-${1806019 + n}`, page: 35 + n, fields, note, refKeys,
    description: n === 1 ? '开启式 · 弹扣引线' : `开启式 · ${shape} · ${blocks === 2 ? '双座' : '单座'} M${stud}`,
  };
});

const cutDepth = p => p.D_in - (p.clear_span ?? p.D_in);
const projection = p => p.boss_radius === undefined ? p.boss_h || 0 : p.boss_radius - p.D_out / 2;

function terminalLayout(spec, p) {
  const count = p.term_count ?? spec.blocks;
  const angle = count === 2 ? p.term_spread * Math.PI / 360 : 0;
  const diameter = spec.stud === 5 ? 9.2 : 10.8;
  const length = p.term_stud_sp + diameter + 4;
  const height = diameter + 3.5;
  const base = p.D_in / 2 - (count === 1 ? cutDepth(p) : 0);
  const top = p.D_out / 2 + (count === 1 ? projection(p) : 0);
  const radius = (base + top) / 2;
  return { count, angle, diameter, length, height, radius };
}

export function validateLK(id, p, errors, warnings) {
  const spec = specifications.get(id);
  const wall = (p.D_out - p.D_in) / 2;
  if (wall <= 0) errors.push('穿芯孔径必须小于环体外径');
  else if (wall < 8) errors.push('开启环单边壁厚不能小于 8 mm');
  if (cutDepth(p) < 0) errors.push('平边至对侧净距不能大于穿芯孔径');
  if (cutDepth(p) >= p.D_in / 2 - 2) errors.push('削平深度过大，请保留孔中心至平边的间隙');
  if (projection(p) < 0) errors.push('环心至凸台顶面不能小于环体半径');
  if (spec.bands && (p.band_pitch || 0) + p.band_w + 6 > p.W_ax)
    errors.push('卡箍伸出环体，请减小带宽或中心距，或增加轴向厚度');
  if (spec.bands === 2 && p.band_pitch < p.band_w + 3) errors.push('两道卡箍之间需留出至少 3 mm');
  if (spec.blocks) {
    const { count, angle, length, height, radius } = terminalLayout(spec, p);
    const inner = radius - height / 2;
    if (count === 2 && inner * Math.sin(angle) <= length / 2 * Math.cos(angle))
      errors.push('两个端子座相交，请增大双座夹角或减小接线柱中心距');
    if (count === 2 && inner * Math.cos(angle) < length / 2 * Math.sin(angle))
      errors.push('端子座越过分合面，请减小双座夹角');
    if (inner < p.D_in / 2 - (count === 1 ? cutDepth(p) : 0))
      errors.push('端子座遮挡穿芯孔，请增大环体外径或减小孔径');
    if (!projection(p) && Math.hypot(radius + height / 2, length / 2) > p.D_out / 2 + 0.5)
      warnings.push('端子座局部超出环体，请核对安装空间');
  }
  if (p.split_gap) warnings.push('开启状态仅供查看分体结构，穿芯尺寸按闭合状态标注');
  if (p.hood_count) warnings.push('防护罩按手册原尺寸独立展示，修改本体尺寸后请另行核对适配性');
}

export function metricsLK(id, p) {
  const spec = specifications.get(id);
  const R = p.D_out / 2, r = p.D_in / 2, t = p.W_ax, flat = cutDepth(p);
  const chord = r - flat;
  const capArea = flat ? r * r * Math.acos(chord / r) - chord * Math.sqrt(r * r - chord * chord) : 0;
  let mm3 = (Math.PI * (R * R - r * r) + capArea) * t;
  if (spec.bands) mm3 += spec.bands * (Math.PI * (2 * R + 1) * p.band_w + 9 * 10 * 18);
  mm3 += projection(p) * Math.min(44, R * 1.15) * t;
  if (spec.blocks) {
    const { count, length, height, diameter } = terminalLayout(spec, p);
    mm3 += count * (length * height * 6 + 2 * Math.PI * (diameter / 2) ** 2 * 4);
  }
  const volume = mm3 / 1000;
  return { volume, weight: volume * 3.5 / 1000, opening: `Ø${p.D_in}${flat ? ' · 净高 ' + (p.D_in - flat) : ''}` };
}

// Closed semicircular sketch. Both halves use the same local +Z side and the
// lower assembly is turned over. A machined flat is a chord, not an ellipse.
function halfProfile(outer, inner, flat = 0, cut = 0) {
  const s = new THREE.Shape();
  const a = Math.asin(cut / outer), b = Math.asin(cut / inner);
  s.absarc(0, 0, outer, a, Math.PI - a, false);
  s.lineTo(-Math.sqrt(inner ** 2 - cut ** 2), cut);
  if (flat > 0) {
    const t = Math.asin(1 - flat / inner);
    s.absarc(0, 0, inner, Math.PI - b, Math.PI - t, true);
    s.lineTo(inner * Math.cos(t), inner - flat);
    s.absarc(0, 0, inner, t, b, true);
  } else s.absarc(0, 0, inner, Math.PI - b, b, true);
  s.closePath();
  return s;
}

function group(parent, name, x = 0, y = 0, z = 0) {
  const g = new THREE.Group();
  g.name = name;
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}

function casting(half, top, spec, p, colours, kit) {
  const { mesh, solid, frontLC, rectangle } = kit;
  // LK1's flat is below the bore, beside its leads. Other flats face the studs.
  const R = p.D_out / 2, r = p.D_in / 2, flat = (spec.n === 1 ? !top : top) ? cutDepth(p) : 0;
  const main = halfProfile(R - 0.4, r + 0.4, flat, 0.55);
  mesh(half, '绝缘外壳', solid(main, p.W_ax - 0.8, 0.4, 48).applyMatrix4(frontLC), colours.black);
  const face = solid(halfProfile(R - 1.1, r + 1.2, flat, 0.23), 0.4, 0, 48).applyMatrix4(frontLC);
  for (const side of [-1, 1])
    mesh(half, '浇注端面', face, colours.red, side * (p.W_ax / 2 - 0.2));
  if (top && projection(p)) {
    const width = Math.min(44, R * 1.15);
    const shoulder = Math.sqrt(R * R - (width / 2) ** 2);
    const h = projection(p) + R - shoulder;
    const shape = rectangle(width - 0.6, h - 0.6, 1.4, 0, shoulder + h / 2);
    mesh(half, '端子凸台', solid(shape, p.W_ax, 0.3).applyMatrix4(frontLC), colours.black);
  }
}

function terminalBlocks(root, spec, p, mat, kit) {
  const { count, angle, diameter, length, height, radius } = terminalLayout(spec, p);
  for (const side of count === 2 ? [-1, 1] : [1]) {
    const a = side * angle;
    const block = group(root, '端子座', p.W_ax / 2, radius * Math.sin(a),
      p.D_out / 2 + p.split_gap + radius * Math.cos(a));
    block.rotation.x = -a;
    block.userData = { terminal: true, side };
    const front = group(block, '接线组件');
    front.setRotationFromMatrix(kit.frontLC);
    const pad = kit.rectangle(length - 0.8, height - 0.8, 1.5);
    kit.mesh(front, '端子底座', kit.solid(pad, 6, 0.4), mat.phenolic, 0, 0, 3);
    kit.mesh(front, '隔片', kit.solid(kit.rectangle(2, height - 1.5, 0.65), 3.5, 0.2),
      mat.phenolic, 0, 0, 7.75);
    kit.fastenerPair(front, mat, p.term_stud_sp, 6, diameter, 4);
    if (spec.n === 14) {
      const cover = mat.steel.clone();
      Object.assign(cover, { transparent: true, opacity: 0.38, depthWrite: false, metalness: 0.08 });
      const rim = kit.rectangle(length + 1, height + 1, 1.8);
      rim.holes.push(kit.rectangle(length - 1, height - 1, 1));
      kit.mesh(front, '透明护罩边框', kit.solid(rim, 6), cover, 0, 0, 8);
      const lid = kit.rectangle(length + 1, height + 1, 1.8);
      for (const sign of [-1, 1]) kit.hole(lid, sign * p.term_stud_sp / 2, 0, 3.5);
      kit.mesh(front, '透明护罩盖板', kit.solid(lid, 1), cover, 0, 0, 11.5);
    }
  }
}

// Sweep a thin steel strip. Leave alternating cells out of the middle row
// and cap the exposed walls to create actual worm-drive slots in the STL.
function clampStrip(R, width, slotted) {
  const vertices = [];
  const n = 2 * Math.ceil(Math.PI * R / 3.2);
  const start = 0.15 / R, step = (Math.PI - 2 * start) / n;
  const x = [-width / 2, -width * 0.32, width * 0.32, width / 2];
  const point = (i, j, r) => [x[j], r * Math.cos(start + i * step), r * Math.sin(start + i * step)];
  const filled = (i, j) => i >= 0 && i < n && j >= 0 && j < 3 &&
    !(slotted && j === 1 && i > n * 0.56 && i < n - 4 && i % 2);
  function quad(a, b, c, d) { vertices.push(...a, ...b, ...c, ...a, ...c, ...d); }
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < 3; j++) {
      if (!filled(i, j)) continue;
      const surface = r => [point(i, j, r), point(i + 1, j, r), point(i + 1, j + 1, r), point(i, j + 1, r)];
      const [a, b, c, d] = surface(R + 1);
      const [e, f, g, h] = surface(R);
      quad(a, b, c, d);
      quad(h, g, f, e);
      if (!filled(i, j - 1)) quad(a, e, f, b);
      if (!filled(i, j + 1)) quad(d, c, g, h);
      if (!filled(i - 1, j)) quad(a, d, h, e);
      if (!filled(i + 1, j)) quad(b, f, g, c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geo.computeVertexNormals();
  return geo;
}

function clamps(half, top, spec, p, mat, colours, kit) {
  const { mesh, solid, rectangle } = kit;
  const R = p.D_out / 2, width = p.band_w;
  const strip = clampStrip(R, width, spec.n !== 2);
  const positions = spec.bands === 2 ? [-p.band_pitch / 2, p.band_pitch / 2] : [0];
  for (const x of positions) {
    mesh(half, '金属卡箍', strip, mat.steel, x);
    const lock = group(half, '卡箍锁扣', x, -R - 4.8, 0);
    mesh(lock, '锁扣壳', solid(rectangle(width - 0.6, 8.6, 2), 10.5, 0.3), mat.base, 0, 0, 5.4);
    const head = new THREE.CylinderGeometry(3.6, 3.6, 3.5, top ? 6 : 24);
    mesh(lock, top ? '六角锁紧头' : '紧固尾帽', head.rotateX(Math.PI / 2), mat.steel, 0, 0, 12.4);
    if (top) mesh(lock, '一字槽', new THREE.BoxGeometry(5, 1, 0.2), mat.recess, 0, 0, 14.16);
  }
  if (spec.n === 9) return;
  const span = (p.band_pitch || 0) + width + 5;
  const strap = solid(rectangle(span, 3.5, 1.1), 10, 0.35);
  for (const side of [-1, 1]) {
    const clip = group(half, '卡箍定位扣');
    clip.rotation.x = side * Math.PI / 4;
    mesh(clip, '压片', strap, colours.black, 0, R + 2.7, 0);
    for (const x of [-1, 1]) {
      mesh(clip, '扣脚', new THREE.BoxGeometry(2.3, 3.4, 12), colours.black, x * (span / 2 - 1), R + 1.4);
    }
  }
}

function insulatedLead(parent, points, radius, material, kit) {
  const path = new THREE.CatmullRomCurve3(points.map(v => new THREE.Vector3(...v)));
  const tube = new THREE.TubeGeometry(path, 48, radius, 12);
  // Close the two end rings using existing vertices so the swept lead exports
  // as a closed solid even where it disappears inside the connector.
  const indices = Array.from(tube.index.array);
  const end = 48 * 13;
  for (let i = 1; i < 11; i++) indices.push(0, i, i + 1, end, end + i + 1, end + i);
  tube.setIndex(indices);
  kit.mesh(parent, '引线', tube, material);
}

function leadAssembly(root, lower, upper, p, mat, colours, kit) {
  const { mesh, solid, rectangle, hole, frontLC } = kit;
  const R = p.D_out / 2;
  mesh(upper, '弹扣轴座', solid(rectangle(11, 5, 1), 9, 0.3), mat.base, 0, -R - 2, 4.6);
  mesh(lower, '弹扣压柄', solid(rectangle(10, 3, 1), 20, 0.3), mat.steel, 0, -R - 4, 10.1)
    .rotation.x = 0.18;
  mesh(upper, '弹扣转轴', new THREE.CylinderGeometry(2.5, 2.5, 13, 20).rotateZ(Math.PI / 2),
    mat.steel, 0, -R - 2, 4.6);
  const dy = R + 65, dz = R - 2;
  const end = group(root, '端子座', 0, dy, dz);
  end.userData = { terminal: true, side: 1 };
  const sheathEnd = [0, dy, dz - 32];
  insulatedLead(root, [[0, 0, 1], [0, 4, -24], [0, dy * 0.3, -44],
    [0, dy * 0.72, -42], [0, dy - 4, -19], sheathEnd], 4.4, colours.black, kit);
  const wire = colour => new THREE.MeshStandardMaterial({ color: colour, roughness: 0.55 });
  for (const [offset, colour] of [[-2, 0x4fa6d2], [2, 0xd1413b], [-10, 0xeabe39]]) {
    insulatedLead(end, [[0, offset * 0.18, -33], [0, offset * 0.55, -24],
      [0, offset, -16], [0, offset, -8]], 1.15, wire(colour), kit);
  }
  mesh(end, '插头', solid(rectangle(9, 10, 1), 15, 0.3), wire(0xeee6cc), 0, 0, -2.5);
  for (const y of [-2, 2]) mesh(end, '触点', new THREE.BoxGeometry(2.6, 2, 0.3), mat.recess, 0, y, 5);
  const lug = new THREE.Shape();
  lug.absarc(0, 0, 5.2, 0, Math.PI * 2);
  hole(lug, 0, 0, 3.2);
  mesh(end, '接地线耳', solid(lug, 1.4, 0, 20).applyMatrix4(frontLC), mat.steel, 0, -10, 1);
  mesh(end, '压线套', new THREE.CylinderGeometry(2.4, 2.4, 8, 16).rotateX(Math.PI / 2),
    wire(0x407fc3), 0, -10, -7.5);
}

// LK7 outdoor cover, printed p. 42. Four dimensioned values are fixed even
// when the CT is resized. The taper, ribs, wall and snap details are schematic.
function outdoorCover(root, p, mat, kit) {
  const R = 120 / 2, r = 20 / 2, body = 60 / 2, length = 142;
  const hood = group(root, '户外防护罩', 0, p.D_out / 2 + R + 34, p.D_out / 2);
  const rubber = new THREE.MeshStandardMaterial({ color: 0x858b92, roughness: 0.68 });
  const start = -body - 15, end = start + length;
  const section = [
    [r, start], [14, start], [31, -body], [R - 4, -body],
    [R - 1, -body + 1], [R, -body + 4], [R, body - 4],
    [R - 1, body - 1], [R - 4, body], [31, body], [20.5, end - 30],
  ];
  for (let i = 0; i < 5; i++) {
    const a = end - 29 + i * 6, radius = 20 - 1.25 * i;
    section.push([radius + 1.5, a], [radius + 1.5, a + 2], [radius - 1, a + 3]);
  }
  section.push([14, end], [r, end], [r, end - 24], [27, body - 3],
    [R - 4, body - 3], [R - 3, body - 4], [R - 3, -body + 4],
    [R - 4, -body + 3], [28, -body + 3], [r, start + 5], [r, start]);
  const skin = new THREE.LatheGeometry(section.map(([radius, x]) => new THREE.Vector2(radius, x)), 96);
  kit.mesh(hood, '防护罩壳体', skin.rotateZ(-Math.PI / 2), rubber);
  const fastener = new THREE.CylinderGeometry(3.5, 3.5, 15, 24);
  for (const [x, z, w, h] of [[0, R, 60, 15], [46, 30, 38, 28], [74, 22, 21, 14]]) {
    const fin = kit.solid(kit.rectangle(w - 1, h - 1, 2), 14, 0.5).rotateX(Math.PI / 2);
    kit.mesh(hood, '合缝耳板', fin, rubber, x, 0, z);
    for (const side of w > 25 ? [-1, 1] : [0])
      kit.mesh(hood, '护罩扣', fastener, mat.phenolic, x + side * w / 4, 0, z + h / 4);
  }
}

export function buildLK(root, mat, id, p, kit) {
  const spec = specifications.get(id);
  if (!spec) throw new RangeError('未识别的开启式互感器型号');
  const colours = {
    black: kit.product ? new THREE.MeshStandardMaterial({ color: 0x22252c, roughness: 0.43 }) : mat.trim,
    red: kit.product ? new THREE.MeshStandardMaterial({ color: 0xb43131, roughness: 0.36 }) : mat.resin,
  };
  const lower = group(root, '下半环', 0, 0, p.D_out / 2);
  const upper = group(root, '上半环', 0, 0, p.D_out / 2 + p.split_gap);
  // Keep both halves of each latch on the same side of the split.
  lower.rotation.y = Math.PI;
  for (const half of [lower, upper]) {
    casting(half, half === upper, spec, p, colours, kit);
    if (spec.bands) clamps(half, half === upper, spec, p, mat, colours, kit);
  }
  if (spec.blocks) terminalBlocks(root, spec, p, mat, kit);
  else leadAssembly(root, lower, upper, p, mat, colours, kit);
  if (spec.n === 7 && p.hood_count) outdoorCover(root, p, mat, kit);
}
