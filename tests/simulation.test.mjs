import assert from 'node:assert/strict';
import { alarmFor, createSimulation, phaseAnchors, simulationSample } from '../simulation.js';
import { families, defaults } from '../families.js';

const ratio={primary:200,secondary:5};
const start=1_800_000_000_000;
const sim=createSimulation(3,ratio,start);
assert.equal(sim.events.length,1);
assert.equal(sim.mode,'normal');
assert.equal(sim.history.length,61);
assert.equal(sim.history[0].time,start-60000);
assert.equal(sim.last.time,start);
assert.equal(sim.alarm,null);
assert.equal(sim.last.secondary[0],sim.last.primary[0]*5/200);
assert.equal(alarmFor({primary:[200],temperature:75},ratio),null);
assert.equal(alarmFor({primary:[201],temperature:75},ratio).phase,0);
assert.equal(alarmFor({primary:[200],temperature:75.1},ratio).type,'temperature');

sim.setMode('current',start+1000);
assert.equal(sim.alarm.phase,1);
assert.match(sim.alarm.text,/B 相/);
assert.equal(sim.last.secondary[1]>5,true);
assert.equal(sim.last.secondary[0]<5,true);
assert.equal(sim.last.secondary[2]<5,true);
for (let i=2;i<=7;i++) sim.tick(start+i*1000);
assert.equal(sim.events.length,2,'a sustained alarm should be logged once');
sim.setMode('temperature',start+8000);
assert.equal(sim.alarm.type,'temperature');
assert.equal(sim.last.temperature>75,true);
assert.equal(sim.events.length,4);
assert.match(sim.events[1].text,/电流恢复/);

const last=sim.last;
sim.setMode('offline',start+9000);
for (let i=10;i<=20;i++) sim.tick(start+i*1000);
assert.equal(sim.last,last);
assert.equal(sim.alarm,null);
assert.equal(sim.events.length,5);
sim.setPaused(true,start+20500);
assert.equal(sim.paused,false);
sim.setMode('normal',start+21000);
assert.equal(sim.last.time,start+21000);
assert.equal(sim.last.gap,true);
assert.equal(sim.alarm,null);
assert.equal(sim.events.filter(e=>e.text==='设备重新上线').length,1);
assert.ok(sim.events.some(e=>e.text==='温度恢复正常'));
sim.setPaused(true,start+22000);
sim.tick(start+23000);
sim.setMode('current',start+24000);
assert.equal(sim.mode,'normal');
assert.equal(sim.last.time,start+21000);
sim.setPaused(false,start+25000);
assert.equal(sim.last.time,start+25000);
assert.equal(sim.last.gap,true);
sim.tick(start+26000);
assert.equal(sim.last.gap,false);
sim.setMode('offline',start+27000);
sim.setMode('current',start+130000);
assert.equal(sim.history.length,1,'stale samples outside the chart window should expire on reconnect');
sim.reset(start+131000);
assert.equal(sim.mode,'normal');
assert.equal(sim.history.length,61);
assert.equal(sim.events.length,1);
assert.equal(sim.alarm,null);

for (const count of [1,3]) {
  const r={primary:600,secondary:1};
  const channel=count===3?1:0;
  for (let t=0;t<150;t++) {
    const normal=simulationSample(t,count,r);
    assert.equal(alarmFor(normal,r),null);
    assert.equal(normal.primary.length,count);
    const fault=simulationSample(t,count,r,'current');
    assert.equal(alarmFor(fault,r).phase,channel);
    assert.equal(fault.secondary[channel]>1,true);
    assert.equal(alarmFor(simulationSample(t,count,r,'temperature'),r).type,'temperature');
  }
}
const single=createSimulation(1,{primary:100,secondary:5},start);
single.setMode('current',start+500);
assert.equal(single.alarm.text,'单相电流超限');
for(let i=1;i<180;i++) single.setMode(i%2?'normal':'current',start+500+i);
assert.equal(single.events.length,30);
assert.equal(single.history.length,120);
assert.throws(()=>createSimulation(2,ratio),RangeError);
assert.throws(()=>createSimulation(3,{primary:0,secondary:5}),RangeError);
assert.throws(()=>createSimulation(1,{primary:100,secondary:NaN}),RangeError);

for(const {id,series} of families) {
  const params=defaults(id);
  const marks=phaseAnchors({id,params});
  assert.equal(marks.length,series==='LSY'?3:1);
  for(const m of marks) {
    assert.ok([m.x,m.z,m.width,m.height].every(Number.isFinite),id);
    assert.ok(m.width>0 && m.height>0,id);
  }
  if (series==='LSY') {
    assert.deepEqual(marks.map(m=>m.x),[-params.pitch,0,params.pitch]);
    assert.ok(marks.every(m=>m.z===params.axisZ));
  }
}
const id='LSY18-10/150';
assert.deepEqual(phaseAnchors({id,params:defaults(id)})[1],
  {x:0,z:81,width:83,height:83,rectangular:false});
console.log('Passed phase positions, ratio conversion, trend history, alarms, pause, disconnect and reset checks.');
