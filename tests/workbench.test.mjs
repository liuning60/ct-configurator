import {test} from 'node:test';
import assert from 'node:assert/strict';
import {families,defaults} from '../families.js';
import {buildModel} from '../geometry.js';
import {partRows,checkParts,createFitting,csvParts,fittings,displayBounds} from '../parts.js';
import {manualIndex} from '../manual-index.mjs';
import {readLink,writeLink,serialize} from '../library.js';
import {drawingSvg} from '../drawing.js';
import {STLExporter} from 'three/addons/exporters/STLExporter.js';

const base=id=>({id,params:defaults(id),scheme:'product'});
const model=({id,params,scheme,parts})=>buildModel(id,params,scheme,parts);
const count=m=>new STLExporter().parse(m,{binary:true}).getUint32(80,true);

test('manual index distinguishes printed, calculated and schematic values',()=>{
  const html=manualIndex();
  assert.equal(html.match(/<tr data-series=/g).length,43);
  assert.ok(html.includes('259 项手册标注') && html.includes('17 项按标注推算'));
  assert.ok(!html.includes('BH8-') && !html.includes('接线柱中心距'));
  assert.ok(html.includes('安装孔公称直径 <b>M10') && html.includes('安装孔径 <b>Ø10'));
  for(const f of families.filter(f=>f.page)){
    assert.ok(html.includes('index.html#id='+f.id+'&amp;scheme=product'));
    assert.ok(html.includes(f.drawing));
    for (const d of f.fields.filter(d=>d.formula)) {
      assert.ok(f.refKeys.includes(d.key));
      const terms=d.formula.split(' ');
      let computed=0,sign=1;
      for(const term of terms){
        if (term==='−') sign=-1;
        else if (term==='+') sign=1;
        else {
          const [a,b=1]=term.split('/').map(Number);
          computed+=sign*a/b;
        }
      }
      assert.equal(computed,d.value,f.id+' '+d.key);
      assert.ok(html.includes(d.formula));
    }
  }
});

test('separated components do not imply a closed installation envelope',()=>{
  const lk=base('LK7-10');
  assert.equal(displayBounds(lk),false);
  lk.params.hood_count=1;
  assert.equal(displayBounds(lk),true);
  const rows=partRows(model(lk));
  lk.parts=[{key:rows.find(p=>p.name==='户外防护罩').key,removed:true}];
  assert.equal(displayBounds(lk),false);
  lk.parts=[{key:rows.find(p=>p.name==='上半环').key,offset:[0,0,20]}];
  lk.params.hood_count=0;
  assert.equal(displayBounds(lk),true);
  const svg=drawingSvg(model(lk),lk);
  assert.ok(svg.includes('展示范围') && !svg.includes('Ø58'));
  assert.throws(()=>checkParts([{key:'b0',offset:[10,0,0]}]));
  const slotted=partRows(model(base('LSY19-10/150')));
  assert.ok(slotted.filter(p=>p.name==='端子座').every(p=>p.center[2]>130));
});

test('manual product index and drawing references',()=>{
  const products=families.filter(f=>f.page);
  assert.equal(products.length,43);
  assert.equal(new Set(products.map(f=>f.drawing)).size,43);
  for (const f of products) {
    assert.ok(f.refKeys.length>=3);
    assert.ok(f.fields.every(field=>['number'].includes(typeof field.value)));
    assert.ok(f.refKeys.every(k=>Object.hasOwn(defaults(f.id),k)));
    assert.equal(f.fields[0].group,'选型');
    const root=model(base(f.id)),rows=partRows(root);
    assert.equal(new Set(rows.map(row=>row.key)).size,rows.length);
    assert.ok(rows.every(row=>[...row.center,...row.size].every(Number.isFinite)));
  }
});

test('add, position, rotate, size, remove and export fittings',()=>{
  const p=base('LSY18-10/150'),m=model(p);
  const rows=partRows(m);
  for (const kind of Object.keys(fittings)) {
    const fitting=createFitting(kind,[]);
    const a=model({...p,parts:[fitting]});
    assert.equal(a.children.length,rows.length+1);
    const old=partRows(a).at(-1);
    const newPart={...fitting,offset:[16,-4,5],angles:[90,0,0]};
    const b=model({...p,parts:[newPart]});
    const moved=partRows(b).at(-1);
    assert.equal(moved.size[0],old.size[0]);
    assert.equal(moved.size[2],old.size[1]);
    assert.equal(moved.size[1],old.size[2]);
    assert.ok(count(a)>count(m));
    assert.equal(csvParts(b).split('\r\n').length,rows.length+2);
    assert.ok(csvParts(b).includes(fittings[kind].name));
  }
  const n=model({...p,parts:[{key:rows[1].key,removed:true}]});
  assert.equal(n.children.length,rows.length-1);
  assert.ok(count(n)<count(m));
  const extra=createFitting('foot',[]);
  const changed=model({...p,parts:[{...extra,dims:[175,90,140]}]});
  assert.deepEqual(partRows(changed).at(-1).size,[175,90,4]);
});

test('linked mount moves with body and survives casting mesh count changes',()=>{
  const p=base('LC6-10');
  const first=partRows(model(p));
  const added=createFitting('m6',[]);
  const edits=[added,{key:first.find(x=>x.name==='底板').key,removed:true}];
  const one=partRows(model({...p,parts:edits}));
  const two=partRows(model({...p,parts:edits,params:{...p.params,W_ax:100}}));
  assert.equal(two.at(-1).center[0]-one.at(-1).center[0],7.5);
  assert.ok(two.every(c=>c.name!=='底板'));
});

test('assembly round-trip and invalid payload rejection',()=>{
  const p=base('LC6-10');
  globalThis.location=new URL('https://example.org/ct/');
  globalThis.history={replaceState(a,b,hash){location.hash=hash;}};
  const parts=[{...createFitting('wide',[]),offset:[-13,2.25,0],angles:[0,45,0]}];
  const state={...p,parts};
  const url=writeLink(state);
  assert.ok(url.includes('parts='));
  assert.deepEqual(readLink(),state);
  assert.deepEqual(JSON.parse(serialize(state)).parts,parts);
  assert.throws(()=>checkParts([parts[0],parts[0]]));
  assert.throws(()=>checkParts([{key:'b0',removed:true}]));
  assert.throws(()=>checkParts([{key:'a0',kind:'__proto__',dims:[]}]));
  assert.throws(()=>checkParts([{key:'a0',kind:'foot',dims:[118,80,113]}]));
  assert.throws(()=>checkParts([{key:'b1',offset:[0,Infinity,2]}]));
  assert.throws(()=>checkParts([{key:'b1',angles:[500,2,2]}]));
  const previous={...p.params,H_core:71,plate_W:36,plate_t:4,neck_t:36,term_stud_sp:13,term_az:50,term_tilt:60};
  delete previous.rise;
  assert.equal(JSON.parse(serialize({...p,params:previous})).params.rise,8);
});

test('orthographic sheets contain three views, reference and edited values',()=>{
  for (const id of ['LC6-10','LK6-10','LSY18-10/150','LSY19-10/150','LSY20-10/150']) {
    const state=base(id);
    const svg=drawingSvg(model(state),state);
    for (const term of ['主视图','右视图','俯视图','手册值','当前值','KM-','<path']) assert.ok(svg.includes(term));
    assert.ok(!/undefined|NaN|Infinity|<script/.test(svg));
    if (id==='LSY18-10/150') assert.ok(svg.includes('Ø83'));
    if (id==='LSY19-10/150') assert.ok(svg.includes('20 × 87'));
    if (id==='LSY20-10/150') assert.ok(svg.includes('Ø76'));
  }
  const state=base('LC6-10');
  state.params.D_in=47;
  const svg=drawingSvg(model(state),state);
  assert.ok(svg.includes('自定义方案') && svg.includes('Ø47') && svg.includes('>45</text>'));
});
