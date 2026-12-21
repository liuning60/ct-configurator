import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {anatomyModel} from '../anatomy-model.js';
import {anatomyReference} from '../anatomy.js';
import {standardPlan,previewRating} from '../engineering.js';
import {families} from '../families.js';
import {principleSample} from '../principle.js';

test('all five exploded groups and their closed leads keep finite independent poses',()=>{
  const scene=anatomyModel();
  assert.equal(scene.root.children.length,5);
  for(const group of Object.values(scene.groups)){
    assert.ok(scene.pickable.some(m=>m.userData.part===group.name));
  }
  for(const m of scene.pickable)assert.ok(m.geometry.attributes.position.array.every(Number.isFinite));
  for(const spread of [0,.3,1,0]){
    scene.update({part:'winding',spread,flow:1,flux:-.4,showField:true});
    scene.root.updateMatrixWorld();
    assert.deepEqual(scene.groups.winding.position,scene.groups.meter.position);
    assert.equal(scene.groups.core.position.length(),0);
    assert.equal(scene.groups.primary.position.length(),0);
    assert.equal(scene.groups.winding.position.x>0,spread>0);
    assert.equal(scene.groups.insulation.position.x<0,spread>0);
    assert.ok(scene.indicators.every(item=>item.mark.visible));
  }
  scene.update({part:'primary',spread:0,flow:0,flux:0,showField:true});
  assert.ok(scene.indicators.every(item=>!item.mark.visible));
  scene.update({part:'core',spread:1,flow:1,flux:-1,showField:false});
  assert.ok(scene.indicators.every(item=>!item.mark.visible));
});

test('anatomy uses the selected ratio, with explicit reference defaults for unconfigured models',()=>{
  for(const item of families.filter(f=>f.page)){
    const plan=standardPlan(item.id);
    const ref=anatomyReference(plan);
    assert.equal(ref.reference,true);
    assert.equal(ref.id,item.id);
    assert.equal(ref.page,item.page);
    assert.equal(ref.custom,false);
    assert.ok(ref.rating.primary>0);
    assert.equal(plan.rating,undefined);
  }
  const p=standardPlan('LSY18-10/150');
  p.rating=previewRating(p,'200/1');
  const ref=anatomyReference(p);
  assert.equal(ref.reference,false);
  const a=principleSample(ref.rating,40,90), b=principleSample(ref.rating,40,270);
  assert.equal(a.rms1,80);
  assert.equal(a.rms2,.4);
  assert.equal(b.rms2,a.rms2);
  assert.equal(b.i2,-a.i2);
  assert.equal(anatomyReference(standardPlan('BH8-0.66/100')).id,p.id);
});

test('standalone entry points contain the manufacturer mark and full name without remote dependencies',()=>{
  const svg=readFileSync('brand-mark.svg');
  assert.doesNotMatch(svg.toString(),/<script|<image|href=|<foreignObject/i);
  for(const path of ['index.html','dimensions.html']){
    const html=readFileSync(path,'utf8');
    assert.ok(html.includes('河北中开明泰电力科技有限公司'));
    assert.ok(html.includes('data:image/svg+xml;base64,'+svg.toString('base64')));
    assert.doesNotMatch(html,/<(?:link|img|script)[^>]*(?:src|href)="https?:\/\//i);
    assert.doesNotMatch(html,/\/Users\/|\/private\/tmp\//);
  }
});
