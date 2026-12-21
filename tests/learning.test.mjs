import {test} from 'node:test';
import assert from 'node:assert/strict';
import {families} from '../families.js';
import {lessons,transform,loadVA,sampleRms,phases} from '../lessons.js';
import {ratingsFor} from '../electrical-data.js';
import {canonicalRating,defaultRating,previewRating,projectChanges,standardPlan,altered} from '../engineering.js';
import {serialize,writeLink,readLink} from '../library.js';
import {drawingSvg} from '../drawing.js';
import {buildModel} from '../geometry.js';
import {selectionProducts,filterSelection} from '../selection.js';

const id='LSY18-10/150', r=defaultRating(id);
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7, a+' vs '+b);

test('returning from comparison keeps draft ratings and previews a new filter without applying it',()=>{
  const plan=Object.freeze({...standardPlan(id),rating:Object.freeze(r)});
  const one=previewRating(plan,'200/1');
  assert.equal(one.secondary,1);
  assert.equal(one.grade,r.grade);
  assert.equal(one.usage,r.usage);
  assert.equal(previewRating(plan),r);
  assert.equal(previewRating(plan,'200/5'),r);
  assert.equal(previewRating(plan,'999/5'),r);
  assert.equal(previewRating({...plan,rating:one}),one);
  assert.equal(previewRating(standardPlan(id),'200/1').secondary,1);
  assert.equal(previewRating(standardPlan('BH8-0.66/100')),null);
});

test('seven experiments render usable SVG and finite readouts at both endpoints',()=>{
  assert.equal(lessons.length,7);
  for (const d of lessons) for(const k of ['min','value','max']) {
    const inputs=Object.fromEntries(d.controls(r).map(c=>[c.key,c[k]]));
    const [plot,metrics,code]=d.run(inputs,r);
    assert.ok(plot.includes('<path') && !/undefined|NaN|Infinity|<script/.test(plot));
    assert.ok(metrics.every(([,v])=>Number.isFinite(v)||v==='未知'));
    assert.ok(!/undefined|NaN|Infinity/.test(code));
    assert.ok(d.ask[1][d.ask[2]]);
  }
  const [,a]=lessons[0].run({u:6,r:3}),[,b]=lessons[0].run({u:6,r:6});
  assert.deepEqual(a.map(m=>m[1]),[6,2,12]);
  assert.deepEqual(b.map(m=>m[1]),[6,1,6]);
  assert.equal(lessons[6].run({a:0,age:2})[1][2][1],0);
  assert.equal(lessons[6].run({a:0,age:6})[1][2][1],'未知');
});

test('ideal ratio, burden, balanced ABC, RMS and aliasing counterexample',()=>{
  assert.equal(transform(80,r),2);
  assert.equal(transform(100,r),2.5);
  assert.equal(loadVA(5,.1),2.5);
  near(loadVA(5,.1)/loadVA(1,.1),25);
  for(let i=0;i<=360;i+=5)near(phases(100,i,100).reduce((s,x)=>s+x,0),0);
  near(sampleRms(50,100),0);
  near(sampleRms(50,1000),1);
  near(lessons[1].run({deg:270,a:10})[1][2][1],-10*Math.SQRT2);
});

test('all manufacturer ratios work in the interactive exercises',()=>{
  for(const f of families.filter(f=>f.page)){
    assert.ok(defaultRating(f.id));
    for(const v of ratingsFor(f.id)){
      near(transform(v.primary,v),v.secondary);
      const c=lessons[3].controls(v)[0];
      near(loadVA(v.secondary,c.value),.8*v.va);
      assert.ok(c.min<=c.value && c.value<=c.max);
    }
  }
  const products=selectionProducts(ratingsFor);
  assert.deepEqual(filterSelection(products,{shape:'round',diameter:80,pitch:150,ratio:'200/5'}).map(v=>v.id),[id]);
});

test('rating persistence, invalid entries, revisions and sharing without private metadata',()=>{
  const base=standardPlan(id),plan={...base,rating:r};
  assert.deepEqual(r,{usage:'测量',primary:200,secondary:5,grade:'0.5',va:2.5});
  const clean=canonicalRating(id,{...r,note:'private'});
  assert.deepEqual(clean,r);
  assert.throws(()=>serialize({...base,rating:{...r,va:999}}));
  assert.throws(()=>serialize({...base,rating:{...r,grade:'<img>'}}));
  assert.throws(()=>serialize({...base,rating:{...r,primary:50}}));
  assert.throws(()=>serialize({...base,rating:null}));
  assert.equal(altered(plan),false);
  assert.equal(altered({...plan,params:{...plan.params,W:470}}),true);
  assert.deepEqual(projectChanges(plan,plan),[]);
  assert.equal(projectChanges(base,plan)[0][0],'电气参数');
  assert.deepEqual(JSON.parse(serialize(plan)),{version:1,...plan});
  globalThis.location=new URL('https://example.org/ct/?private=yes');
  globalThis.history={replaceState(s,t,hash){location.hash=hash;}};
  const url=writeLink(plan);
  assert.ok(!url.includes('private')&&url.includes('rating='));
  assert.deepEqual(readLink(),plan);
  location.hash='#id=LSY18-10/150&rating=%7B%7D';
  assert.throws(()=>readLink());
  const drawing=drawingSvg(buildModel(id,plan.params,plan.scheme),plan);
  assert.ok(drawing.includes('200/5 A') && drawing.includes('2.5 VA'));
});
