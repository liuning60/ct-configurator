import { ratingsFor } from './electrical-data.js';

// Separate emulated meter, gateway and subscriber clocks/data. No network or device IO.
export const ctModel='LC6-10';
export const rating=ratingsFor(ctModel).find(v=>v.usage==='测量' && v.grade==='0.5' && v.primary===200 && v.secondary===5);
export const topic='lab/cabinet-01/gw-01/current';
export const limits={warning:160,stale:5,maximum:rating.primary};
const base=[80,100,60], ids=['CT-01','CT-02','CT-03'];
const scale=rating.primary/rating.secondary;
const round=v=>Number(v.toFixed(3));
const empty=()=>[null,null,null];

// Exercise format: SDM630MCT V1.2 input register map, FC04 at offset 6,
// 3 x float32, high word first. The lab emulates scaled primary amperes.
function appendCheck(prefix){
  let crc=0xffff;
  for(const byte of prefix){
    crc^=byte;
    for(let bit=0;bit<8;bit++)crc=(crc&1)?((crc>>>1)^0xa001):(crc>>>1);
  }
  return [...prefix,crc&255,crc>>>8];
}
export const query=appendCheck([1,4,0,6,0,6]);
export function encodeReply(amps){
  if(amps.length!==3)throw Error('需要三路读数');
  const data=new DataView(new ArrayBuffer(12));
  amps.forEach((a,i)=>data.setFloat32(i*4,a===null?NaN:a,false));
  return appendCheck([1,4,12,...new Uint8Array(data.buffer)]);
}
export function decodeReply(bytes){
  if(bytes.length!==17||bytes[0]!==1||bytes[1]!==4||bytes[2]!==12)throw Error('响应头或长度错误');
  const check=appendCheck(bytes.slice(0,-2));
  if(bytes[15]!==check[15]||bytes[16]!==check[16])throw Error('帧校验失败');
  const data=new DataView(Uint8Array.from(bytes).buffer);
  return ids.map((_,i)=>{
    const n=data.getFloat32(3+i*4,false);
    return Number.isFinite(n)&&n>=0?round(n):null;
  });
}
export const hex=bytes=>bytes.map(v=>v.toString(16).padStart(2,'0')).join(' ').toUpperCase();
export const actions=['normal','high','zero','invalid','bus','wifi','recover'];
export function createGateway(){
  let input,seq,stage,t,mode,packet,previous,local,view;
  const history=[],events=[],last=empty();
  function log(text,level='info'){
    events.unshift({t,text,level});
    if(events.length>60)events.pop();
  }
  function tick(){
    t++;
    const meter=stage>=2,reader=stage>=3,monitor=stage>=4;
    const bus=reader && mode!=='bus',wifi=monitor && mode!=='wifi';
    const secondary=input.map(a=>round(a/scale));
    const measured=meter?secondary.map((a,i)=>mode==='invalid'&&i===1?null:round(a*scale)):empty();
    const reply=bus?encodeReply(measured):[];
    local=bus?decodeReply(reply):empty();
    if(wifi){
      packet={gateway:'gw-01',meter:1,seq:++seq,elapsed_s:t,bus:bus?'ok':'timeout',
        readings:ids.map((id,i)=>({id,phase:'ABC'[i],rms_A:local[i],quality:!bus?'timeout':local[i]===null?'invalid':'ok'}))};
      // Publish/subscribe boundary. Only successfully delivered readings can refresh last[].
      packet=JSON.parse(JSON.stringify(packet));
      for(const [i,v] of packet.readings.entries())if(v.rms_A!==null)last[i]={t,value:v.rms_A};
    }
    const age=packet?t-packet.elapsed_s:null;
    const link=!monitor?'waiting':age===null||age>limits.stale?'offline':age>0?'pending':packet.bus==='timeout'?'timeout':'online';
    const channels=ids.map((id,i)=>{
      const value=link==='online'?packet.readings[i].rms_A:null;
      const state=link!=='online'?link:value===null?'invalid':value>limits.warning?'high':value===0?'zero':'ok';
      return {id,phase:'ABC'[i],state,value,last:last[i]?{...last[i]}:null};
    });
    if(previous?.link!==link){
      if(link==='offline')log('超过 5 秒没收到消息，网关离线','bad');
      if(link==='timeout')log('网关在线，仪表轮询超时','bad');
      if(link==='pending')log('消息中断，等待下一包','warn');
      if(link==='online')log(previous?.link==='waiting'?'网页收到三路读数':'通信恢复，已收到新数据','good');
    }
    for(const [i,ch] of channels.entries()){
      const before=previous?.channels[i].state;
      if(before===ch.state)continue;
      if(ch.state==='high')log(ch.id+' 超过演示阈值 · '+ch.value+' A','bad');
      if(ch.state==='invalid')log(ch.id+' 数据无效，其他通道继续更新','bad');
      if(ch.state==='zero')log(ch.id+' 收到有效的 0 A 读数','warn');
      if(ch.state==='ok' && ['invalid','high','zero'].includes(before))log(ch.id+' 读数恢复','good');
    }
    if(monitor){
      history.push({t,values:channels.map(c=>c.value)});
      if(history.length>60)history.shift();
    }
    view={stage,t,mode,input:[...input],secondary,measured,local,link,channels,packet,reply,
      age,reader,meter,monitor,wifi,bus,history,events};
    previous=view;
    return view;
  }
  function setAction(action){
    if(!actions.includes(action)||stage<4)throw Error('请先启动监控');
    if(action==='normal')input=[...base];
    if(action==='high')input[1]=180;
    if(action==='zero')input[1]=0;
    mode=['wifi','bus','invalid'].includes(action)?action:'normal';
    return tick();
  }
  function setCurrent(i,amps){
    if(!Number.isInteger(i)||i<0||i>2||!Number.isFinite(amps)||amps<0||amps>limits.maximum)throw RangeError('电流超出实验范围');
    input[i]=Math.round(amps);
    return tick();
  }
  function step(n){
    stage=n;
    if(n===1)log('准备三只 LC6-10 · 200/5 A');
    if(n===2)log('仪表按 40 倍变比显示一次值');
    if(n===3)log('ESP32 已读取 6 个输入寄存器');
    if(n===5)return setAction('high');
    if(n===6){
      mode='wifi';input[1]=base[1];
      for(let i=0;i<=limits.stale;i++)tick();
      return view;
    }
    if(n===7)return setAction('recover');
    return tick();
  }
  // Seeking reconstructs a reproducible lesson without carrying a future packet backwards.
  function seek(n){
    if(!Number.isInteger(n)||n<1||n>7)throw RangeError('未知步骤');
    input=[...base];mode='normal';seq=0;t=-1;previous=packet=null;
    last.fill(null);events.length=history.length=0;
    for(let i=1;i<=n;i++){
      step(i);
      if(i>=4&&i<=5)for(let j=0;j<7;j++)tick();
    }
    return view;
  }
  seek(4);
  return {tick,seek,setAction,setCurrent,get view(){return view;},
    advance(){if(stage<7)step(stage+1);return view;},
    exportData(){return {simulation:true,topic,elapsed_s:t,threshold_A:limits.warning,
      last_delivery:packet,link:view.link,channels:view.channels,history,events};}};
}
