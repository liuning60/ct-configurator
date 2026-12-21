import {test} from 'node:test';
import assert from 'node:assert/strict';
import {hardwareArt} from '../gateway-art.js';

test('three CTs and four downstream illustrations have self-contained paint servers',()=>{
  const ids=new Set();
  for(const kind of ['ct','ct','ct','meter','rs485','esp32','screen']){
    const svg=hardwareArt(kind);
    assert.match(svg,/^<svg [^>]*viewBox="0 0 112 84"[^>]*aria-label="[^"]+">.+<\/svg>$/);
    assert.doesNotMatch(svg,/NaN|undefined|Infinity|<script|<image|href=/i);
    const own=[...svg.matchAll(/ id="([^"]+)"/g)].map(m=>m[1]);
    const used=[...svg.matchAll(/url\(#([^)]+)\)/g)].map(m=>m[1]);
    assert.deepEqual(new Set(own),new Set(used));
    for(const id of own){
      assert.ok(!ids.has(id));
      ids.add(id);
    }
  }
  assert.throws(()=>hardwareArt('unknown'),RangeError);
});
