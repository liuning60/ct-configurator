import * as T from 'three';
import { getFamily, seriesNames } from './families.js';
import { rounded, splitOpen, displayBounds } from './parts.js';
import { ratingText } from './engineering.js';

const num=rounded;
const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const txt=(x,y,s,size=15,anchor='start',color='#243647',weight=400)=>
  '<text x="'+num(x)+'" y="'+num(y)+'" fill="'+color+'" font-size="'+size+'" text-anchor="'+anchor+'" font-weight="'+weight+'">'+esc(s)+'</text>';
const line=(x,y,u,v,color='#bac9d4',width=1)=>'<path d="M'+num(x)+' '+num(y)+'L'+num(u)+' '+num(v)+'" fill="none" stroke="'+color+'" stroke-width="'+width+'"/>';
const rect=(x,y,w,h,fill,stroke='none')=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="'+fill+'" stroke="'+stroke+'"/>';

// Orthographic linework with a depth buffer for occlusion. Keep outlines and sharp
// folds, remove triangulation edges. All printed strokes and text remain vector.
function project(root,center,axes,w,h,scale) {
  const W=Math.ceil(w)+6,H=Math.ceil(h)+6;
  const zbuffer=new Float32Array(W*H).fill(-Infinity);
  const paths=[];
  const [right,up,eye]=axes;
  function raster(a,b,c,d) {
    const minX=Math.max(0,Math.floor(Math.min(a.x,b.x,c.x)));
    const maxX=Math.min(W-1,Math.ceil(Math.max(a.x,b.x,c.x)));
    const minY=Math.max(0,Math.floor(Math.min(a.y,b.y,c.y)));
    const maxY=Math.min(H-1,Math.ceil(Math.max(a.y,b.y,c.y)));
    for(let y=minY;y<=maxY;y++) for(let x=minX;x<=maxX;x++) {
      const u=((x-a.x)*(c.y-a.y)-(y-a.y)*(c.x-a.x))/d;
      const v=((b.x-a.x)*(y-a.y)-(b.y-a.y)*(x-a.x))/d;
      if (u<0||v<0||u+v>1) continue;
      const z=a.z+u*(b.z-a.z)+v*(c.z-a.z);
      if (z>zbuffer[y*W+x]) zbuffer[y*W+x]=z;
    }
  }
  root.traverse(obj=>{
    if (!obj.isMesh) return;
    const {attributes:{position},index}=obj.geometry;
    const edges=new Map(), cache=[];
    function at(i) {
      const j=index?index.getX(i):i;
      if (cache[j]) return cache[j];
      const v=new T.Vector3().fromBufferAttribute(position,j).applyMatrix4(obj.matrixWorld).sub(center);
      const x=v.dot(right)*scale+w/2+3, y=-v.dot(up)*scale+h/2+3, z=v.dot(eye)*scale;
      const key=[x,y,z].map(t=>Math.round(t*1000)).join(',');
      return cache[j]={x,y,z,key};
    }
    const edge=(a,b,n)=>{
      if (Math.hypot(a.x-b.x,a.y-b.y)<0.06) return;
      const k=a.key<b.key?a.key+'/'+b.key:b.key+'/'+a.key;
      const other=edges.get(k);
      if (!other) edges.set(k,{a,b,n});
      else if (other.n.dot(n)>0.965) edges.delete(k);
    };
    for(let i=0;i<(index?.count??position.count);i+=3) {
      const a=at(i),b=at(i+1),c=at(i+2);
      const ab=new T.Vector3().subVectors(b,a),ac=new T.Vector3().subVectors(c,a);
      const normal=ab.cross(ac);
      if (normal.z>=-0.000001) continue;
      raster(a,b,c,normal.z);
      normal.normalize();
      edge(a,b,normal); edge(b,c,normal); edge(c,a,normal);
    }
    for (const e of edges.values()) paths.push(e);
  });
  let path='';
  for (const {a,b} of paths) {
    const steps=Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)*1.3);
    const point=t=>num(a.x+(b.x-a.x)*t-3)+' '+num(a.y+(b.y-a.y)*t-3);
    let from=null;
    for(let i=0;i<=steps;i++) {
      const t=i/steps, x=Math.round(a.x+t*(b.x-a.x)),y=Math.round(a.y+t*(b.y-a.y));
      const z=a.z+t*(b.z-a.z);
      const k=y*W+x;
      const visible=z+1.2>=Math.min(zbuffer[k],zbuffer[k-1],zbuffer[k+1],zbuffer[k+W],zbuffer[k-W]);
      if (visible && from===null) from=t;
      if (from!==null && (!visible || i===steps)) {
        if (t>from) path+='M'+point(from)+'L'+point(t);
        from=null;
      }
    }
  }
  return '<path stroke="#142e46" fill="none" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round" d="'+path+'"/>';
}

function view(name,root,center,axes,x,y,mmW,mmH,s,frontParams,thickness,outerW,outerH) {
  const w=mmW*s,h=mmH*s,blue='#1964a0';
  let body=project(root,center,axes,w,h,s);
  body+=txt(w/2,-22,name,17,'middle',blue,600);
  if (thickness && thickness*s>34) {
    const midpoint=w/2-center.dot(axes[0])*s;
    const left=midpoint-thickness*s/2,right=midpoint+thickness*s/2;
    const Y=h*0.42;
    body+=line(left,Y,right,Y,blue)+line(left-4,Y+4,left+4,Y-4,blue)+line(right-4,Y+4,right+4,Y-4,blue);
    body+='<g stroke="white" stroke-width="4" paint-order="stroke">'+txt(midpoint,Y-7,thickness,16,'middle',blue,600)+'</g>';
  }
  if (frontParams && !frontParams.split_gap) {
    const p=frontParams;
    const cx=w/2-center.dot(axes[0])*s;
    const axis=p.axisZ ?? p.H_core ?? ((p.baseZ || 0)+p.D_out/2);
    const cy=h/2-(axis-center.z)*s;
    const label=p.D_in?'Ø'+p.D_in:p.winW+' × '+p.winH;
    const r=(p.D_in || p.winW)/2*s;
    if (Number.isFinite(cy) && Number.isFinite(r) && r>7) {
      const count=p.pitch?1:0;
      for(let i=-count;i<=count;i++) {
        const dx=cx+i*(p.pitch||0)*s;
        const v=(p.D_in || p.winH)/2*s;
        body+='<g stroke-dasharray="9 3 2 3" opacity=".7">'+line(dx-r-7,cy,dx+r+7,cy,blue)+line(dx,cy-v-7,dx,cy+v+7,blue)+'</g>';
      }
      const x=cx+(p.D_in?r*.63:r),y=cy-(p.D_in?r*.777:0);
      body+=line(x,y,x+17,y-17,blue)+line(x+17,y-17,x+32,y-17,blue);
      body+='<g stroke="white" stroke-width="4" paint-order="stroke">'+txt(x+36,y-12,label,16,'start',blue,600)+'</g>';
      if (p.pitch && p.pitch*s>48) {
        for (const sign of [-1,1]) {
          const x=cx+sign*p.pitch*s;
          body+=line(cx,cy-10,x,cy-10,blue)+line(x-4,cy-6,x+4,cy-14,blue);
          body+='<g stroke="white" stroke-width="4" paint-order="stroke">'+txt((cx+x)/2,cy-17,p.pitch,15,'middle',blue)+'</g>';
        }
      }
    }
  }
  body+=line(0,h+5,0,h+36,blue)+line(w,h+5,w,h+36,blue)+line(0,h+28,w,h+28,blue);
  body+=line(w+5,0,w+36,0,blue)+line(w+5,h,w+36,h,blue)+line(w+28,0,w+28,h,blue);
  for(const x of [0,w]) body+=line(x-4,h+32,x+4,h+24,blue,1.7);
  for(const y of [0,h]) body+=line(w+24,y+4,w+32,y-4,blue,1.7);
  body+=txt(w/2,h+48,outerW+num(mmW),16,'middle',blue);
  body+='<g transform="translate('+num(w+48)+' '+num(h/2)+') rotate(-90)">'+txt(0,0,outerH+num(mmH),16,'middle',blue)+'</g>';
  return '<g transform="translate('+num(x-w/2)+' '+num(y-h/2)+')">'+body+'</g>';
}

export function drawingSvg(root,state) {
  root.updateMatrixWorld(true);
  const f=getFamily(state.id), p=state.params;
  const box=new T.Box3().setFromObject(root,true);
  const center=box.getCenter(new T.Vector3()),size=box.getSize(new T.Vector3());
  const round=['LC','LK'].includes(f.series);
  const x=new T.Vector3(1,0,0), y=new T.Vector3(0,1,0), z=new T.Vector3(0,0,1);
  const front=round?x:y.clone().negate(), right=round?y:x, rear=front.clone().negate();
  const w=round?size.y:size.x, t=round?size.x:size.y, h=size.z;
  const s=Math.min(900/(w+t),715/(h+t));
  const inset=64+(900-(w+t)*s)/2, left=inset+w*s/2;
  const base=154+(715-(h+t)*s)/2, mainY=base+h*s/2;
  const changed=!f.page || f.fields.some(d=>p[d.key]!==d.value) || state.parts?.length;
  const navy='#102e4b',blue='#155f9b';
  let result='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1130" width="420mm" height="297mm" font-family="Arial, Microsoft YaHei, sans-serif">';
  result+=rect(0,0,1600,1130,'white')+rect(25,25,1550,1080,'none',navy);
  result+=rect(25,25,1550,72,navy)+txt(55,72,state.id,32,'start','#fff',700);
  result+=txt(540,70,seriesNames[f.series]+'电流互感器 · 装配外形图',22,'start','#e1edff');
  result+=txt(1544,70,changed?'自定义方案':'手册尺寸参考',19,'end','#fff');
  const outside=(span,nominal)=>displayBounds(state)?'展示 ':num(span)===nominal?'':'包络 ';
  const bodyDepth=p.W_ax || p.THK;
  const widthTag=outside(w,round?Math.max(p.D_out,p.plate_L || 0):p.W);
  const depthTag=outside(t,bodyDepth);
  const heightTag=outside(h,round?p.D_out:p.H);
  result+=view('主视图',root,center,[right,z,front],left,mainY,w,h,s,f.page && !splitOpen(state)?p:null,null,widthTag,heightTag);
  result+=view('右视图',root,center,[rear,z,right],inset+w*s+112+t*s/2,mainY,t,h,s,null,bodyDepth,depthTag,heightTag);
  result+=view('俯视图',root,center,[right,rear,z],left,base+h*s+120+t*s/2,w,t,s,null,null,widthTag,depthTag);
  result+=line(1158,97,1158,1055,navy)+rect(1159,98,415,94,'#edf5fc');
  result+=txt(1180,132,'原型图号',15,'start',blue)+txt(1548,133,f.drawing || '旧版模板',19,'end',navy,600);
  result+=txt(1180,170,'手册印刷页',15,'start',blue)+txt(1548,170,f.page?'P'+f.page:'—',16,'end',navy);
  const sorted=[...f.fields].sort((a,b)=>Number(f.refKeys?.includes(b.key))-Number(f.refKeys?.includes(a.key)));
  result+=txt(1180,229,'参数',18,'start',navy,700)+txt(1432,229,'手册值',15,'end',blue)+txt(1547,229,'当前值',15,'end',blue);
  const step=Math.min(38,630/sorted.length);
  sorted.forEach((d,i)=>{
    const v=245+step*i,ref=f.refKeys?.includes(d.key);
    result+=line(1179,v,1552,v);
    result+=txt(1180,v+step*.68,d.label+(d.unit==='°'?' (°)':''),15);
    const prefix=d.thread?'M':'';
    result+=txt(1432,v+step*.68,ref?(d.formula?'推算 ':'')+prefix+d.value:'—',15,'end',blue);
    result+=txt(1548,v+step*.68,prefix+p[d.key],16,'end',p[d.key]===d.value?navy:'#ae4327',600);
  });
  const notes=[displayBounds(state)?'外侧为展示范围，含分开展示的间隙。':'外侧尺寸为装配包络，含示意零件的外伸量。','手册值空缺表示示意参数或可选结构。'];
  if (sorted.some(d=>d.thread)) notes.push('M 表示螺纹公称直径，模型未建牙型。');
  notes.push(f.note || '');
  let pos=Math.min(913,270+sorted.length*step+30);
  for (const note of notes) {
    let current='';
    for (const token of note.match(/[0-9A-Za-zØ.×−]+|./gu) || []) {
      if(current.length+token.length>25) {
        result+=txt(1180,pos,current,14,'start','#526677');
        pos+=21;
        current='';
      }
      current+=token;
    }
    result+=txt(1180,pos,current,14,'start','#526677');
    pos+=21;
  }
  if(state.rating)result+=txt(585,1087,'原型电气参数  '+ratingText(state.rating),16,'start',blue,600);
  result+=line(25,1055,1575,1055,navy)+txt(47,1087,'互感器设计台    /    选型参考，非制造图纸',16,'start',navy);
  result+=txt(1548,1087,'单位 mm    ·    按图示标注读取尺寸    ·    1 / 1',16,'end',navy);
  return result+'</svg>';
}
