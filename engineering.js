import {ratingsFor} from './electrical-data.js';
import {defaults, getFamily} from './families.js';

const ratingFields=['primary','secondary','usage','grade','va'];
export function canonicalRating(id,value) {
  if (!value || typeof value!=='object' || Array.isArray(value)) throw new Error('额定参数格式不正确');
  const matched=ratingsFor(id).find(r=>ratingFields.every(key=>r[key]===value[key]));
  if (!matched) throw new Error('该电气组合未在此型号的手册数据中核实');
  return Object.fromEntries(ratingFields.map(key=>[key,matched[key]]));
}
export function defaultRating(id) {
  const rows=ratingsFor(id);
  const standard=rows.filter(r=>r.usage==='测量' && r.grade==='0.5');
  return standard.find(r=>r.primary===200 && r.secondary===5) || standard[0] || rows[0] || null;
}
export const ratioName=r=>r.primary+'/'+r.secondary;
// Preview a filter change without modifying the saved draft until the user applies it.
export function previewRating(plan,preferred='') {
  const current=plan.rating;
  if(!preferred || (current && ratioName(current)===preferred))return current || defaultRating(plan.id);
  const choices=ratingsFor(plan.id).filter(r=>ratioName(r)===preferred);
  return choices.find(r=>r.usage===current?.usage && r.grade===current.grade)
    || choices.find(r=>r.usage===current?.usage) || choices[0] || current || defaultRating(plan.id);
}
export const ratingText=r=>r?ratioName(r)+' A · '+r.usage+' '+r.grade+' · '+r.va+' VA':'未指定';
export const altered=p=>!!p.parts?.length || getFamily(p.id).fields.some(f=>f.value!==p.params[f.key]);
export const uncertain=id=>/^LSY(9|11)-/.test(id)?'本页有两行 200/1，负荷不一致，200/1 与缺失的 300/1 暂不列入。':'';
export function chooseRating(body,plan,apply,teach,preferred='') {
  const f=getFamily(plan.id);
  const data=ratingsFor(f.id);
  let r=previewRating(plan,preferred);
  body.innerHTML='<div class="rating-form"><p></p><div class="rating-controls"></div><output></output><p class="rating-note"></p><div class="actions"></div></div>';
  const box=body.querySelector('.rating-form');
  box.querySelector('p').textContent=f.page?f.drawing+' · 手册 P'+f.page+' / PDF '+(f.page+9):'原版模板';
  const notes=box.querySelector('.rating-note');
  notes.textContent=(r?'仅列出手册中已核实的非空组合。':'本型号暂无已核实的电气组合。')+uncertain(f.id)+
    (altered(plan)?'当前结构已改动，原型额定参数仅供参考，需重新验证。':'');
  const group=box.querySelector('.rating-controls');
  const row=(label,values,value,fn)=>{
    const el=document.createElement('label'),select=document.createElement('select');
    el.textContent=label;
    for(const v of new Set(values))select.add(new Option(v,v,false,v===value));
    select.onchange=()=>{fn(select.value);render();};
    el.append(select);group.append(el);
  };
  function render(){
    group.replaceChildren();
    if(!r)return;
    row('用途',data.map(x=>x.usage),r.usage,v=>{
      const choices=data.filter(x=>x.usage===v);
      r=choices.find(x=>ratioName(x)===ratioName(r)) || choices[0];
    });
    const usage=data.filter(x=>x.usage===r.usage);
    row('额定电流比 · A',usage.map(ratioName),ratioName(r),v=>{
      const choices=usage.filter(x=>ratioName(x)===v);
      r=choices.find(x=>x.grade===r.grade)||choices[0];
    });
    const ratio=usage.filter(x=>ratioName(x)===ratioName(r));
    row('准确级',ratio.map(x=>x.grade),r.grade,v=>{r=ratio.find(x=>x.grade===v);});
    box.querySelector('output').textContent='额定负荷　'+r.va+' VA　　电流倍率　'+Number((r.primary/r.secondary).toFixed(3))+' 倍';
  }
  render();
  const action=(label,fn,primary=false)=>{
    const b=document.createElement('button');b.textContent=label;
    if(primary)b.className='primary';
    b.onclick=fn;box.querySelector('.actions').append(b);
  };
  if(plan.rating)action('清除',()=>apply(null));
  if(r) {
    if(teach)action('带入实验',()=>{apply(r);teach();});
    action('应用到方案',()=>apply(r),true);
  }
}
const show=(v,u='')=>v==null?'—':String(v)+(u?' '+u:'');
export function projectChanges(prev,next){
  const changes=[];
  const add=(title,before,after)=>{if(before!==after)changes.push([title,before,after]);};
  add('型号',prev.id,next.id);
  add('电气参数',ratingText(prev.rating),ratingText(next.rating));
  add('配色',prev.scheme==='product'?'实物色':'工程灰',next.scheme==='product'?'实物色':'工程灰');
  const oldFields=getFamily(prev.id).fields,fields=getFamily(next.id).fields;
  for (const d of [...oldFields,...fields.filter(a=>!oldFields.some(b=>a.key===b.key))]) {
    add(d.label,show(prev.params[d.key],d.unit),show(next.params[d.key],d.unit));
  }
  const edits=p=>new Map((p.parts||[]).map(x=>[x.key,x]));
  const a=edits(prev),b=edits(next);
  function detail(v) {
    if(!v)return '无编辑';
    if(v.removed)return '移除';
    return [v.kind,v.dims?.join(' × '),v.offset?'偏移 '+v.offset.join('/')+' mm':'',v.angles?'旋转 '+v.angles.join('/')+'°':''].filter(Boolean).join(' · ');
  }
  let n=0;
  for(const key of new Set([...a.keys(),...b.keys()]))add('装配改动 '+(++n),detail(a.get(key)),detail(b.get(key)));
  return changes;
}
export function standardPlan(id) {return {id,params:defaults(id),scheme:'product'};}
