import {test} from 'node:test';
import assert from 'node:assert/strict';
import {principleSample,waveMarkup,waveNote} from '../principle.js';

const ratio={primary:200,secondary:5};
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-8,`${x} ≠ ${y}`);

test('principle uses amperes for both RMS and instantaneous meter currents',()=>{
  for(const secondary of [1,5]) {
    const samples=Array.from({length:360},(_,deg)=>principleSample({...ratio,secondary},40,deg));
    const rms=key=>Math.sqrt(samples.reduce((sum,s)=>sum+s[key]**2,0)/samples.length);
    near(rms('i1'),80);
    near(rms('i2'),.4*secondary);
    for(const s of samples) {
      near(s.rms1,80);
      near(s.rms2,.4*secondary);
      near(s.i1*secondary/200,s.i2);
    }
  }
});

test('resistive meter EMF follows flux slope and crosses zero at flux extrema',()=>{
  const sample=deg=>principleSample(ratio,50,deg);
  for(const [deg,flux,emf] of [[0,-.5,0],[90,0,.5],[180,.5,0],[270,0,-.5],[360,-.5,0]]) {
    const s=sample(deg);
    assert.equal(s.flux,flux);
    assert.equal(s.emf,emf);
    near(s.i2,5*Math.SQRT2*emf);
  }
  for(let d=1;d<360;d+=7) {
    const derivative=(sample(d+.001).flux-sample(d-.001).flux)/(.002*Math.PI/180);
    near(derivative,sample(d).emf);
  }
  for(const deg of [0,90,180,270,360]) {
    assert.deepEqual(principleSample(ratio,0,deg),{rms1:0,rms2:0,i1:0,i2:0,flux:0,emf:0});
  }
});

test('one 50 Hz period, stable units and cursor markers on both normalized traces',()=>{
  assert.match(waveNote,/额定峰值/);
  for(const pct of [0,40,100]) for(const deg of [0,45,90,180,270,360]) {
    const svg=waveMarkup(ratio,pct,deg);
    assert.ok(svg.startsWith('<svg ') && svg.endsWith('</svg>'));
    assert.doesNotMatch(svg,/NaN|Infinity|undefined|<script/);
    assert.match(svg,/50 Hz/);
    assert.match(svg,/20 ms/);
    const markers=[...svg.matchAll(/<circle cx="([\d.]+)" cy="([\d.]+)"/g)];
    assert.equal(markers.length,2);
    const {flux,i2}=principleSample(ratio,pct,deg);
    for(const [index,value] of [flux,i2/(5*Math.SQRT2)].entries()){
      near(Number(markers[index][1]),40+492*deg/360);
      assert.ok(Math.abs(Number(markers[index][2])-(75-39*value))<.006);
    }
  }
});
