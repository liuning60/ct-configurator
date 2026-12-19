// Lengths are in mm, angles in degrees. A terminal radius of 0 selects the drawing's automatic offset.
function field(key, label, group, value, min, max, step = 1, unit = 'mm') {
  return { key, label, group, value, min, max, step, unit };
}

export const families = [
  {
    id: 'LC6-10',
    name: 'LC6-10',
    description: '带底板 · 圆形穿芯',
    fields: [
      field('D_out', '环体外径', '选型', 100, 60, 320),
      field('D_in', '穿芯孔径', '选型', 45, 20, 260),
      field('W_ax', '轴向厚度', '选型', 85, 20, 220),
      field('H_core', '环心高度', '选型', 71, 40, 340),
      field('plate_L', '底板长', '选型', 118, 60, 420),
      field('plate_W', '底板宽', '选型', 36, 20, 220),
      field('pitch_X', '安装孔距', '选型', 95, 30, 400),
      field('plate_t', '底板厚', '结构', 4, 2, 16, 0.5),
      field('neck_w_bot', '颈部底宽', '结构', 36, 20, 160),
      field('neck_t', '颈部厚度', '结构', 36, 10, 120),
      field('term_az', '端子方位角', '端子', 50, 10, 170, 1, '°'),
      field('term_rc', '端子径向半径', '端子', 0, 0, 120, 0.5),
      field('term_tilt', '端子倾角', '端子', 60, 0, 90, 1, '°'),
      field('term_stud_sp', '接线柱中心距', '端子', 13, 4, 24, 0.5),
    ],
  },
  {
    id: 'LC3-10',
    name: 'LC3-10',
    description: '无底板 · 圆形穿芯',
    fields: [
      field('D_out', '环体外径', '选型', 110, 60, 340),
      field('D_in', '穿芯孔径', '选型', 50, 20, 280),
      field('W_ax', '轴向厚度', '选型', 55, 20, 240),
      field('baseZ', '环底悬空', '结构', 4, 0, 30),
      field('term_az0', '端子方位角', '端子', 90, 0, 180, 1, '°'),
      field('term_rc0', '端子径向半径', '端子', 0, 0, 140, 0.5),
      field('term_up', '端子朝向', '端子', 1, -1, 1, 2, ''),
    ],
  },
  {
    id: 'BH8-0.66/100',
    name: 'BH8-0.66/100',
    description: '低压 · 矩形穿芯',
    fields: [
      field('W', '壳体宽', '选型', 129, 70, 260),
      field('H', '壳体高', '选型', 107, 60, 260),
      field('THK', '壳体厚度', '选型', 50, 30, 90),
      field('WIN_T', '距上边', '穿芯孔', 39.5, 5, 160, 0.5),
      field('WIN_B', '距下边', '穿芯孔', 35.5, 5, 160, 0.5),
      field('WIN_L', '距左边', '穿芯孔', 13.5, 4, 120, 0.5),
      field('WIN_R', '距右边', '穿芯孔', 13.5, 4, 120, 0.5),
      field('P', '四角孔边距', '结构', 6, 4, 30, 0.5),
      field('boxW', '接线盒宽', '结构', 60, 30, 140),
      field('boxD', '接线盒深', '结构', 40, 20, 100),
      field('m6cc', 'M6 中心距', '结构', 40, 16, 100),
    ],
  },
];

const byId = new Map(families.map(f => [f.id, f]));
const radians = degrees => degrees * Math.PI / 180;

export function defaults(id) {
  const family = byId.get(id);
  if (!family) throw new RangeError('未识别的互感器型号');
  return Object.fromEntries(family.fields.map(f => [f.key, f.value]));
}

export function validate(id, p) {
  const family = byId.get(id);
  const errors = [];
  const warnings = [];
  if (!family) return { errors: ['未识别的互感器型号'], warnings };
  if (!p || typeof p !== 'object' || Array.isArray(p)) {
    return { errors: ['参数格式不正确'], warnings };
  }
  if (Object.keys(p).some(key => !family.fields.some(f => f.key === key))) {
    errors.push('参数中包含此型号不支持的字段');
  }
  for (const { key, label, min, max, step, unit } of family.fields) {
    const value = p[key];
    if (!Object.prototype.hasOwnProperty.call(p, key) || !Number.isFinite(value)) {
      errors.push(`${label}需要有效数字`);
    } else if (value < min || value > max) {
      errors.push(`${label}应在 ${min}–${max}${unit ? ' ' + unit : ''} 之间`);
    } else if (!Number.isInteger((value - min) / step)) {
      errors.push(key === 'term_up' ? '端子朝向只允许上方或下方' : `${label}的调整步长为 ${step} ${unit}`);
    }
  }
  if (!errors.length) {
    if (id === 'BH8-0.66/100') checkHousing(p, errors, warnings);
    else checkRing(id, p, errors, warnings);
  }
  return { errors, warnings };
}

function checkRing(id, p, errors, warnings) {
  const R = p.D_out / 2;
  const r = p.D_in / 2;
  const base = id === 'LC6-10';
  if (r >= R) errors.push('穿芯孔径必须小于环体外径');
  else if (R - r < 5) errors.push('环体单边壁厚不能小于 5 mm');
  if (base) {
    const gap = p.H_core - R - p.plate_t;
    if (gap < 0) errors.push('环体与底板重叠，请增大环心高度或减小外径');
    else if (gap < 15) warnings.push('环底到板面的净高不足 15 mm');
    if (p.pitch_X >= p.plate_L - 8) errors.push('底板长与安装孔距之差须大于 8 mm');
    if (p.plate_W >= p.plate_L) warnings.push('底板宽不小于板长，请确认朝向');
    if (p.neck_t > p.plate_W || p.neck_w_bot > p.plate_L) warnings.push('颈部伸出底板，请核对支撑尺寸');
    if (p.term_stud_sp < 11) errors.push('接线柱中心距不能小于柱头直径 11 mm');
    else if (p.term_stud_sp > 19) warnings.push('接线柱头伸出端子座边缘');
  } else if (R - r > 60) warnings.push('壁厚超过该型号常用范围');
  if (errors.length) return;

  // Project the ring centre into the 30 × 16 terminal's local axes.
  const rc = base ? p.term_rc || r + 12 : p.term_rc0 || r + 16;
  if (rc <= r || rc >= R) {
    errors.push('端子中心需位于环壁内，请调整端子径向半径或环体尺寸');
    return;
  }
  const angle = radians(base ? p.term_az : p.term_az0);
  const tilt = radians(base ? p.term_tilt : 0);
  const y = rc * Math.cos(angle);
  const z = rc * Math.sin(angle) * (base ? -1 : p.term_up);
  const c = Math.cos(tilt);
  const s = Math.sin(tilt);
  if (base && Math.abs(y) < 15 * c + 8 * s) {
    errors.push('两侧端子座重叠，请调整方位角或径向半径');
  }
  const u = Math.abs(y * c + z * s);
  const v = Math.abs(z * c - y * s);
  if (Math.hypot(Math.max(0, u - 15), Math.max(0, v - 8)) < r - 1e-8) {
    warnings.push('端子座侵入穿芯孔的投影范围');
  }
  if (Math.hypot(u + 15, v + 8) > R + 1e-8) warnings.push('端子座局部伸出环体外缘');
}

function checkHousing(p, errors, warnings) {
  const { W, H, THK, WIN_T, WIN_B, WIN_L, WIN_R, P, boxW, boxD, m6cc } = p;
  const w = W - WIN_L - WIN_R;
  const h = H - WIN_T - WIN_B;
  if (w < 30) errors.push('穿芯孔宽不足 30 mm，请增大壳体宽或减小左右边距');
  if (h < 12) errors.push('穿芯孔高不足 12 mm，请增大壳体高或减小上下边距');
  if (P <= 4) errors.push('四角孔边距须大于孔半径 4 mm');
  if (Math.min(W, H) - 2 * P <= 8) errors.push('四角孔相交，请减小孔边距');
  // Both lower holes are mirrored relative to the 12 × 5 catches.
  const catchDx = Math.max(0, Math.abs(0.19 * W - P) - 6);
  if (Math.hypot(catchDx, Math.max(0, P - 5)) <= 4) errors.push('下方安装孔与底部卡槽相交');
  if (m6cc <= 30) errors.push('M6 中心距须大于 30 mm，以避开接线盒方孔');
  if (m6cc + 10 > boxW) errors.push('M6 中心距加上柱头直径 10 mm 不能超过接线盒宽');
  if (boxD <= 26) errors.push('接线盒深度须大于方孔长度 26 mm');
  if (boxW > W + 12 || boxD > THK) warnings.push('接线盒伸出壳体，请核对安装空间');
  if (THK > 70) warnings.push('壳体厚度超过该型号常用范围');
  if (w < 30 || h < 12) return;

  // A radius-3 rounded window is a rectangle expanded by 3 mm. Check each
  // radius-4 corner hole against it, including an off-centre window.
  const corners = [P, W - P].flatMap(x => [P, H - P].map(y => [x, y]));
  const interferes = corners.some(([x, y]) => {
    const dx = Math.max(WIN_L + 3 - x, x - (W - WIN_R - 3), 0);
    const dy = Math.max(WIN_T + 3 - y, y - (H - WIN_B - 3), 0);
    return Math.hypot(dx, dy) <= 7;
  });
  if (interferes) errors.push('穿芯孔与四角孔相交，请调整孔位或边距');
  if (WIN_B <= 5) errors.push('穿芯孔距下边须大于底部卡槽深度 5 mm');
  if (WIN_T <= 5) errors.push('穿芯孔距上边须大于顶缘高度 5 mm');
  else if (WIN_T < 23) warnings.push('穿芯孔上方的铭牌空间不足');
  if (w > h * 6) warnings.push('穿芯孔宽高比大于 6，请核对孔形');
  if (Math.min(WIN_T, WIN_B, WIN_L, WIN_R) < 6) warnings.push('穿芯孔边距小于 6 mm，孔壁偏薄');
}

// Keep the original drawing-based volume estimates. The equivalent density
// of 3.5 g/cm³ is an approximation for the complete assembly, not a BOM.
export function metrics(id, p) {
  const { errors } = validate(id, p);
  if (errors.length) throw new RangeError(errors[0]);
  const pi = Math.PI;
  let mm3, opening;
  if (id === 'BH8-0.66/100') {
    const { W, H, THK, WIN_L, WIN_R, WIN_T, WIN_B, boxW, boxD } = p;
    const w = W - WIN_L - WIN_R;
    const h = H - WIN_T - WIN_B;
    opening = `${w} × ${h}`;
    mm3 = (W * H - w * h - 4 * pi * 16 - 2 * 12 * 5) * THK
      + boxW * boxD * 5 + 2 * pi * 25 * 2.4;
  } else {
    const R = p.D_out / 2;
    const r = p.D_in / 2;
    const terminal = 30 * 16 * 7 + 8 * 16 * 5 + pi * 6.25 * 3 - 2 * pi * 6.25 * 6 - pi * 2.25 * 7;
    opening = `Ø${p.D_in}`;
    mm3 = pi * (R * R - r * r) * p.W_ax + (id === 'LC6-10' ? 2 : 1) * terminal;
    if (id === 'LC6-10') {
      const shoulder = Math.min(28, R * 0.985);
      const height = Math.max(p.H_core - Math.sqrt(Math.max(R * R - shoulder * shoulder, 1)) - p.plate_t, 0);
      mm3 += (p.plate_L * p.plate_W - 2 * pi * 3.3 * 3.3) * p.plate_t
        + (p.neck_w_bot / 2 + shoulder) / 2 * height * p.neck_t;
    }
  }
  const volume = mm3 / 1000;
  return { volume, weight: volume * 3.5 / 1000, opening };
}
