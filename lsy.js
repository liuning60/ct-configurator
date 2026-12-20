import * as T from 'three';

// Printed pages 69–89, KM-1806049 … KM-1806069. All dimensions in mm.
// The three apertures are centred on X = -pitch, 0, +pitch and Z = axisZ.
// front = [horizontal centres, vertical centres, diameter, lower Z if asymmetric].
// foot = [count per row, pitch, nominal bore, distance from back, row spacing].
function drawing(n, pitch, W, H, THK, D_in, axisZ, options) {
  return { n, id: `LSY${n}-10/${pitch}`, pitch, W, H, THK, D_in, axisZ, ...options };
}

const drawings = [
  drawing(1, 107, 321, 113, 62, 76, 56.5, { clip: [90, 84], rib: 60 }),
  drawing(2, 107, 328, 117, 62, 80, 58.5, { clip: [83, 79, 32], rib: 64 }),
  drawing(3, 115, 338, 115, 55, 78, 57.5, { clip: [83, 98, 33], rib: 61 }),
  drawing(4, 105, 348, 112, 60, 77, 56, { clip: [83, 102, 25], rib: 60 }),
  drawing(5, 127, 368, 122, 62, 80, 58, { clip: [85, 100], rib: 64 }),
  drawing(6, 107, 320, 130, 65, 77, 70.5, {
    front: [292, 88, 10, 26], foot: [2, 107, 8],
    note: '厚度按规格表取 65，另有 75。安装孔按右边距 11 定位。三相孔居中时右边距 14.5，与局部标注 13 有差异。',
  }),
  drawing(7, 107, 318, 130, 77, 75, 60.5, {
    bevel: 18, foot: [2, 145, 8, 19, 40], extra: true, note: '四角切边按图估算，左相采用两组 M5 端子。',
  }),
  drawing(8, 107, 337, 134, 60, 84, 74, {
    baseW: 259, foot: [2, 110, 10, 25],
    note: '照片与正视图上下相反，按正视图将端子置于下方。',
  }),
  drawing(9, 107, 335, 150, 50, 83, 75.5, { foot: [2, 107, 10] }),
  drawing(10, 110, 340, 170, 70, 76, 100, {
    front: [120, 140, 12, 30], step: [30, 20], double: true,
    note: '厚度取 70，另有 116。主体高 170，顶耳另高约 10。沉孔未展开。',
  }),
  drawing(11, 110, 360, 156, 75, 85, 88.5, {
    baseW: 295, foot: [2, 110, 10, 55], right: 90,
    note: '上下边距与孔径合计 156，孔心按上边距 25 定位。底孔按右边距 90 定位。',
  }),
  drawing(12, 120, 380, 160, 60, 83, 93.5, {
    baseW: 308, foot: [2, 148, 8], step: [21, 15], sockets: 4,
    note: '孔心按下边距 52 定位，上下边距与孔径合计比总高多 3。台阶和 M6 接线孔按背视图示意。',
  }),
  drawing(13, 125, 382, 145, 50, 84, 82, {
    baseW: 300, foot: [2, 110, 8], right: 90, note: '底孔按 110 孔距和右边距 90 定位。',
  }),
  drawing(14, 130, 390, 150, 55, 83, 85.5, {
    baseW: 280, note: '总高按规格表取 150，孔心按上边距 23 定位。厚度另有 75。',
  }),
  drawing(15, 135, 440, 184, 78, 82, 103, {
    baseW: 355, foot: [4, 110, 10], step: [15, 15], extra: true,
  }),
  drawing(16, 135, 404, 172, 80, 78, 101, {
    baseW: 304, foot: [3, 120, 10, 35], step: [25, 20], sockets: 6,
    note: '总高取规格表 172，按上边距 32 定位。下边距算得 37，与标注 34 差 3。采用 12 个 M5 孔，另一视图为四组双柱。斜边和台阶深度为示意。',
  }),
  drawing(17, 150, 470, 178, 80, 78, 110, {
    baseW: 370, front: [150, 70, 12, 75], foot: [3, 155, 10, 37], step: [20, 20], extra: true,
    note: '正面安装孔以穿芯孔轴线上下对称排列，底孔采用图示两段 155 孔距。',
  }),
  drawing(18, 150, 460, 162, 85, 83, 81, {
    front: [428, 130, 10], note: '第 68 页规格表为 Ø82，按第 86 页详图取 Ø83。',
  }),
  drawing(19, 150, 462, 162, 85, null, 81, {
    front: [428, 128, 8], note: '按第 87 页详图采用宽 20、高 87 的竖窗。端子按正视图置于上方，照片中朝下。竖窗按壳体高度居中。',
  }),
  drawing(20, 150, 417, 116, 55, 76, 58, {
    front: [383, 84, 10], double: true, note: '按第 88 页详图采用 Ø76 圆孔、六组双柱端子。',
  }),
  drawing(21, 140, 400, 140, 65, 80, 80, {
    baseW: 340, foot: [4, 100, 10], step: [20, 15], sockets: 7,
    note: '按背视图示意下排 Ø8 接线孔，孔数、孔距和弧线需核实。',
  }),
];
const records = new Map(drawings.map(s => [s.id, s]));
const phases = [-1, 0, 1];
const sides = [-1, 1];

function fields(s) {
  const result = [];
  function add(key, label, value, min, max, group = '选型', step = 1) {
    result.push({ key, label, value, min, max, step, unit: 'mm', group });
  }
  if (s.D_in) add('D_in', '穿芯孔径', s.D_in, 40, 130);
  else {
    add('winW', '穿芯孔宽', 20, 10, 96);
    add('winH', '穿芯孔高', 87, 32, 140);
  }
  add('pitch', '相间距', s.pitch, 70, 220);
  add('W', '壳体宽', s.W, 230, 660);
  add('H', '壳体高', s.H, 90, 260);
  add('THK', '壳体厚度', s.THK, 36, 150);
  add('axisZ', '孔中心高', s.axisZ, 30, 190, '结构', 0.5);
  const axisFormula = {
    6: '130 − 21 − 77/2', 7: '23 + 75/2', 8: '32 + 84/2', 9: '150 − 33 − 83/2',
    10: '62 + 76/2', 11: '46 + 85/2', 12: '52 + 83/2', 13: '40 + 84/2',
    14: '44 + 83/2', 15: '184 − 40 − 82/2', 16: '172 − 32 − 78/2',
    20: '20 + 76/2', 21: '140 − 20 − 80/2',
  };
  if (axisFormula[s.n]) result.at(-1).formula = axisFormula[s.n];
  if (s.baseW) add('baseW', '底边宽', s.baseW, 190, 540, '结构');
  if (s.clip) {
    add('clipX', '卡扣横距', s.clip[0], 60, 140, '安装');
    add('clipZ', '卡扣竖距', s.clip[1], 60, 160, '安装');
  }
  if (s.front) {
    add('mountX', '安装孔横距', s.front[0], 70, 550, '安装');
    add('mountZ', '安装孔竖距', s.front[1], 40, 210, '安装');
    const threaded = [6, 10, 18, 19].includes(s.n);
    add('mountD', threaded ? '安装孔公称直径' : '安装孔径', s.front[2], 5, 20, '安装');
    result.at(-1).thread = threaded;
  }
  if (s.foot) {
    add('footPitch', '底孔横距', s.foot[1], 45, 220, '安装');
    const threaded = ![8, 21].includes(s.n);
    add('footD', threaded ? '底孔公称直径' : '底孔直径', s.foot[2], 5, 20, '安装');
    result.at(-1).thread = threaded;
  }
  return result;
}

export const lsyFamilies = drawings.map(s => {
  const parameters = fields(s);
  return {
    id: s.id, name: s.id, series: 'LSY', page: 68 + s.n, summary: s.n <= 5 ? 67 : 68, drawing: `KM-${1806048 + s.n}`,
    description: '三相一体 · ' + (s.clip ? '弹簧卡' : s.D_in ? '三圆孔' : '三竖窗'),
    fields: parameters,
    refKeys: parameters.map(f => f.key).filter(k => k !== 'axisZ' || ![1, 2, 3, 4, 19].includes(s.n)),
    note: (s.note || '') + (s.n <= 4 ? '穿芯孔按壳体高度居中。' : '') +
      (s.clip ? '弹簧卡、加强筋及顶部端子按图示意。' :
        '未注圆角和端子尺寸按图估算。' + (s.foot ? '底孔深度为示意值。' : '')),
  };
});

// The two lower M12 holes of KM-1806058 lie right on the step edge.
// Their upper and lower halves belong to solids of different depths.
function splitHoles(path, p, upper) {
  for (const sign of upper ? sides : [1, -1]) {
    const x = sign * p.mountX / 2;
    const start = upper ? Math.PI : 0;
    path.absarc(x, 30, p.mountD / 2, start, start - Math.PI, true);
  }
}

// Extrude the section in the XZ plane. A short separate bottom rail allows
// real recessed terminal ledges and drillings along Z without boolean cuts.
function rail(s, p) {
  const [height, setback] = s.step || [s.foot ? 3 : 0, 0];
  const width = p.baseW || p.W - (s.n === 10 ? 20 : 2 * (s.bevel || 6));
  return { height, setback, width };
}

function outline(s, p) {
  const { H, W, pitch, axisZ } = p;
  const { height: b, width } = rail(s, p);
  const w = W / 2, x = width / 2;
  const path = new T.Shape();
  const line = (x, z) => path.lineTo(x, z);
  if (s.n === 16) {
    path.moveTo(-x, b);
    line(x, b); line(w, b + 38); line(w, H - 45); line(w - 45, H);
    line(-w + 45, H); line(-w, H - 45); line(-w, b + 38);
  } else if (s.baseW) {
    // Join the taper to the elliptical shoulder at their common tangent.
    const rx = w - pitch, rz = H - axisZ;
    // After increasing H, the bottom taper may need a smaller lower arc.
    const lower = Math.min(rz, axisZ - b - 1);
    const dx = (x - pitch) / rx, dz = (b - axisZ) / lower;
    const angle = Math.atan2(dz, dx) + Math.acos(Math.min(1, 1 / Math.hypot(dx, dz)));
    const half = Math.PI / 2;
    path.moveTo(-x, b);
    line(x, b);
    path.absellipse(pitch, axisZ, rx, lower, angle, 0);
    path.absellipse(pitch, axisZ, rx, rz, 0, half);
    line(-pitch, H);
    path.absellipse(-pitch, axisZ, rx, rz, half, Math.PI);
    path.absellipse(-pitch, axisZ, rx, lower, Math.PI, Math.PI - angle);
  } else if (s.n === 10) {
    path.moveTo(-x, b);
    splitHoles(path, p, true);
    line(x, b); line(w, 40); line(w, H - 10); line(x, H);
    for (const cx of [p.mountX / 2, -p.mountX / 2]) {
      line(cx + 17, H); line(cx + 11, H + 10); line(cx - 11, H + 10); line(cx - 17, H);
    }
    line(-x, H); line(-w, H - 10); line(-w, 40); line(-x, 30);
  } else if (s.bevel) {
    path.moveTo(-x, b);
    line(x, b); line(w, b + s.bevel); line(w, H - s.bevel); line(x, H);
    line(-x, H); line(-w, H - s.bevel); line(-w, b + s.bevel);
  } else {
    const r = s.clip ? 3 : s.n >= 18 ? 10 : 6;
    path.moveTo(-w + r, b);
    line(w - r, b);
    path.absarc(w - r, b + r, r, -Math.PI / 2, 0);
    line(w, H - r);
    path.absarc(w - r, H - r, r, 0, Math.PI / 2);
    line(-w + r, H);
    path.absarc(-w + r, H - r, r, Math.PI / 2, Math.PI);
    line(-w, b + r);
    path.absarc(-w + r, b + r, r, Math.PI, 1.5 * Math.PI);
  }
  path.closePath();
  return path;
}

function mounting(s, p) {
  if (!s.front) return [];
  const low = s.front[3] ?? (p.H - p.mountZ) / 2;
  const shift = s.n === 6 ? (p.W - p.mountX) / 2 - 11 : 0;
  return sides.flatMap(sign => [low, low + p.mountZ].map(z => [shift + sign * p.mountX / 2, z]));
}

function bottomHoles(s, p) {
  if (!s.foot) return [];
  const [count, , , offset = p.THK / 2, gap] = s.foot;
  const rows = gap ? [offset, offset + gap] : [offset];
  const span = (count - 1) * p.footPitch;
  let start = -span / 2;
  if (s.right) start = p.baseW / 2 - s.right - span;
  if (s.n === 6) start = p.W / 2 - 106 - span;
  if (s.n === 17) start = 25 - p.baseW / 2;
  return rows.flatMap(row => Array.from({ length: count }, (_, i) =>
    [start + i * p.footPitch, p.THK / 2 - row]));
}

// Positive inside, negative outside. Sampling also checks the sloped and
// curved portions of the shell instead of relying on its bounding box.
function clearance(points, x, z) {
  const point = new T.Vector2(x, z);
  let inside = false, minimum = Infinity;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    const edge = b.clone().sub(a);
    if (edge.lengthSq() === 0) continue;
    const t = point.clone().sub(a).dot(edge) / edge.lengthSq();
    minimum = Math.min(minimum, edge.multiplyScalar(Math.max(0, Math.min(t, 1))).add(a).distanceTo(point));
    if ((a.y > z) !== (b.y > z) && x < a.x + (z - a.y) * (b.x - a.x) / (b.y - a.y)) inside = !inside;
  }
  return inside ? minimum : -minimum;
}

export function validateLSY(id, p, errors, warnings) {
  const s = records.get(id);
  const { W, H, THK, pitch, axisZ, D_in, winW, winH, baseW } = p;
  const w = (D_in || winW) / 2, h = (D_in || winH) / 2;
  const base = rail(s, p);
  if (pitch < 2 * w + 3) errors.push('相邻穿芯孔间距不足，请增大相间距或减小孔宽');
  if (W / 2 < pitch + w + 3) errors.push('两侧穿芯孔过于靠近外缘，请增大壳体宽或减小相间距');
  if (axisZ + h > H - 3 || axisZ - h < base.height + 3) errors.push('穿芯孔超出壳体，请调整孔中心高或壳体高');
  if (baseW && (baseW > W - 8 || baseW < 2 * pitch)) errors.push('底边宽应至少为两倍相间距，并比壳体宽小 8 mm 以上');
  if (s.n === 16 && H <= 115) errors.push('壳体高度不足以容纳两侧斜边');
  if (s.n === 10 && p.mountX > W - 58) errors.push('吊耳超出顶边，请减小安装孔横距');
  if (errors.length) return;

  const contour = outline(s, p).getPoints(32);
  if (D_in && clearance(contour, pitch, axisZ) < w + 2) errors.push('外侧穿芯孔距斜边或圆弧太近');
  for (const [x, z] of mounting(s, p)) {
    const r = p.mountD / 2;
    if (!(s.n === 10 && z === 30) && clearance(contour, x, z) < r + 1) {
      errors.push('安装孔超出壳体，请调整安装孔距、孔径或外形尺寸');
      break;
    }
    const dx = Math.min(...phases.map(i => Math.abs(x - i * pitch)));
    const dz = Math.abs(z - axisZ);
    const gap = D_in ? Math.hypot(dx, dz) - w : Math.hypot(Math.max(0, dx - w), Math.max(0, dz - h));
    if (gap < r + 1.5) {
      errors.push('安装孔与穿芯孔干涉，请调整安装孔距');
      break;
    }
  }
  const limit = p.footD / 2 + 1;
  if (bottomHoles(s, p).some(([x, y]) => Math.abs(x) + limit > base.width / 2 ||
    y + limit > THK / 2 || y - limit < -THK / 2 + base.setback)) {
    errors.push('底孔越过底边或接线台阶，请调整底孔横距、底宽或壳体厚度');
  }
  if (s.clip) {
    const span = s.clip[2] ? 1.5 * p.clipX + s.clip[2] : p.clipX / 2;
    if (p.clipZ > H - 9 || span > W / 2 - 5) errors.push('卡扣超出壳体，请减小卡扣间距');
    if (p.clipZ + 3 < D_in || p.clipX < D_in) warnings.push('请核对弹簧卡与中相穿芯孔之间的间隙');
  } else if (!s.step && (s.n === 19 ? H - axisZ : axisZ) - h < 19) {
    errors.push('穿芯孔与端子侧边缘之间需预留至少 19 mm');
  }
  if (s.sockets) {
    if (s.n === 12 && 2 * pitch + 48 > base.width) errors.push('端子超出底边，请增大底边宽或减小相间距');
  } else if (!s.clip) {
    const seat = terminalProfile(s, p);
    const centres = terminalLayout(s, p);
    const span = Math.max(...centres.map(Math.abs)) + seat.w / 2;
    if (span > (s.step ? base.width : W) / 2 || centres.some((x, i) => i && x - centres[i - 1] < seat.w)) {
      errors.push('端子座重叠或超出壳体，请调整相间距或底边宽');
    }
    const collision = mounting(s, p).some(([x, z]) => centres.some(cx =>
      Math.hypot(Math.max(0, Math.abs(x - cx) - seat.w / 2),
        Math.max(0, Math.abs(z - seat.z) - seat.h / 2)) < p.mountD / 2));
    if (collision) errors.push('端子座与安装孔相交，请调整安装孔距');
  }
}

export function metricsLSY(id, p) {
  const s = records.get(id);
  const section = Math.abs(T.ShapeUtils.area(outline(s, p).getPoints(48)));
  const base = rail(s, p);
  const circle = d => Math.PI * d * d / 4;
  const opening = p.D_in ? `3×Ø${p.D_in}` : `3×(${p.winW} × ${p.winH})`;
  const windowArea = p.D_in ? circle(p.D_in) : p.winW * p.winH;
  const mountingArea = s.front ? (s.n === 10 ? 2 : 4) * circle(p.mountD) : 0;
  const lowerArea = base.width * (p.THK - base.setback)
    - (s.foot ? bottomHoles(s, p).length * circle(p.footD) : 0);
  const halfHoles = s.n === 10 ? circle(p.mountD) * (p.THK - base.setback) : 0;
  const volume = ((section - 3 * windowArea - mountingArea) * p.THK + lowerArea * base.height - halfHoles) / 1000;
  return { volume, weight: volume * 3.5 / 1000, opening };
}

function terminalLayout(s, p) {
  const { pitch, W } = p;
  if (s.clip) {
    const ratios = [[-.454, -.235, .454], [-.454, -.23, .454], [-.432, -.20, .432],
      [-.42, -.22, .42], [-.375, -.11, .375]];
    return ratios[s.n - 1].map(fraction => W * fraction);
  }
  if (s.double) return phases.flatMap(i => sides.map(sign => i * pitch + sign * (s.n === 10 ? 21 : 16)));
  if (s.extra) {
    const offset = s.n === 7 ? 16 : s.n === 17 ? 17 : 20;
    return [-pitch - offset, -pitch + offset, offset, pitch + (s.n === 7 ? offset : 0)];
  }
  return [-pitch, 0, pitch];
}

function terminalProfile(s, p) {
  const m5 = s.clip || [6, 7, 15, 16, 20].includes(s.n);
  const small = m5 && s.n !== 15;
  const w = small ? 30 : s.n === 17 ? 34 : 38;
  const h = small ? 16 : s.n === 15 ? 15 : 19;
  const below = p.axisZ - (p.D_in || p.winH) / 2;
  const z = s.n === 19 ? p.H - Math.min(22, (p.H - p.axisZ - p.winH / 2) / 2)
    : s.step ? s.step[0] / 2 : Math.min(22, below / 2);
  return { m5, small, w, h, z };
}

function terminalBlocks(root, mat, s, p, kit) {
  const { mesh, rectangle, solid, hole, fastenerPair, frontBH } = kit;
  const { m5, small, w, h, z } = terminalProfile(s, p);
  const { setback, width } = rail(s, p);
  const centres = s.n === 12 ? [-p.pitch - 11, -p.pitch + 23, 0, p.pitch] :
    s.sockets ? Array.from({ length: s.sockets }, (_, i) =>
    (i - (s.sockets - 1) / 2) * (width - 52) / s.sockets) : terminalLayout(s, p);
  for (const x of centres) {
    const block = new T.Group();
    block.name = '端子座';
    block.userData.terminal = true;
    root.add(block);
    if (s.clip) {
      block.position.set(x, 0, p.H);
      block.rotation.z = Math.PI / 2;
    } else {
      block.setRotationFromMatrix(frontBH);
      block.position.set(x, -p.THK / 2 + setback, z);
    }
    if (s.sockets) {
      const r = s.n === 21 ? 4 : m5 ? 2.5 : 3;
      const ring = new T.Shape();
      ring.absarc(0, 0, r + 1.5, 0, 2 * Math.PI);
      hole(ring, 0, 0, r);
      for (const sign of sides) {
        const centre = sign * (s.n === 12 ? 8.5 : (width - 52) / (4 * s.sockets));
        mesh(block, '嵌件', solid(ring, 1, .14, 12), mat.washer, centre, 0, .5);
        mesh(block, '接线孔底', new T.CylinderGeometry(r, r, .35, 24).rotateX(Math.PI / 2),
          mat.phenolic, centre, 0, .175);
      }
    } else {
      mesh(block, '绝缘座', solid(rectangle(w - 1, h - 1, 1.6), 6, .5), mat.phenolic, 0, 0, 3);
      mesh(block, '隔片', solid(rectangle(1.6, h - 2, .6), 3, .2), mat.phenolic, 0, 0, 7.5);
      fastenerPair(block, mat, small ? 14 : 21, 6, m5 ? 10 : 12, 4);
    }
  }
}

function springClips(root, mat, s, p, kit) {
  const { W, H, THK, clipX, clipZ } = p;
  const { mesh, solid, rectangle } = kit;
  const x = clipX / 2, front = -THK / 2;
  const anchors = s.clip[2] ? [x, x + s.clip[2], 3 * x + s.clip[2]] : [x];
  for (const sign of sides) {
    const z = (H + sign * clipZ) / 2;
    const edge = sign > 0 ? H + 1.1 : 1.1;
    const spring = new T.Group();
    spring.name = '不锈钢弹簧卡';
    root.add(spring);
    for (const side of sides) {
      for (const cx of anchors) {
        mesh(spring, '卡柱', new T.CylinderGeometry(4, 4, 3, 28), mat.resin,
          side * cx, front - 1.5, z);
      }
      const back = THK / 2 + 1.5;
      mesh(spring, '边角筋', solid(rectangle(20, 3, .6), 3), mat.resin, side * (W / 2 - 15),
        back, (H + sign * (H - 12)) / 2);
      if (sign > 0) mesh(spring, '加强筋', solid(rectangle(3, 3, .6), s.rib), mat.resin,
        side * (W / 2 - 6), back, H / 2);
    }
    const fy = front - 2, by = THK / 2 + 1;
    const wire = new T.CurvePath();
    const point = (a, b, c) => new T.Vector3(a, b, c);
    const run = (from, to) => wire.add(new T.LineCurve3(from, to));
    const end = (i, y) => point(i * (x + 5), y, edge);
    run(end(-1, by), end(-1, fy));
    const bend = z - sign * Math.min(4, clipZ / 10);
    const points = [[-x - 5, edge], [-x - 5, z], [-x, bend - sign], [-x + 7, bend],
      [0, z + sign * 4], [x - 7, bend], [x, bend - sign], [x + 5, z], [x + 5, edge]];
    wire.add(new T.CatmullRomCurve3(points.map(([a, b]) => point(a, fy, b))));
    run(end(1, fy), end(1, by));
    const tube = new T.TubeGeometry(wire, 120, 1, 8);
    const indices = Array.from(tube.index.array);
    for (let j = 1; j < 7; j++) {
      const last = 120 * 9;
      indices.push(0, j, j + 1, last, last + j + 1, last + j);
    }
    tube.setIndex(indices);
    mesh(spring, '弹簧丝', tube, mat.steel);
  }
}

// Use separate face and sleeve colours without adding a second skin over the
// casting. The renderer and assembly editor expect one material per mesh.
function finish(geo, s, material, product) {
  if (!product) return material;
  const resin = material.clone();
  if (s.clip || s.n === 21) {
    resin.color.set(s.clip ? 0xe7e6df : 0xd9654c);
    return resin;
  }
  const red = new T.Color(0xa42e23), grey = new T.Color(0xb2b1ad);
  const normals = geo.attributes.normal;
  const rgb = new T.BufferAttribute(new Float32Array(3 * normals.count), 3);
  for (let i = 0; i < normals.count; i++) {
    const color = Math.abs(normals.getY(i)) > .7 ? red : grey;
    rgb.setXYZ(i, color.r, color.g, color.b);
  }
  geo.setAttribute('color', rgb);
  resin.color.set(0xffffff);
  resin.vertexColors = true;
  return resin;
}

export function buildLSY(root, mat, id, p, kit) {
  const { mesh, rectangle, hole, solid, frontBH, product } = kit;
  const s = records.get(id);
  const body = new T.Group();
  body.name = '壳体';
  root.add(body);
  const shape = outline(s, p);
  for (const phase of phases) {
    const x = phase * p.pitch;
    if (p.D_in) hole(shape, x, p.axisZ, p.D_in / 2);
    else shape.holes.push(rectangle(p.winW, p.winH, 1, x, p.axisZ));
  }
  for (const [x, z] of mounting(s, p)) {
    if (s.n !== 10 || z > 30) hole(shape, x, z, p.mountD / 2);
  }
  // The bevel is inset at both end faces. Sidewalls retain the nominal
  // dimensions, including the bore diameter. Keep the split M12 seat flat.
  const bevel = s.n === 10 ? 0 : .65;
  const geo = new T.ExtrudeGeometry(shape, {
    depth: p.THK - 2 * bevel, curveSegments: 36,
    bevelEnabled: bevel > 0, bevelSize: bevel, bevelOffset: -bevel,
    bevelThickness: bevel, bevelSegments: 2,
  }).translate(0, 0, bevel - p.THK / 2).applyMatrix4(frontBH);
  const resin = finish(geo, s, mat.resin, product);
  mesh(body, '浇注体', geo, resin);
  const { width, height, setback } = rail(s, p);
  if (s.n === 10) {
    const face = new T.Shape();
    face.moveTo(-width / 2, 0);
    face.lineTo(width / 2, 0); face.lineTo(width / 2, height);
    splitHoles(face, p, false);
    face.lineTo(-width / 2, height);
    face.closePath();
    const foot = solid(face, p.THK - setback, 0, 48).applyMatrix4(frontBH);
    mesh(body, '接线台阶', foot, finish(foot, s, mat.resin, product), 0, setback / 2);
  } else if (height) {
    const base = rectangle(width, p.THK - setback, .6, 0, setback / 2);
    for (const [x, y] of bottomHoles(s, p)) hole(base, x, y, p.footD / 2);
    const foot = solid(base, height, 0, 24);
    mesh(body, '底部台阶', foot, finish(foot, s, mat.resin, product), 0, 0, height / 2);
  }
  terminalBlocks(root, mat, s, p, kit);
  if (s.clip) springClips(root, { ...mat, resin }, s, p, kit);
}
