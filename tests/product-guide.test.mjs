import {test} from 'node:test';
import assert from 'node:assert/strict';
import {families} from '../families.js';
import {guideMatches,manualProducts} from '../product-guide.js';

test('product guide distinguishes 43 live models from manual-only references',()=>{
  const models=guideMatches('','model');
  assert.equal(models.length,43);
  assert.deepEqual(models.map(x=>x.id),families.filter(x=>x.page).map(x=>x.id));
  const other=guideMatches('','reference');
  assert.equal(other.length,48);
  assert.equal(manualProducts.length,91);
  assert.ok(other.every(x=>!x.series && !x.drawing));
  assert.equal(new Set(manualProducts.map(x=>x.id)).size,91);
  assert.ok(manualProducts.every((x,i)=>i===0 || x.page>manualProducts[i-1].page));
  assert.deepEqual(guideMatches('BH8'),[]);
});

test('search accepts category, model, drawing and exact printed page',()=>{
  const first=q=>guideMatches(q)[0];
  assert.equal(first('ＬＳＹ１８－１０／１５０').page,86);
  assert.equal(first('km 1806066').id,'LSY18-10/150');
  assert.equal(first(' P 86 ').id,'LSY18-10/150');
  assert.equal(first('LZW32II-10').page,109);
  assert.equal(first('CSH-Ø200').page,106);
  assert.equal(first('LMK1-0.66/80').page,50);
  assert.equal(first('P58').id,'LXZ4-10/120');
  assert.equal(first('铁芯').page,115);
  assert.equal(guideMatches('零序').length,12);
  assert.equal(guideMatches('套管').length,11);
  assert.equal(guideMatches('开启式','model').length,14);
  assert.equal(guideMatches('开启式','reference').length,3);
  assert.equal(guideMatches('P5').length,0);
  assert.deepEqual(guideMatches('<img src=x>'),[]);
});
