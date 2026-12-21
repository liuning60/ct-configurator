// Single phase, 50 Hz steady state, fixed resistive burden. Neglect excitation
// current, leakage reactance and saturation. Current enters the primary dot
// (P1) and leaves the secondary dot (S1) for a positive meter reading.
// Orient flux by the primary winding. The EMF driving the meter is referenced
// opposite to the secondary winding's passive loop EMF, so e ∝ +dΦ/dt here.
const clean = x => Math.abs(x) < 1e-14 ? 0 : x;
const rad = deg => deg * Math.PI / 180;

export function principleSample({primary,secondary},pct,deg) {
  const a=pct/100, t=rad(deg);
  const rms1=primary*a, rms2=secondary*a;
  const phase=clean(Math.sin(t));
  // Both instantaneous currents are in A. Flux and EMF use their own peak
  // at rated current as unity. They do not predict absolute Wb or V.
  return {
    rms1, rms2,
    i1:clean(Math.SQRT2*rms1*phase), i2:clean(Math.SQRT2*rms2*phase),
    flux:clean(-a*Math.cos(t)), emf:clean(a*phase),
  };
}

export const waveNote='一次流入 P1、二次流出 S1 为正。纯阻近似下，磁通滞后电流 90°。各曲线以自身额定峰值为 1。';

const orange='#ffb565', mint='#45dcc7';
const num=x=>Number(x.toFixed(2));
const x=deg=>num(40+492*deg/360);
const y=value=>num(75-39*value);
const angles=Array.from({length:81},(_,k)=>k*4.5);
const basis=angles.map(deg=>[x(deg),Math.sin(rad(deg)),-Math.cos(rad(deg))]);
const trace=(column,a)=>'M'+basis.map(p=>p[0]+','+y(a*p[column])).join('L');
const grid=[0,5,10,15,20].map(ms=>`<path d="M${x(ms*18)} 36v78" stroke="#32485c"/>
    <text x="${x(ms*18)}" y="138" text-anchor="middle">${ms}${ms===20?' ms':''}</text>`).join('');

export function waveMarkup(rating,pct,deg) {
  const {i2,flux}=principleSample(rating,pct,deg);
  const a=pct/100, cursor=x(deg), time=num(deg/18);
  const i=y(i2/(Math.SQRT2*rating.secondary)), f=y(flux);
  const label=`50 Hz 归一化波形，${time} 毫秒时二次瞬时电流 ${num(i2)} 安，磁通相对值 ${num(flux)}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 560 144" width="100%" fill="#afc4d9" font-size="16" role="img" aria-label="${label}">
    <g font-size="18">
      <path d="M40 14h26" stroke="${orange}" stroke-width="3"/>
      <text x="74" y="20" fill="${orange}">二次电流</text>
      <path d="M174 14h26" stroke="${mint}" stroke-width="3" stroke-dasharray="7 4"/>
      <text x="208" y="20" fill="${mint}">磁通</text>
      <text x="532" y="20" text-anchor="end">50 Hz　·　${time.toFixed(2)} ms</text>
    </g>
    ${grid}
    <path d="M40 36H532 M40 114H532" stroke="#32485c"/>
    <path d="M40 55.5H532 M40 94.5H532" stroke="#263a4f" stroke-dasharray="3 5"/>
    <path d="M40 75H532" stroke="#536e87"/>
    <g text-anchor="end"><text x="29" y="42">+1</text><text x="29" y="81">0</text><text x="29" y="120">−1</text></g>
    <g fill="none" stroke-width="2.8" stroke-linejoin="round">
      <path d="${trace(1,a)}" stroke="${orange}"/>
      <path d="${trace(2,a)}" stroke="${mint}" stroke-dasharray="7 4"/>
    </g>
    <path d="M${cursor} 29v92" stroke="#dfeeff" stroke-width="1.5"/>
    <circle cx="${cursor}" cy="${f}" r="7" fill="#0f1b26" stroke="${mint}" stroke-width="2.5"/>
    <circle cx="${cursor}" cy="${i}" r="4.5" fill="${orange}" stroke="#0f1b26" stroke-width="1.5"/>
  </svg>`;
}
