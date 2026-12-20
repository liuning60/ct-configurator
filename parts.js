import * as T from 'three';

// The placement stored in the plan is relative to the regenerated mounting point.
// Changing a housing dimension therefore keeps an added fitting on its original face.
export const fittings = {
  twin: {name:'双柱端子座',spec:'30 × 16 · M5',icon:'terminal',dims:[['座长',30,24,90],['柱距',13,11,70]]},
  wide: {name:'加长端子座',spec:'39 × 19 · M6',icon:'terminal',dims:[['座长',39,28,120],['柱距',20,12,90]]},
  foot: {name:'腰孔底板',spec:'双长孔 · 4 mm',icon:'plate',dims:[['板长',118,50,650],['板宽',80,24,200],['孔距',95,24,625]]},
  bracket: {name:'直角支架',spec:'双面安装 · 3 mm',icon:'bracket',dims:[['支架宽',40,22,140],['支架高',32,20,150]]},
  m5: {name:'M5 螺钉',spec:'六角头 · 带垫圈',icon:'bolt',dims:[['杆长',12,4,60]]},
  m6: {name:'M6 螺钉',spec:'六角头 · 带垫圈',icon:'bolt',dims:[['杆长',16,5,80]]},
};

const isNumber = (n,m) => Number.isFinite(n) && Math.abs(n)<=m;
const invalid = () => {throw new Error('装配零件参数不正确');};
export function checkParts(parts=[]) {
  if (!Array.isArray(parts) || parts.length>48) invalid();
  const keys=new Set();
  return parts.map(record=>{
    if (!record || typeof record!=='object' || Array.isArray(record)) invalid();
    const {key,kind,offset,angles,removed,dims}=record;
    if (typeof key!=='string' || !/^(a([0-9]|1[0-9]|2[0-3])|b[0-9]{1,10})$/.test(key) || keys.has(key)) invalid();
    keys.add(key);
    const out={key};
    if (key.startsWith('a')) {
      if (typeof kind!=='string' || !Object.hasOwn(fittings,kind) || removed) invalid();
      const spec=fittings[kind];
      if (!Array.isArray(dims) || dims.length!==spec.dims.length ||
        dims.some((n,i)=>!Number.isFinite(n) || n<spec.dims[i][2] || n>spec.dims[i][3])) invalid();
      if (kind==='foot' && dims[0]-dims[2]<19) throw new Error('底板长度至少要比孔距大 19 mm');
      if ((kind==='twin'||kind==='wide') && dims[0]-dims[1]<(kind==='wide'?13:11))
        throw new Error('端子柱距过大，请增大座长或减小柱距');
      out.kind=kind; out.dims=[...dims];
    } else {
      if (dims!==undefined || kind!==undefined || key==='b0') invalid();
      if (removed!==undefined) {
        if (removed!==true) invalid();
        out.removed=true;
      }
    }
    for (const [field,v,max] of [['offset',offset,2000],['angles',angles,360]]) {
      if (v===undefined) continue;
      if (!Array.isArray(v) || v.length!==3 || !v.every(n=>isNumber(n,max))) invalid();
      if (v.some(n=>n!==0)) out[field]=[...v];
    }
    return out;
  }).filter(r=>Object.keys(r).length>1);
}

export function createFitting(kind,parts) {
  const key=Array.from({length:24},(_,i)=>'a'+i).find(k=>!parts.some(p=>p.key===k));
  if (!key) throw new Error('最多可添加 24 个零件');
  const n=parts.filter(p=>p.kind===kind).length;
  const row=Math.ceil(n/2)*(n%2 ? 1 : -1);
  const delta={foot:[0,0,-n*4],bracket:[row*45,0,0]}[kind] || [0,0,row*(kind.startsWith('m')?15:22)];
  return {key,kind,dims:fittings[kind].dims.map(d=>d[1]),offset:delta};
}

function makePart(root,mat,p,kit,{kind,dims}) {
  const {mesh,solid,hole,rectangle,frontLC,frontBH,fastenerPair}=kit;
  const g=new T.Group();
  g.name=fittings[kind].name;
  const [l,w,gap]=dims;
  const round=p.W_ax!=null;
  const center=p.H_core ?? ((p.baseZ || 0)+p.D_out/2);
  if (kind==='foot') {
    const profile=rectangle(l,w,3);
    for (const sign of [-1,1]) profile.holes.push(rectangle(15,11,5.5,sign*gap/2,0));
    mesh(g,'腰孔板',solid(profile,4),mat.base,0,0,-2);
    if (round) g.rotation.z=Math.PI/2;
  } else if (kind==='bracket') {
    const base=rectangle(l,30,1.5);
    hole(base,0,0,3.3);
    mesh(g,'横板',solid(base,3),mat.base,0,-15,-1.5);
    const back=rectangle(l,w,1.5);
    hole(back,0,0,3.3);
    mesh(g,'立板',solid(back,3).applyMatrix4(frontBH),mat.base,0,-1.5,w/2);
    if (round) {
      g.rotation.z=Math.PI/2;
      g.position.x=p.W_ax/2;
    } else {
      g.position.y=-p.THK/2;
      if (p.pitch) g.position.x=-p.pitch/2;
    }
  } else {
    g.setRotationFromMatrix(round?frontLC:frontBH);
    if (round) g.position.set(p.W_ax/2,0,center+(p.D_out+p.D_in)/4);
    else g.position.set(0,-p.THK/2,p.H-12);
    if (kind==='twin'||kind==='wide') {
      const tall=kind==='wide';
      mesh(g,'绝缘座',solid(rectangle(l-1,tall?18:15,2),6,0.5),mat.phenolic,0,0,3);
      mesh(g,'隔片',solid(rectangle(1.5,tall?16:13,0.5),3,0.2),mat.phenolic,0,0,7.5);
      fastenerPair(g,mat,w,6,tall?12:10,4);
    } else {
      const r=kind==='m6'?3:2.5;
      function cylinder(name,radius,depth,n,at,finish) {
        mesh(g,name,new T.CylinderGeometry(radius,radius,depth,n).rotateX(Math.PI/2),finish,0,0,at);
      }
      cylinder('螺杆',r,l,32,-l/2,mat.steel);
      cylinder('垫圈',r*2,1,40,0.5,mat.washer);
      cylinder('六角头',r*1.8,3.6,6,2.8,mat.steel);
    }
  }
  root.add(g);
  return g;
}

const V=T.Vector3;
export function anglesToQuaternion(angles=[0,0,0]) {
  return new T.Quaternion().setFromEuler(new T.Euler(...angles.map(T.MathUtils.degToRad)));
}
export function placeObject(obj,record) {
  const {origin,basePosition,baseQuaternion}=obj.userData.mount;
  const delta=anglesToQuaternion(record.angles);
  obj.quaternion.copy(delta).multiply(baseQuaternion);
  obj.position.copy(basePosition).sub(origin).applyQuaternion(delta).add(origin).add(new V(...(record.offset || [])));
  obj.updateMatrixWorld(true);
}

function partKey(name,n) {
  const index=[...name+'#'+n].reduce((k,c)=>(Math.imul(k,31)+c.charCodeAt(0))>>>0,0);
  return 'b'+index;
}

export function splitOpen(state) {
  return state.id.startsWith('LK') && Boolean(state.params.split_gap ||
    state.parts?.some(r=>r.key===partKey('上半环',0)));
}

export function detachedCover(state) {
  return Boolean(state.params.hood_count && !state.parts?.some(r=>r.removed && r.key===partKey('户外防护罩',0)));
}

export function displayBounds(state) {
  return splitOpen(state) || detachedCover(state);
}

export function applyAssembly(root,mat,p,kit,edits) {
  const saved=checkParts(edits);
  // A change of neck thickness may insert new casting meshes before the plate.
  // Name + occurrence within this model keeps independent fittings attached.
  const counts=new Map();
  const attached=[...root.children].map((obj,i)=>{
    const name=obj.name || '组件';
    const n=counts.get(name) || 0;
    counts.set(name,n+1);
    return {obj,key:i===0?'b0':partKey(name,n)};
  });
  for (const rec of saved) {
    if (rec.kind) attached.push({obj:makePart(root,mat,p,kit,rec),key:rec.key});
  }
  root.updateMatrixWorld(true);
  for (const {obj,key} of attached) {
    const rec=saved.find(r=>r.key===key);
    if (rec?.removed) {root.remove(obj);continue;}
    obj.userData.partKey=key;
    const origin=new T.Box3().setFromObject(obj,true).getCenter(new V());
    obj.userData.mount={origin,basePosition:obj.position.clone(),baseQuaternion:obj.quaternion.clone()};
    if (rec) placeObject(obj,rec);
  }
}

export const rounded=n=>Math.round(n*100)/100;
export function partRows(root) {
  return root.children.map((obj,i)=>{
    const box=new T.Box3().setFromObject(obj,true);
    return {key:obj.userData.partKey,name:obj.name || '组件 '+(i+1),size:box.getSize(new V()).toArray().map(rounded),
      center:box.getCenter(new V()).toArray().map(rounded)};
  });
}
export function csvParts(root) {
  const cells=value=>'"'+String(value).replaceAll('"','""')+'"';
  const list=[['型号','序号','零件名称','X (mm)','Y (mm)','Z (mm)','中心 X','中心 Y','中心 Z']];
  partRows(root).forEach(({name,size,center},i)=>list.push([root.name,i+1,name,...size,...center]));
  return '\uFEFF'+list.map(line=>line.map(cells).join(',')).join('\r\n');
}
