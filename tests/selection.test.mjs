import {test} from 'node:test';
import assert from 'node:assert/strict';
import {selectionProducts, filterSelection, comparisonRows} from '../selection.js';

const catalog=selectionProducts();
const find=query=>filterSelection(catalog,query);
const ids=query=>find(query).map(p=>p.id);

test('only manual-listed products are selectable, including search by reference',()=>{
  assert.equal(catalog.length,43);
  assert.deepEqual(['LC','LK','LSY'].map(series=>find({series}).length),[8,14,21]);
  assert.deepEqual(ids({keyword:'BH8'}),[]);
  assert.deepEqual(ids({keyword:' km-1806066 '}),['LSY18-10/150']);
  assert.deepEqual(ids({keyword:'ｌｓｙ１８－１０／１５０'}),['LSY18-10/150']);
  for (const item of catalog) {
    assert.ok(item.fields.every(d=>!d.formula));
    assert.ok(item.thickness>0 && item.opening && item.drawing && item.page>0);
  }
});

test('LSY bore and pitch preset, thickness and rectangular cutoffs',()=>{
  const preset={series:'LSY',shape:'round',diameter:'80',pitch:'150'};
  assert.deepEqual(ids(preset),['LSY18-10/150']);
  assert.deepEqual(ids({...preset,diameter:83,thickness:85}),['LSY18-10/150']);
  assert.deepEqual(ids({...preset,diameter:84}),[]);
  assert.deepEqual(ids({...preset,thickness:84}),[]);
  assert.deepEqual(ids({shape:'window',width:20,height:87,pitch:150}),['LSY19-10/150']);
  assert.deepEqual(ids({height:87.1}),[]);
  assert.deepEqual(ids({width:21}),[]);
  assert.deepEqual(ids({series:'LC',pitch:150}),[]);
  assert.deepEqual(ids({series:'LC',thickness:30}),['LC1-10']);
  for (const diameter of [-5,NaN,Infinity,0]) assert.deepEqual(ids({diameter}),[]);
});

test('LK flat selection uses printed clear span, never nominal Ø or estimated span',()=>{
  assert.deepEqual(ids({series:'LK',shape:'flat',diameter:51}),['LK1-10','LK2-10']);
  assert.deepEqual(ids({series:'LK',shape:'flat',diameter:61}),[]);
  assert.deepEqual(ids({series:'LK',shape:'round',diameter:60}),['LK5-10','LK14-10']);
  const [lk13]=find({keyword:'LK13'});
  assert.equal(lk13.shape,'flat');
  assert.equal(lk13.clearance,undefined);
  assert.deepEqual(ids({keyword:'LK13',diameter:1}),[]);
});

test('a ratio only matches an explicit record, unrecorded products remain available by default',()=>{
  const part={primary:200,secondary:5,usage:'测量',grade:'0.5',va:2.5};
  const products=selectionProducts(id=>id==='LC6-10'?[part,part,{...part,primary:100}]:[]);
  assert.equal(filterSelection(products).length,43);
  assert.deepEqual(filterSelection(products,{ratio:'200/5'}).map(p=>p.id),['LC6-10']);
  assert.deepEqual(filterSelection(products,{ratio:'200/1'}),[]);
  assert.deepEqual(filterSelection(products,{ratio:'100/5'})[0].ratio,['100/5','200/5']);
});

test('comparison highlights engineering differences, preserves source and thread designations',()=>{
  const a=find({keyword:'LSY18'})[0], b=find({keyword:'LSY19'})[0], c=find({keyword:'LSY20'})[0];
  const rows=comparisonRows([a,b,c]);
  const row=label=>rows.find(r=>r.label===label);
  assert.equal(row('相间距').different,false);
  assert.equal(row('主体厚度').different,true);
  assert.deepEqual(row('穿芯尺寸').values,['Ø83','20 × 87','Ø76']);
  assert.deepEqual(row('正面安装孔').values,['M10','M8','Ø10']);
  assert.deepEqual(row('印刷页 / PDF 页').values,['86 / 95','87 / 96','88 / 97']);
  assert.ok(row('图号').source);
  assert.ok(!row('端子方位角'));
  const flat=comparisonRows([find({keyword:'LK13-'})[0],find({keyword:'LK10-'})[0]]);
  assert.deepEqual(flat.find(r=>r.label==='平边净距').values,['未标注',50]);
});
