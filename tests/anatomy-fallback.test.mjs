import test from 'node:test';
import assert from 'node:assert/strict';
import { fallbackDiagram } from '../anatomy-fallback.js';

test('anatomy SVG exposes all five selectable parts and keeps fixed layers around the conductor',()=>{
  const labels={primary:'一次导体',core:'环形铁芯',winding:'二次绕组',insulation:'绝缘外壳',meter:'测量仪表'};
  for(const [part,label] of Object.entries(labels)){
    for(const spread of [0,.375,1]){
      const svg=fallbackDiagram({part,spread,flow:.9,flux:-.6});
      assert.ok(svg.startsWith('<svg ')&&svg.endsWith('</svg>'));
      assert.ok(svg.includes('当前选中'+label));
      assert.doesNotMatch(svg,/NaN|Infinity|undefined|<script|<image|href=/);
      const parts=[...svg.matchAll(/data-part="([a-z]+)"/g)].map(m=>m[1]);
      assert.deepEqual(new Set(parts),new Set(Object.keys(labels)));
      const i=parts.indexOf('primary');
      assert.equal(parts[i-1],'core');
      assert.equal(parts[i+1],'core');
      assert.equal(parts.at(-1),part);
    }
  }
});

test('exploding the diagram moves both leads with the winding, retaining the meter connections',()=>{
  const states=[0,.5,1].map(spread=>fallbackDiagram({spread}));
  const wires=states.map(svg=>[...svg.matchAll(/d="M([\d.]+) [\d.]+C[^"]+H784Q812 [^"]+V(\d+)" fill="none" stroke="#ffb565"/g)]);
  for(const pair of wires)assert.deepEqual(pair.map(m=>+m[2]),[184,316]);
  for(const i of [0,1]){
    const x=wires.map(pair=>Number(pair[i][1]));
    assert.ok(x[0]<x[1]&&x[1]<x[2]);
  }
});

test('field and current indicators are independent, reversible and disappear at zero',()=>{
  const draw=(flow,flux,showField=true)=>fallbackDiagram({flow,flux,showField});
  assert.equal(draw(-1,1,false),draw(0,0));
  assert.notEqual(draw(-1,0),draw(1,0));
  assert.notEqual(draw(0,-1),draw(0,1));
  assert.doesNotMatch(draw(1,0),/stroke-dasharray/);
  assert.match(draw(0,1),/stroke-dasharray/);
  assert.equal(draw(2,-4),draw(1,-1));
  assert.equal(fallbackDiagram({part:'<script>',flow:NaN,flux:Infinity,spread:-1}),fallbackDiagram());
});
