import { lcFamilies, validateLC, metricsLC } from './lc.js';
import { lkFamilies, validateLK, metricsLK } from './lk.js';
import { lsyFamilies, validateLSY, metricsLSY } from './lsy.js';

export const seriesNames = { LC: '穿芯式', LK: '开启式', LSY: '三相一体式', BH: '原版模板' };

// Lengths are in mm, angles in degrees. A terminal radius of 0 selects the drawing's automatic offset.
function field(key, label, group, value, min, max, step = 1, unit = 'mm') {
  return { key, label, group, value, min, max, step, unit };
}

export const families = [
  ...lcFamilies, ...lkFamilies, ...lsyFamilies,
  {
    series: 'BH', note: '保留的旧版模型，未在厂家手册中查到该型号。',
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
export const getFamily = id => byId.get(id);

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
    } else if (Math.abs((value - min) / step - Math.round((value-min)/step)) > 1e-7) {
      errors.push(key === 'term_up' ? '端子朝向只允许上方或下方' : `${label}的调整步长为 ${step} ${unit}`);
    }
  }
  if (!errors.length) {
    const check={LC:validateLC,LK:validateLK,LSY:validateLSY}[family.series];
    if (check) check(id,p,errors,warnings);
    else checkHousing(p,errors,warnings);
  }
  return { errors, warnings };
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
  const estimate={LC:metricsLC,LK:metricsLK,LSY:metricsLSY}[getFamily(id).series];
  if (estimate) return estimate(id,p);
  const pi = Math.PI;
  let mm3, opening;
  if (id === 'BH8-0.66/100') {
    const { W, H, THK, WIN_L, WIN_R, WIN_T, WIN_B, boxW, boxD } = p;
    const w = W - WIN_L - WIN_R;
    const h = H - WIN_T - WIN_B;
    opening = `${w} × ${h}`;
    mm3 = (W * H - w * h - 4 * pi * 16 - 2 * 12 * 5) * THK
      + boxW * boxD * 5 + 2 * pi * 25 * 2.4;
  }
  const volume = mm3 / 1000;
  return { volume, weight: volume * 3.5 / 1000, opening };
}
