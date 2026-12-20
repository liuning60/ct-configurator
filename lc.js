import * as THREE from 'three';

// Printed pages 13–20. Dimensions in mm. The manual dimensions the bore,
// casing and mounting pattern. Terminal offsets and mould profiles are estimates.
const spec = {
  'LC1-10': { d: [82, 30, 30], h: 46, foot: 40, offset: 17, pitch: 19, pad: 8, name: '平底 · 单座 M5' },
  'LC2-10': { d: [85, 55, 50], offset: 7.5, pitch: 18, pad: 0, name: '圆环 · 直装 M5' },
  'LC3-10': { d: [110, 50, 55], offset: 16, pitch: 22, pad: 6, name: '圆环 · 单座 M6' },
  'LC4-10': { d: [110, 50, 100], offset: 14, pitch: 22, pad: 6, pair: [51, 40], name: '圆环 · 双座 M6' },
  'LC5-10': { d: [100, 45, 40], h: 69, foot: 45, plate: 40, rise: 8, offset: 17, pitch: 22, pad: 8, name: '短筒 · 折弯板单座' },
  'LC6-10': { d: [100, 45, 85], h: 69, foot: 45, plate: 80, rise: 8, offset: 12, pitch: 22, pad: 6, pair: [40, 54], name: '折弯板 · 双座 M6' },
  'LC7-10': { d: [120, 45, 67], h: 86, foot: 51, plate: 40, rise: 8, offset: 21, pitch: 22, pad: 9, name: '高底座 · 单座 M6' },
  'LC8-10': { d: [130, 45, 100], h: 94, foot: 58, plate: 80, rise: 9, offset: 23, pitch: 22, pad: 7, pair: [30, 55], name: '高底座 · 双座 M6' },
};

// Neutral shell and resin colour samples from the manual's product photos.
// Lighting, exposure and the finish of the real casting affect their appearance.
const palette = {
  'LC1-10': [0x312f30, 0x6b0d0d],
  'LC2-10': [0x29292b, 0x973332],
  'LC3-10': [0xe4e2d8, 0x9d4e53],
  'LC4-10': [0xe4e2d8, 0xa74a4a],
  'LC5-10': [0x909092, 0x99231f],
  'LC6-10': [0x919191, 0x8c1c1b],
  'LC7-10': [0x888888, 0x881a19],
  'LC8-10': [0x868688, 0x851718],
};

export const lcFamilies = Object.entries(spec).map(([id, s], i) => {
  const fields = [];
  function add(key, label, value, min, max, step = 1, group = '选型', unit = 'mm') {
    fields.push({ key, label, value, min, max, step, group, unit });
  }
  add('D_out', '环体外径', s.d[0], 60, 340);
  add('D_in', '穿芯孔径', s.d[1], 20, 280);
  add('W_ax', '轴向厚度', s.d[2], 20, 240);
  if (s.h) add('H_core', '环心高度', s.h, 40, 340);
  else add('baseZ', '环底悬空', 0, 0, 30, 1, '结构');
  if (s.plate) {
    add('plate_L', '底板长', 118, 60, 420);
    add('plate_W', '底板宽', s.plate, 20, 220);
    add('pitch_X', '长圆孔中心距', 95, 30, 400);
    add('plate_t', '底板厚', 1.5, 0.5, 16, 0.5, '结构');
    add('rise', '折弯板顶高', s.rise, 4, 25, 0.5, '结构');
    fields.at(-1).formula = s.h + ' − ' + (s.h - s.rise);
  }
  if (s.foot) {
    add('neck_w_bot', '颈部底宽', s.foot, 20, 160, 1, '结构');
    add('neck_t', '颈部厚度', s.d[2], 10, 240, 1, '结构');
  }
  if (s.pair) {
    add('term_az', '端子方位角', s.pair[0], 10, 170, 1, '端子', '°');
    add('term_rc', '端子径向半径', 0, 0, 160, 0.5, '端子');
    add('term_tilt', '端子倾角', s.pair[1], 0, 90, 1, '端子', '°');
  } else {
    add('term_az0', '端子方位角', 90, 0, 180, 1, '端子', '°');
    add('term_rc0', '端子径向半径', 0, 0, 160, 0.5, '端子');
    add('term_up', '端子朝向', -1, -1, 1, 2, '端子', '');
  }
  add('term_stud_sp', '接线柱中心距', s.pitch, 4, 36, 0.5, '端子');
  const refKeys = ['D_out', 'D_in', 'W_ax'];
  if (s.h) refKeys.push('H_core');
  if (s.plate) {
    refKeys.push('plate_L', 'pitch_X', 'rise');
    if (id !== 'LC5-10') refKeys.push('plate_W');
  }
  const note = [
    '平底宽度、颈部厚度和 M5 端子座按图示意。',
    '两只 M5 柱直接安装，柱距、位置和突出高度按图示意。',
    '按正视图将 M6 端子置于下方，孔壁小凸筋省略。',
    '两组 M6 端子按正视图对称布置。',
    '轴厚可按每圈 15 mm 加高。折弯高按 69−61 计算，板宽暂取轴厚。',
    '轴厚可按每圈 15 mm 加高。折弯高按 69−61 计算。',
    '折弯高按 86−78 计算，长圆孔参照同系列取 15 × 11 mm。',
    '孔径按标注 Ø45，折弯高按 94−85 计算。',
  ][i];
  const estimate = s.plate ? '板厚、颈部轮廓、端子尺寸和位置为示意。'
    : s.pad ? '座体尺寸、端子位置和柱距为示意。' : '';
  return { id, name: id, series: 'LC', description: s.name, drawing: 'KM-180600' + (i + 1),
    page: i + 13, fields, refKeys, note: note + estimate };
});

const rad = THREE.MathUtils.degToRad;
const core = p => p.H_core ?? p.baseZ + p.D_out / 2;
const studSize = s => s.pitch < 20 ? 10 : 12;
const padWidth = s => s.pitch < 20 ? 30 : 39;
const padHeight = s => s.pitch < 20 ? 16 : 19;

export function terminalRadius(id, p) {
  return (p.term_rc ?? p.term_rc0) || p.D_in / 2 + spec[id].offset;
}

function terminalCenter(id, p) {
  const radius = terminalRadius(id, p);
  const a = rad(p.term_az ?? p.term_az0);
  return [radius * Math.cos(a), (p.term_up ?? -1) * radius * Math.sin(a)];
}

export function validateLC(id, p, errors, warnings) {
  const s = spec[id], R = p.D_out / 2, r = p.D_in / 2;
  if (r >= R) errors.push('穿芯孔径必须小于环体外径');
  else if (R - r < 5) errors.push('环体单边壁厚不能小于 5 mm');
  if (s.foot) {
    if (p.H_core - R < (p.rise ?? 0)) errors.push('环体与底板重叠，请增大环心高度或减小外径');
    if (p.neck_w_bot >= p.D_out) errors.push('颈部底宽须小于环体外径');
    if (p.neck_t > p.W_ax) warnings.push('颈部厚度超过轴向厚度，按轴向厚度建模');
  }
  if (s.plate) {
    if (p.plate_t >= p.rise) errors.push('底板厚度须小于折弯板顶高');
    if (p.pitch_X + 15 >= p.plate_L || p.pitch_X <= 61) errors.push('安装孔距须让 15 mm 长圆孔完整落在两侧平板上');
    if (p.neck_w_bot < 36 || p.neck_t < p.plate_W) warnings.push('折弯板中部伸出颈部，请核实安装面');
    if (s.pair && p.plate_W < 60) warnings.push('窄板的 M6 轴向孔距已随板宽缩小');
  }
  if (p.term_stud_sp < studSize(s)) errors.push('接线柱中心距不能小于柱头直径 ' + studSize(s) + ' mm');
  if (s.pad && p.term_stud_sp + studSize(s) > padWidth(s)) warnings.push('接线柱头伸出端子座边缘');
  const rc = terminalRadius(id, p);
  if (rc <= r || rc >= R) errors.push('端子中心需位于环壁内，请调整端子径向半径或环体尺寸');
  if (errors.length) return;
  const [y, z] = terminalCenter(id, p);
  if (!s.pad) {
    for (const side of [-1, 1]) {
      const dist = Math.hypot(y + side * p.term_stud_sp / 2, z);
      if (dist - 5 < r || dist + 5 > R) {
        warnings.push('M5 柱头超出环壁，请核对径向位置');
        break;
      }
    }
    return;
  }
  const c = Math.cos(rad(p.term_tilt ?? 0)), sn = Math.sin(rad(p.term_tilt ?? 0));
  const hw = padWidth(s) / 2, hh = padHeight(s) / 2;
  if (s.pair && Math.abs(y) < hw * c + hh * sn) errors.push('两侧端子座重叠，请调整方位角或径向半径');
  const u = Math.abs(y * c + z * sn), v = Math.abs(z * c - y * sn);
  if (Math.hypot(Math.max(0, u - hw), Math.max(0, v - hh)) < r - 1e-8) warnings.push('端子座侵入穿芯孔的投影范围');
  if (Math.hypot(u + hw, v + hh) > R && !(s.foot && z < 0 && Math.abs(y) + hw <= p.neck_w_bot / 2)) {
    warnings.push('端子座局部伸出环体外缘');
  }
}

// The lower profile replaces a circular segment with a short tapered foot.
function footProfile(p) {
  const R = p.D_out / 2, h = p.H_core - (p.rise ?? 0);
  const half = p.neck_w_bot / 2;
  const y = Math.max(R * 0.63, half + (R - half) * 0.22);
  const down = Math.sqrt(R * R - y * y);
  const angle = Math.acos(y / R);
  const area = (y + half) * (h - down) - (R * R * Math.asin(y / R) - down * y);
  return { half, y, h, angle, down, area };
}

export function metricsLC(id, p) {
  const s = spec[id], pi = Math.PI;
  let volume = pi * (p.D_out ** 2 - p.D_in ** 2) / 4 * p.W_ax;
  if (s.foot) volume += footProfile(p).area * Math.min(p.W_ax, p.neck_t);
  if (s.plate) {
    const developed = p.plate_L - 10 + 2 * Math.hypot(5, p.rise - p.plate_t);
    const slots = 2 * (11 * 4 + pi * 5.5 ** 2), bolts = (s.pair ? 6 : 2) * pi * 3 ** 2;
    volume += (developed * p.plate_W - slots - bolts) * p.plate_t;
  }
  const terminal = padWidth(s) * padHeight(s) * s.pad + 2 * pi * (studSize(s) / 2) ** 2 * 3;
  volume = (volume + (s.pair ? 2 : 1) * terminal) / 1000;
  return { volume, weight: volume * 3.5 / 1000, opening: 'Ø' + p.D_in };
}

function casting(root, mat, id, p, kit) {
  const s = spec[id], R = p.D_out / 2, r = p.D_in / 2, depth = p.W_ax;
  const [wall, red] = palette[id].map(hex => new THREE.Color(hex));
  const material = kit.product
    ? new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.41 })
    : mat.resin;
  function add(geo, x, name, parent = root) {
    if (kit.product) {
      const vertices = geo.attributes.position;
      const colors = new Float32Array(vertices.count * 3);
      for (let i = 0; i < vertices.count; i += 3) {
        const face = [i, i + 1, i + 2].every(j => Math.abs(Math.abs(vertices.getX(j) + x) - depth / 2) < 0.001)
          && Math.abs(geo.attributes.normal.getX(i)) > 0.95;
        for (let j = i; j < i + 3; j++) (face ? red : wall).toArray(colors, j * 3);
      }
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    }
    const part = kit.mesh(parent, name, geo, material, x, 0, parent === root ? core(p) : 0);
    if (!kit.product && x >= 0 && (x > 0 || !s.foot || p.neck_t >= depth)) {
      const h = Math.min(11, (R - r) * 0.38);
      kit.nameplate(part, id, depth / 2 - x, -(p.term_up ?? -1) * (R + r) / 2, 3.1 * h, h, 'x');
    }
    return part;
  }
  if (!s.foot) {
    add(kit.annularCasting(R, r, depth), 0, '环体');
    return;
  }
  const { half, y, h, down, angle } = footProfile(p);
  const shape = new THREE.Shape();
  shape.moveTo(-half, -h);
  shape.lineTo(half, -h);
  shape.lineTo(y, -down);
  // Split at cardinal points so the nominal envelope survives tessellation.
  for (const [a, b] of [[-angle, 0], [0, Math.PI / 2], [Math.PI / 2, Math.PI], [Math.PI, Math.PI + angle]]) {
    shape.absarc(0, 0, R, a, b);
  }
  shape.closePath();
  kit.hole(shape, 0, 0, r);
  const neck = Math.min(depth, p.neck_t);
  const body = add(kit.solid(shape, neck, 0, 48).applyMatrix4(kit.frontLC), 0, '环体');
  const extra = (depth - neck) / 2;
  if (extra > 0) {
    const ring = new THREE.Shape();
    ring.absarc(0, 0, R, 0, 2 * Math.PI);
    kit.hole(ring, 0, 0, r);
    for (const sign of [-1, 1]) add(kit.solid(ring, extra, 0, 48).applyMatrix4(kit.frontLC),
      sign * (depth - extra) / 2, '环体端部', body);
  }
}

// The upper bridge is 36 wide, then two 5 mm sloping bends lead to the feet.
// Cut the apertures in each flat strip before folding and omit mating faces.
function basePlate(root, mat, p, pair, kit) {
  const { plate_L: L, plate_W: W, plate_t: t, rise } = p;
  const limits = [-L / 2, -23, -18, 18, 23, L / 2];
  const positions = [];
  for (let section = 0; section < 5; section++) {
    const lo = limits[section], hi = limits[section + 1];
    const strip = new THREE.Shape();
    strip.moveTo(-W / 2, lo);
    strip.lineTo(W / 2, lo);
    strip.lineTo(W / 2, hi);
    strip.lineTo(-W / 2, hi);
    strip.closePath();
    if (section === 0 || section === 4) {
      const y = (section ? 1 : -1) * p.pitch_X / 2;
      const slot = new THREE.Path();
      slot.absarc(0, y + 2, 5.5, 0, Math.PI);
      slot.absarc(0, y - 2, 5.5, Math.PI, 2 * Math.PI);
      slot.closePath();
      strip.holes.push(slot);
    } else if (section === 2) {
      const dx = Math.min(25, W / 2 - 5);
      const rows = pair ? [-dx, 0, dx] : [Math.max(0, W / 2 - 15)];
      for (const x of rows) for (const y of [-12.5, 12.5]) kit.hole(strip, x, y, 3);
    }
    const geo = kit.solid(strip, t, 0, 16);
    const v = geo.attributes.position;
    for (let i = 0; i < v.count; i += 3) {
      const y0 = v.getY(i);
      if ((Math.abs(y0) === 18 || Math.abs(y0) === 23) && y0 === v.getY(i + 1) && y0 === v.getY(i + 2)) continue;
      for (let j = i; j < i + 3; j++) {
        const y = v.getY(j);
        const dz = THREE.MathUtils.clamp((23 - Math.abs(y)) / 5, 0, 1) * (rise - t);
        positions.push(v.getX(j), y, v.getZ(j) + t / 2 + dz);
      }
    }
    geo.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  const metal = kit.product ? new THREE.MeshStandardMaterial({ color: 0xc3b47a, metalness: 0.56, roughness: 0.41 }) : mat.base;
  kit.mesh(root, '底板', geo, metal);
}

function terminalAssembly(root, mat, id, p, kit) {
  const s = spec[id];
  const [y, z] = terminalCenter(id, p);
  const g = new THREE.Group();
  g.userData = { terminal: true, side: 1 };
  g.name = s.pair ? '端子座' : '端子排';
  g.position.set(p.W_ax / 2, y, core(p) + z);
  g.rotation.x = rad(p.term_tilt ?? 0);
  root.add(g);
  const face = new THREE.Group();
  face.setRotationFromMatrix(kit.frontLC);
  g.add(face);
  if (s.pad) {
    const h = padHeight(s);
    const pad = kit.rectangle(padWidth(s) - 0.8, h - 0.8, 1.5);
    kit.mesh(face, '端子底座', kit.solid(pad, s.pad, 0.4), mat.phenolic, 0, 0, s.pad / 2);
    const boss = kit.rectangle(5.8, h - 1.6, 0.6);
    kit.hole(boss, 0, 0, 2.3);
    kit.mesh(face, '隔片', kit.solid(boss, 3, 0.15), mat.phenolic, 0, 0, s.pad + 1.5);
    const insert = new THREE.Shape();
    insert.absarc(0, 0, 2.1, 0, Math.PI * 2);
    kit.hole(insert, 0, 0, 1.35);
    kit.mesh(face, '嵌件', kit.solid(insert, 3.1, 0, 16), mat.washer, 0, 0, s.pad + 1.55);
  }
  kit.fastenerPair(face, mat, p.term_stud_sp, s.pad, studSize(s), s.pad ? 4 : 3.5);
  if (s.pair) {
    const other = g.clone();
    other.userData.side = -1;
    other.position.y *= -1;
    other.rotation.x *= -1;
    root.add(other);
  }
}

export function buildLC(root, mat, id, p, kit) {
  casting(root, mat, id, p, kit);
  if (spec[id].plate) basePlate(root, mat, p, spec[id].pair, kit);
  terminalAssembly(root, mat, id, p, kit);
}
