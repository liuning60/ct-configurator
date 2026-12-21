import {test} from 'node:test';
import assert from 'node:assert/strict';
import {
  createGateway, ctModel, rating, limits, topic, query, hex, encodeReply, decodeReply,
} from '../gateway-engine.js';

const baseline=[80,100,60], missing=[null,null,null];
const values=view=>view.channels.map(channel=>channel.value);
const states=view=>view.channels.map(channel=>channel.state);
const last=view=>view.channels.map(channel=>channel.last);
const repeat=(n,callback)=>{for(let i=0;i<n;i++)callback();};

test('gateway: RTU fixtures use FC04, offset 6, six words, high word first and CRC low byte first',()=>{
  // Fixed known frames so a matching bug in both encoder and decoder cannot pass.
  const response='01 04 0C 42 A0 00 00 42 C8 00 00 42 70 00 00 B6 CB';
  const bytes=response.split(' ').map(n=>parseInt(n,16));
  assert.equal(hex(query),'01 04 00 06 00 06 90 09');
  assert.equal(hex(encodeReply(baseline)),response);
  assert.deepEqual(decodeReply(bytes),baseline);
  assert.deepEqual(decodeReply(encodeReply([0,1.125,198.25])),[0,1.125,198.25]);
  assert.deepEqual(decodeReply(encodeReply([null,-1,Infinity])),missing);
  assert.throws(()=>encodeReply([1,2]));
  assert.throws(()=>decodeReply(bytes.slice(0,-1)),/长度/);
  for(let i=0;i<bytes.length;i++){
    const broken=bytes.slice();
    broken[i]^=1;
    assert.throws(()=>decodeReply(broken),i<3?/响应头/:/校验/);
  }
});

test('gateway: each guided step enables the next stage and first delivery is scaled exactly once',()=>{
  const gw=createGateway();
  assert.equal(ctModel,'LC6-10');
  assert.equal(rating.primary,200);
  assert.equal(rating.secondary,5);
  const sensors=gw.seek(1);
  assert.deepEqual(sensors.input,baseline);
  assert.deepEqual(sensors.secondary,[2,2.5,1.5]);
  assert.deepEqual(sensors.measured,missing);
  assert.equal(sensors.meter,false);
  assert.throws(()=>gw.setAction('high'));
  const meter=gw.advance();
  assert.equal(meter.meter,true);
  assert.equal(meter.reader,false);
  assert.deepEqual(meter.measured,baseline);
  assert.deepEqual(meter.local,missing);
  assert.deepEqual(meter.reply,[]);
  const reader=gw.advance();
  assert.equal(reader.reader,true);
  assert.equal(reader.bus,true);
  assert.equal(reader.wifi,false);
  assert.deepEqual(reader.local,baseline);
  assert.deepEqual(decodeReply(reader.reply),baseline);
  for(const view of [sensors,meter,reader]){
    assert.equal(view.link,'waiting');
    assert.equal(view.packet,null);
    assert.equal(view.age,null);
    assert.deepEqual(values(view),missing);
    assert.deepEqual(last(view),missing);
  }
  assert.equal(reader.history.length,0);
  const online=gw.advance();
  assert.equal(online.link,'online');
  assert.equal(online.age,0);
  assert.equal(online.history.length,1);
  assert.deepEqual(values(online),baseline);
  assert.deepEqual(online.packet,{
    gateway:'gw-01',meter:1,seq:1,elapsed_s:online.t,bus:'ok',
    readings:[
      {id:'CT-01',phase:'A',rms_A:80,quality:'ok'},
      {id:'CT-02',phase:'B',rms_A:100,quality:'ok'},
      {id:'CT-03',phase:'C',rms_A:60,quality:'ok'},
    ],
  });
  assert.equal(gw.advance().channels[1].state,'high');
  const outage=gw.advance();
  assert.equal(outage.link,'offline');
  assert.equal(outage.channels[1].last.value,180);
  assert.deepEqual(outage.local,baseline);
  const restored=gw.advance();
  assert.deepEqual(values(restored),baseline);
  assert.equal(restored.link,'online');
  assert.equal(gw.advance().t,restored.t);
});

test('gateway: independent channels, inclusive maximum, strict alert threshold and transition-only events',()=>{
  const gw=createGateway();
  assert.equal(limits.warning,160);
  assert.equal(gw.setCurrent(1,160).channels[1].state,'ok');
  const high=gw.setAction('high');
  assert.deepEqual(high.secondary,[2,4.5,1.5]);
  assert.deepEqual(states(high),['ok','high','ok']);
  assert.equal(high.events[0].level,'bad');
  const count=high.events.length;
  repeat(4,gw.tick);
  assert.equal(gw.view.events.length,count);
  assert.deepEqual(states(gw.setCurrent(0,200)),['high','high','ok']);
  assert.deepEqual(states(gw.setCurrent(2,161)),['high','high','high']);
  assert.deepEqual(states(gw.setCurrent(1,159)),['high','ok','high']);
  for(const pair of [[-1,10],[3,10],[1.5,10],[0,-1],[0,201],[0,NaN],[0,Infinity],[0,'100']])
    assert.throws(()=>gw.setCurrent(...pair),RangeError);
  assert.deepEqual(values(gw.setAction('normal')),baseline);
});

test('gateway: zero is valid and a single invalid meter field keeps its last good timestamp',()=>{
  const gw=createGateway();
  const zero=gw.setAction('zero');
  assert.deepEqual(states(zero),['ok','zero','ok']);
  assert.equal(zero.packet.readings[1].quality,'ok');
  assert.deepEqual(zero.channels[1].last,{t:zero.t,value:0});
  const bad=gw.setAction('invalid');
  assert.equal(bad.link,'online');
  assert.equal(bad.packet.readings[1].quality,'invalid');
  assert.deepEqual(bad.local,[80,null,60]);
  assert.deepEqual(states(bad),['ok','invalid','ok']);
  const active=gw.setCurrent(0,120);
  assert.deepEqual(values(active),[120,null,60]);
  assert.deepEqual(active.channels[1].last,zero.channels[1].last);
  assert.equal(active.channels[2].last.t,active.t);
  assert.deepEqual(active.history.at(-1).values,[120,null,60]);
  assert.deepEqual(values(gw.setAction('recover')),[120,0,60]);
});

test('gateway: RS485 timeout is reported in fresh MQTT messages while the meter still measures',()=>{
  const gw=createGateway(),before=gw.view;
  gw.setAction('bus');
  repeat(8,gw.tick);
  const lost=gw.setCurrent(2,90);
  assert.equal(lost.bus,false);
  assert.equal(lost.wifi,true);
  assert.deepEqual(lost.measured,[80,100,90]);
  assert.deepEqual(lost.reply,[]);
  assert.deepEqual(lost.local,missing);
  assert.equal(lost.link,'timeout');
  assert.equal(lost.packet.bus,'timeout');
  assert.ok(lost.packet.seq>before.packet.seq);
  assert.equal(lost.age,0);
  assert.ok(lost.packet.readings.every(r=>r.quality==='timeout' && r.rms_A===null));
  assert.deepEqual(last(lost),last(before));
  assert.deepEqual(values(lost),missing);
  assert.deepEqual(values(gw.setAction('recover')),[80,100,90]);
});

test('gateway: Wi-Fi outage freezes delivery, not sampling, and stale means strictly over five seconds',()=>{
  const gw=createGateway(),before=gw.view;
  assert.equal(limits.stale,5);
  for(let age=1;age<=7;age++){
    const view=age===1?gw.setAction('wifi'):age===2?gw.setCurrent(0,130):gw.tick();
    assert.equal(view.age,age);
    assert.equal(view.link,age<=5?'pending':'offline');
    assert.equal(view.bus,true);
    assert.equal(view.wifi,false);
    assert.equal(view.local[0],age===1?80:130);
    assert.deepEqual(view.packet,before.packet);
    assert.deepEqual(values(view),missing);
    assert.deepEqual(last(view),last(before));
    assert.deepEqual(view.history.at(-1).values,missing);
  }
  const back=gw.setAction('recover');
  assert.equal(back.link,'online');
  assert.equal(back.packet.seq,before.packet.seq+1);
  assert.equal(back.age,0);
  assert.deepEqual(values(back),[130,100,60]);
  assert.deepEqual(back.channels[0].last,{t:back.t,value:130});
  assert.equal(back.events.filter(e=>e.text.includes('网关离线')).length,1);
  assert.equal(back.events.filter(e=>e.text.includes('通信恢复')).length,1);
});

test('gateway: seeking resets future data and export preserves elapsed time, gaps and rolling bounds',()=>{
  const gw=createGateway();
  for(const n of [0,8,1.2,NaN])assert.throws(()=>gw.seek(n),RangeError);
  const expected=JSON.stringify(gw.exportData());
  gw.seek(6);
  assert.equal(gw.view.age,6);
  assert.equal(gw.view.history.filter(s=>s.values.every(v=>v===null)).length,6);
  gw.seek(1);
  assert.equal(gw.view.t,0);
  assert.equal(gw.view.packet,null);
  assert.deepEqual(gw.view.history,[]);
  assert.deepEqual(last(gw.view),missing);
  gw.seek(4);
  assert.equal(JSON.stringify(gw.exportData()),expected);
  repeat(40,()=>{gw.setAction('high');gw.setAction('normal');});
  gw.setAction('wifi');
  const out=JSON.parse(JSON.stringify(gw.exportData()));
  assert.equal(out.simulation,true);
  assert.equal(out.topic,topic);
  assert.equal(out.threshold_A,160);
  assert.equal(out.elapsed_s,gw.view.t);
  assert.equal(out.last_delivery.elapsed_s,out.elapsed_s-1);
  assert.equal(out.events.length,60);
  assert.equal(out.history.length,60);
  assert.deepEqual(out.history.at(-1).values,missing);
  assert.ok(out.history.every((entry,i)=>entry.t===out.elapsed_s-59+i));
  assert.ok(out.events.every((event,i)=>!i || event.t<=out.events[i-1].t));
});
