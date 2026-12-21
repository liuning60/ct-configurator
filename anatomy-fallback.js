// Oblique projection of a single, idealised CT. Units are canvas coordinates.
// The conductor axis is local X. Draw the left and right half-rings on
// opposite sides of it to preserve occlusion without a WebGL context.
const colors={primary:'#57b6ff',core:'#45dcc7',winding:'#ffb565',insulation:'#b39df6',meter:'#e8d18d'};
const labels={primary:'一次导体',core:'环形铁芯',winding:'二次绕组',insulation:'绝缘外壳',meter:'测量仪表'};
const clamp=(v,min)=>Number.isFinite(v)?Math.max(min,Math.min(1,v)):0;
const n=v=>+v.toFixed(2);
const rad=deg=>deg*Math.PI/180;
const skew=.62, tilt=-13, ca=Math.cos(rad(tilt)),sa=Math.sin(rad(tilt));
const project=(x,y)=>[n(348+ca*x-sa*y),n(289+sa*x+ca*y)];
const point=(x,r,deg)=>[n(x+skew*r*Math.cos(rad(deg))),n(r*Math.sin(rad(deg)))];
const paint=id=>'url(#ct-diagram-'+id+')';
const path=(d,stroke,w,extra='')=>`<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${w}" ${extra}/>`;
const group=(part,s)=>`<g data-part="${part}" style="cursor:pointer"><title>${labels[part]}</title>${s}</g>`;
const orient=s=>`<g transform="translate(348 289) rotate(${tilt})">${s}</g>`;

function gradient(id,colors,horizontal=false) {
  const stops=colors.map((color,i)=>`<stop offset="${n(i/(colors.length-1))}" stop-color="${color}"/>`).join('');
  return `<linearGradient id="ct-diagram-${id}" x2="${+horizontal}" y2="${+!horizontal}">${stops}</linearGradient>`;
}
const defs=`<defs>${
  gradient('steel',['#516784','#bad4dd','#658e9f','#3e6b7a','#234258','#1d3850'])+
  gradient('edge',['#398f9a','#28546f','#102a42','#28546f','#0e2035'])+
  gradient('wire',['#432108','#bd5319','#ffae58','#ffe2a0','#cf6322','#57260e'],true)+
  gradient('lead',['#9a471b','#ffd294','#ffad51','#bd571f','#f7994b'])+
  gradient('cable',['#15457d','#478ed1','#9dd6ff','#3887d4','#215eac','#13447f','#0a2d57'])+
  gradient('shell',['#f2eeff','#ab91ed','#7557ae','#593ba0','#a294f9'])+
  gradient('rim',['#f1e9c5','#baa986','#5e5444','#443d36','#8b7e61'])
}</defs>`;

// A half annulus and its adjacent cylindrical wall share the same arc.
function half(x,depth,outer,inner,side,face,edge,outline) {
  const arc=(r,right)=>`a${n(skew*r)} ${r} 0 0 ${right}`;
  const r=side?outer:inner;
  const wall=`M${x} ${-r}h${depth}${arc(r,side)}0 ${2*r}h${-depth}${arc(r,1-side)}0 ${-2*r}Z`;
  const disk=`M${x} ${-outer}${arc(outer,side)}0 ${2*outer}v${inner-outer}${arc(inner,1-side)}0 ${-2*inner}Z`;
  return `<path d="${wall}" fill="${edge}" stroke="${outline}"/><path d="${disk}" fill="${face}"/>`;
}
const rim=(x,r,side)=>`M${x} ${-r}a${n(skew*r)} ${r} 0 0 ${side} 0 ${2*r}`;
function arrow(x,y,angle,strength,color) {
  if(Math.abs(strength)<.001)return '';
  const a=n(angle+(strength<0?180:0));
  return `<g transform="translate(${x} ${y}) rotate(${a})" opacity="${n(.35+.65*Math.abs(strength))}">
    <path d="M-11 -7L4 0 -11 7M2 -7L17 0 2 7" fill="none" stroke="#102336" stroke-width="7"/>
    ${path('M-11 -7L4 0 -11 7M2 -7L17 0 2 7',color,4)}</g>`;
}
function conductor(flow,selected) {
  const strands=[[0,0],...Array.from({length:6},(_,i)=>point(0,9,i*60))];
  const edge=selected?colors.primary:'#244774';
  return group('primary',`<path d="M-304 -23H372a14 23 0 0 1 0 46H-304Z" fill="${paint('cable')}" stroke="${edge}" stroke-width="2"/>
    <path d="M-304 -23a14 23 0 1 1 0 46a14 23 0 1 1 0 -46Z" fill="#0b3157" stroke="${edge}" stroke-width="2"/>
    <ellipse cx="-304" cy="0" rx="9.6" ry="16" fill="#622b16"/>
    ${strands.map(([x,y])=>`<ellipse cx="${n(-304+x)}" cy="${y}" rx="2.7" ry="4.4" fill="${paint('wire')}"/>`).join('')}
    ${path('M-283 -10H367','#ccf2ff',1.4,'opacity=".45"')}
    ${[-260,-209,-158,-39,327].map(x=>arrow(x,0,0,flow,'#e6f8ff')).join('')}`);
}
const start=-60,end=60,pitch=10,ri=85,ro=177;
function coil(offset,back,selected) {
  const front=offset-39,rear=offset+39;
  const turns=[];
  // The return side of each turn joins the next one at the bore.
  for(let a=start; a<=end; a+=pitch) {
    const [xi,yi]=point(front,ri,a), [xo,yo]=point(front,ro,a);
    const next=point(rear,ri,a+pitch), last=point(rear,ro,a);
    if(back){
      if(a!==end)turns.push(`M${last}C${last[0]+9} ${last[1]} ${next[0]+15} ${next[1]} ${next}h-78`);
    }else{
      turns.push(`M${xi} ${yi}Q${xi-15} ${yi} ${xi-6} ${n(yi+(yo-yi)*.2)}L${xo} ${yo}H${last[0]}`);
    }
  }
  const d=turns.join('');
  return group('winding',path(d,selected?'#ffc584':'#552813',12.5)+path(d,'#bf571b',10)+
    path(d,back?'#8b3f16':paint('lead'),8)+path(d,back?'#b7672a':'#ffdfa1',1.9,'transform="translate(-1 -2)"'));
}
function leads(offset,flow){
  // Primary enters the near face. For positive current the front winding
  // runs outward and the lower lead feeds the meter (opposing ampere-turns).
  const wire=(upper)=>{
    const [x,y]=project(...point(offset+(upper?-39:39),upper?ri:ro,upper?start:end));
    const Y=upper?y-77:y+48, sign=upper?1:-1;
    const d=`M${x} ${y}C${x+54} ${y} ${x+45} ${Y} ${x+110} ${Y}H784Q812 ${Y} 812 ${Y+sign*28}V${250-66*sign}`;
    return path(d,'#432510',9)+path(d,colors.winding,5)+path(d,'#ffedc5',1.2,'transform="translate(0 -1.3)"')+
      arrow(741,Y,0,-flow*sign,'#ffd288');
  };
  return group('winding',wire(true)+wire(false));
}
function meter(selected) {
  // AC instrument icon. The sine mark avoids assigning a signed instantaneous
  // deflection to an RMS reading.
  return group('meter',`<g transform="translate(812 250)">
    <path d="M0 -68V68" stroke="${colors.meter}" stroke-width="14"/>
    <circle r="61" fill="${paint('rim')}" stroke="${selected?colors.meter:'#877a60'}" stroke-width="3"/>
    <circle r="53" fill="#152631" stroke="#0c151f" stroke-width="3"/>
    ${Array.from({length:13},(_,k)=>path(`M0 -44v${k%3?4:9}`,colors.meter,2,`transform="rotate(${k*12-72})"`)).join('')}
    <text x="0" y="14" font-size="38" text-anchor="middle" fill="#ffe6a7">A</text>
    ${path('M-15 27Q-8 16 0 27T15 27',colors.meter,3)}</g>`);
}
function field(flux){
  if(Math.abs(flux)<.001)return '';
  return `<g pointer-events="none"><ellipse cx="-27" cy="0" rx="${n(skew*131)}" ry="131" fill="none" stroke="${colors.core}" stroke-width="2.8" stroke-dasharray="6 8" opacity="${n(.3+.65*Math.abs(flux))}"/>
    ${[90,140,220,270].map(a=>arrow(...point(-27,131,a),Math.atan2(Math.cos(rad(a)),-skew*Math.sin(rad(a)))*180/Math.PI,flux,colors.core)).join('')}</g>`;
}
function callout(part,k) {
  const locations={
    primary:[project(-232,-2),75,178],core:[project(...point(-27,151,232)),119,58],
    winding:[project(...point(k-39,137,-40)),579,52],
    insulation:[project(...point(-49-k,171,132)),125,548],
    meter:[[850,296],820,523],
  };
  const [[x,y],u,v]=locations[part],color=colors[part];
  return group(part,`${path(`M${x} ${y}L${u} ${v}`,color,2)}
    <circle cx="${x}" cy="${y}" r="8" stroke="${color}" stroke-width="2" fill="#102034"/>
    <circle cx="${x}" cy="${y}" r="3" fill="${color}"/>
    <rect x="${u-69}" y="${v-23}" width="138" height="46" rx="9" fill="#112133" stroke="${color}" stroke-width="1.5"/>
    <text x="${u}" y="${v+9}" fill="${color}" font-size="26" text-anchor="middle" font-weight="600">${labels[part]}</text>`);
}
export function fallbackDiagram({part='core',spread=0,flow=0,flux=0,showField=true}={}) {
  if(!Object.prototype.hasOwnProperty.call(colors,part))part='core';
  const k=n(155*clamp(spread,0)), x=-49-k;
  const current=showField?clamp(flow,-1):0;
  const outline=part==='core'?colors.core:'#6d97a7';
  const core=side=>group('core',half(-27,54,163,98,side,paint('steel'),paint('edge'),outline)+
    path(rim(-27,163,side)+rim(-27,98,side),outline,1.3)+
    path([106,113,148,155].map(r=>rim(-27,r,side)).join(''),'#acd6e1',1,'opacity=".24"'));
  const shell=side=>{
    const d=rim(x,195,side)+rim(x,76,side);
    // Leave the core and winding clickable through the translucent cover.
    return group('insulation',`<g opacity="${n((part==='insulation' ? .43 : .21)+.18*k/155)}" pointer-events="${side?'none':'auto'}">
      ${half(x,98,195,76,side,paint('shell'),paint('shell'),'#d9cfff')}</g>`+
      path(d,colors.insulation,2,`opacity="${part==='insulation'?1:.55}"`)+path(d,'transparent',12));
  };
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 920 590" width="100%" height="100%" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label="穿芯式电流互感器原理示意，当前选中${labels[part]}">
    ${defs}
    ${orient(shell(0)+coil(k,true,part==='winding')+core(0)+conductor(current,part==='primary')+core(1)+
      (showField?field(clamp(flux,-1)):'')+coil(k,false,part==='winding')+shell(1))}
    ${leads(k,current)}${meter(part==='meter')}${callout(part,k)}
  </svg>`;
}
