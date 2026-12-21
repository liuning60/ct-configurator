import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { buildModel } from './geometry.js';
import { defaults, getFamily, validate } from './families.js';
import { icon } from './icons.js';

const DEMO_ID = 'LSY18-10/150';
const PERIOD = 60;
const TEMP_LIMIT = 75;
const COLORS = ['#53c6ff', '#36dab8', '#ffc366'];
const ALARM = '#ff8177';
const modes = ['normal', 'current', 'temperature', 'offline'];
const phaseName = (count, index) => count === 1 ? '单相' : 'ABC'[index] + ' 相';
const clock = time => new Date(time).toTimeString().slice(0, 8);

// These deterministic effective values are teaching signals, not measurements or winding calculations.
export function simulationSample(step, phaseCount, ratio, mode = 'normal') {
  const primary = Array.from({ length: phaseCount }, (_, i) => {
    const abnormal = mode === 'current' && i === (phaseCount === 3 ? 1 : 0);
    const baseline = abnormal ? 1.16 : [0.61, 0.52, 0.43][i];
    const signal = baseline + 0.033 * Math.sin(step * 0.35 + i)
      + 0.019 * Math.sin(step * 0.87 + 4 * i) + 0.012 * Math.cos(step * 1.68);
    return Number((signal * ratio.primary).toFixed(1));
  });
  const secondary = primary.map(x => x * ratio.secondary / ratio.primary);
  const temperature = Number(((mode === 'temperature' ? 83 : 36) + 2.1 * Math.sin(step / 13)).toFixed(1));
  return { primary, secondary, temperature };
}

export function alarmFor(sample, ratio) {
  const phase = sample.primary.findIndex(x => x > ratio.primary);
  if (phase >= 0) return { type:'current', phase, text:phaseName(sample.primary.length, phase) + '电流超限' };
  if (sample.temperature > TEMP_LIMIT) return { type:'temperature', text:'温度超限' };
  return null;
}

// Only transitions create events. A disconnected device contributes no measurement, not a zero.
export function createSimulation(count = 3, ratio = {primary:200,secondary:5}, now = Date.now()) {
  if (![1,3].includes(count) || !Number.isFinite(ratio.primary) || !Number.isFinite(ratio.secondary) ||
      ratio.primary <= 0 || ratio.secondary <= 0) throw new RangeError('请检查相数和变比');
  const history = [], events = [];
  let step, mode, paused, alarm, gap;
  function event(time, text, severity = 'ok') {
    events.unshift({time,text,severity});
    events.length = Math.min(30, events.length);
  }
  function tick(time = Date.now()) {
    if (paused || mode === 'offline') return;
    const sample = { ...simulationSample(step++, count, ratio, mode), time, gap };
    gap = false;
    const next = alarmFor(sample,ratio);
    if (alarm?.type !== next?.type) {
      if (alarm) event(time,alarm.type === 'temperature' ? '温度恢复正常' : '电流恢复正常');
      if (next) {
        const detail = next.type === 'current' ? sample.primary[next.phase].toFixed(1) + ' A' : sample.temperature + ' °C';
        event(time,next.text+' · '+detail,'alarm');
      }
    }
    alarm = next;
    history.push(sample);
    while (history.length > 120 || time - history[0].time > PERIOD * 1000) history.shift();
  }
  function setMode(value,time = Date.now()) {
    if (paused || mode === value || !modes.includes(value)) return;
    if (value === 'offline') {
      event(time,'设备离线 · 保留最后读数','offline');
      gap = true;
    } else if (mode === 'offline') {
      event(time,'设备重新上线');
    }
    mode = value;
    tick(time);
  }
  function setPaused(value,time = Date.now()) {
    if (paused === value || mode === 'offline') return;
    paused = value;
    if (!paused) { gap = true; tick(time); }
  }
  function reset(time = Date.now()) {
    step=0; mode='normal'; paused=false; alarm=null; gap=false;
    history.length=events.length=0;
    // Prefill a minute for an immediately legible trend and a baseline for comparison.
    for (let i=PERIOD; i>=0; i--) tick(time - i*1000);
    event(time,'模拟启动 · 已生成一分钟基线');
  }
  reset(now);
  return {
    history, events, count, ratio, tick, setMode, reset, setPaused,
    get mode(){return mode;},
    get paused(){return paused;},
    get alarm(){return mode === 'offline' ? null : alarm;},
    get last(){return history[history.length-1];},
  };
}

// Project labels from the geometric openings, including the LSY rectangular-window variant.
export function phaseAnchors({id,params:p}) {
  const rectangular = !p.D_in;
  if (id.startsWith('LSY')) return [-1,0,1].map(phase=>({
    x:phase*p.pitch, z:p.axisZ, width:p.D_in || p.winW, height:p.D_in || p.winH, rectangular
  }));
  if (id.startsWith('BH')) return [{
    x:(p.WIN_L-p.WIN_R)/2, z:(p.H+p.WIN_B-p.WIN_T)/2,
    width:p.W-p.WIN_R-p.WIN_L, height:p.H-p.WIN_T-p.WIN_B, rectangular:true,
  }];
  return [{x:0, z:p.H_core ?? p.D_out/2 + (p.baseZ || 0) + (p.split_gap || 0)/2,
    width:p.D_in, height:p.clear_span || p.D_in, rectangular:false}];
}

function release(model) {
  if (!model) return;
  model.removeFromParent();
  const resources=new Set();
  model.traverse(obj=>{
    if (obj.isMesh) {
      resources.add(obj.material);
      resources.add(obj.geometry);
      if (obj.material.map) resources.add(obj.material.map);
    }
  });
  for (const resource of resources) resource.dispose();
}

function modelView(viewport, resetButton, hint) {
  const stage = document.createElement('div');
  const overlay = document.createElement('div');
  stage.className='sim-render';
  overlay.className='sim-markers';
  viewport.append(stage,overlay);
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1,1,1,-1,0.1,20000);
  camera.up.set(0,0,1);
  const center = new THREE.Vector3();
  let model, renderer, controls, size, round, anchors, depth, state;
  let frame=0, markers=[], activePhase=-1;
  const light = new THREE.HemisphereLight(0xedf6ff,0x9eadce,1.75);
  light.position.set(0,0,1);
  scene.add(light);
  for (const [x,y,z,power] of [[3,-4,6,2.6],[-5,1,1,1.3],[4,3,2,1.1]]) {
    const source=new THREE.DirectionalLight(0xf5faff,power);
    source.position.set(x,y,z);
    scene.add(source);
  }
  function schedule() {
    if (!frame) frame=requestAnimationFrame(draw);
  }
  function fallback() {
    renderer=null;
    controls?.dispose();
    controls=null;
    resetButton.hidden=true;
    hint.textContent='正视示意 · 三维预览不可用';
    schedule();
  }
  function setup() {
    new ResizeObserver(schedule).observe(viewport);
    try {
      const canvas=document.createElement('canvas');
      const context=canvas.getContext('webgl2',{alpha:true,antialias:true});
      if (!context) return fallback();
      renderer = new THREE.WebGLRenderer({canvas,context,alpha:true,antialias:true});
      renderer.setPixelRatio(Math.min(2,window.devicePixelRatio || 1));
      stage.replaceChildren(renderer.domElement);
      renderer.domElement.addEventListener('webglcontextlost',fallback,{once:true});
      controls = new OrbitControls(camera, renderer.domElement);
      controls.enablePan=false;
      controls.enableZoom=false;
      controls.rotateSpeed=0.8;
      controls.addEventListener('change',schedule);
      resetButton.onclick=reset;
    } catch { fallback(); }
  }
  function reset() {
    if (!renderer || !model) return;
    const direction=round ? new THREE.Vector3(1,-0.36,0.25) : new THREE.Vector3(0.32,-1,0.26);
    camera.position.copy(center).addScaledVector(direction,Math.max(300,size.length()*1.8));
    controls.target.copy(center);
    controls.update();
    schedule();
  }
  function draw() {
    frame=0;
    const width = viewport.clientWidth, height = viewport.clientHeight;
    if (!width || !height || !state) return;
    if (!renderer) return frontView(width,height);
    renderer.setSize(width,height,false);
    camera.updateMatrixWorld();
    const matrix = camera.matrixWorldInverse.elements;
    // Fit the projected envelope in both axes while rotating.
    const extent = axis => Math.abs(matrix[axis])*size.x + Math.abs(matrix[axis+4])*size.y + Math.abs(matrix[axis+8])*size.z;
    const scale = Math.min(width*0.88/extent(0),height*0.87/extent(1));
    camera.left= -width/scale/2; camera.right= -camera.left;
    camera.top=height/scale/2; camera.bottom= -camera.top;
    camera.updateProjectionMatrix();
    renderer.render(scene,camera);
    const side = (round ? camera.position.x-center.x : center.y-camera.position.y)>=0 ? 1 : -1;
    anchors.forEach(({x,z},i)=>{
      const pos = round ? new THREE.Vector3(side*depth/2,x,z) : new THREE.Vector3(x,-side*depth/2,z);
      pos.project(camera);
      placeMarker(i,(pos.x+1)*width/2,(1-pos.y)*height/2,scale);
    });
  }
  function placeMarker(i,x,y,scale) {
    const mark=markers[i];
    const radius=Math.min(18,Math.max(9,Math.min(anchors[i].width,anchors[i].height)*scale*0.24));
    mark.style.left=x+'px'; mark.style.top=y+'px';
    mark.style.width=mark.style.height=radius*2+'px';
    mark.style.fontSize=Math.min(15,radius+1)+'px';
    mark.hidden=markers.some((m,j)=>j<i && !m.hidden &&
      Math.hypot(parseFloat(m.style.left)-x,parseFloat(m.style.top)-y)<2*radius+1 && i!==activePhase);
  }
  function frontView(width,height) {
    const p=state.params;
    const W=p.W || p.D_out, H=p.H || p.D_out;
    const centerZ=round ? anchors[0].z : H/2;
    const scale=Math.min(width*.84/W,height*.82/H);
    const svgShape=(x,y,w,h,isRect)=>isRect
      ? '<rect x="'+(x-w/2)+'" y="'+(y-h/2)+'" width="'+w+'" height="'+h+'" rx="3"/>'
      : '<ellipse cx="'+x+'" cy="'+y+'" rx="'+w/2+'" ry="'+h/2+'"/>';
    const holes=anchors.map((a,i)=>{
      const x=width/2+a.x*scale, y=height/2+(centerZ-a.z)*scale;
      placeMarker(i,x,y,scale);
      return svgShape(x,y,a.width*scale,a.height*scale,a.rectangular);
    });
    stage.innerHTML='<svg width="100%" height="100%" aria-hidden="true"><g fill="#5d7797" stroke="#8eaacd">'+
      svgShape(width/2,height/2,W*scale,H*scale,!round)+'</g><g fill="#101c2c">'+holes.join('')+'</g></svg>';
  }
  function load(next) {
    release(model);
    state=next;
    anchors=phaseAnchors(next);
    round=Boolean(next.params.W_ax);
    depth=next.params.W_ax || next.params.THK;
    activePhase=-1;
    markers=anchors.map((_,i)=>{
      const item=document.createElement('b');
      item.style.setProperty('--phase',COLORS[i]);
      item.textContent='ABC'[i];
      return item;
    });
    overlay.replaceChildren(...markers);
    if (renderer===undefined) setup();
    if (renderer) {
      model=buildModel(next.id,next.params,next.scheme,next.parts);
      scene.add(model);
      const box=new THREE.Box3().setFromObject(model,true);
      size=box.getSize(new THREE.Vector3());
      box.getCenter(center);
      reset();
    }
    schedule();
  }
  return {
    load, reset,
    highlight(phase) {
      if (phase === activePhase) return;
      activePhase=phase;
      markers.forEach((marker,i)=>marker.classList.toggle('is-hot',i===phase));
      schedule();
    },
  };
}
const glyphs = {
  wave:'M2 12h5l3-8 4 16 3-8h5',
  pause:'M8 5v14m8-14v14', play:'M6 4v16l13-8Z',
  temp:'M9 13V5a3 3 0 0 1 6 0v8a5 5 0 1 1-6 0M12 9v8',
  offline:'m3 3 18 18M3 9a15 15 0 0 1 3-2m4-2c4-.5 8 .9 11 4m-15 4a9 9 0 0 1 4-2m5 0 3 2m-9 4a5 5 0 0 1 6 0m-3 3h.01',
  events:'M4 5h16v14H4ZM7 10h10M7 14h7',
  code:'m7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16',
};
const glyph = key => glyphs[key] ? '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="'+glyphs[key]+'"/></svg>' : icon(key);

function chart(svg,sim) {
  const width=svg.clientWidth, height=svg.clientHeight;
  if (!width || !height) return;
  const peak=sim.ratio.primary*1.3;
  const left=width < 380 ? 34 : 44, right=width-13, top=12, bottom=height-24;
  const x=t=>right-(sim.last.time-t)/(PERIOD*1000)*(right-left);
  const y=v=>bottom-(bottom-top)*v/peak;
  const commands=[];
  const label=(tx,ty,anchor,word,color='#93a8be')=>commands.push(
    '<text x="'+tx+'" y="'+ty+'" text-anchor="'+anchor+'" fill="'+color+'">'+word+'</text>');
  const rule=(level,color,dashed=false)=>commands.push(
    '<path d="M'+left+','+level+'H'+right+'" stroke="'+color+'" '+(dashed?'stroke-dasharray="5 5"':'')+'/>');
  [0,0.25,0.5,0.75,1].forEach(fraction=>{
    const v=sim.ratio.primary*fraction, threshold=fraction===1;
    rule(y(v),threshold?'#bd746d':'#2b3a4e',threshold);
    label(left-8,y(v)+4,'end',Number(v.toFixed(1)),threshold?'#ff9c8f':undefined);
  });
  label(left+4,y(sim.ratio.primary)-6,'start','演示阈值','#ff9c8f');
  for (let i=0;i<=4;i++) {
    label(left+(right-left)*i/4,height-5,i===0?'start':i===4?'end':'middle',i===4?'最新':'−'+(60-15*i)+'s');
  }
  for (let i=0;i<sim.count;i++) {
    const points=sim.history.map((sample,j)=>{
      const move = !j || sample.gap || sample.time-sim.history[j-1].time>2500;
      return (move?'M':'L')+x(sample.time).toFixed(1)+','+y(sample.primary[i]).toFixed(1);
    });
    const color=sim.alarm?.phase===i?ALARM:COLORS[i];
    commands.push('<path d="'+points.join('')+'" fill="none" stroke="'+color+'" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>',
      '<circle cx="'+right+'" cy="'+y(sim.last.primary[i])+'" r="4.2" stroke="#111d29" stroke-width="1.5" fill="'+color+'"/>');
  }
  svg.innerHTML=commands.join('');
}

function template() {
  return `<div class="sim-shell">
    <div class="sim-title">
      <div><h2>运行模拟</h2><span>本地生成数据 · 未接入真实设备</span></div>
      <div class="sim-actions">
        <button data-ref="pause">${glyph('pause')}暂停</button>
        <button data-ref="reset">${glyph('reset')}复位</button>
      </div>
    </div>
    <div class="sim-config">
      <div class="sim-inputs">
        <label>模拟对象<select data-ref="source" aria-label="模拟对象"></select></label>
        <label>模拟变比<select data-ref="ratio" aria-label="模拟变比"></select></label>
      </div>
      <div role="group" aria-label="模拟场景" class="sim-modes">
        <button data-mode="normal">${glyph('check')}正常运行</button>
        <button data-mode="current">${glyph('wave')}<span data-ref="fault">B 相异常</span></button>
        <button data-mode="temperature">${glyph('temp')}温度异常</button>
        <button data-mode="offline">${glyph('offline')}设备离线</button>
      </div>
    </div>
    <div class="sim-panels">
      <section class="sim-box sim-device">
        <div class="sim-heading">
          <h3 data-ref="id"></h3><span data-ref="status" role="status" class="sim-status"></span>
          <button class="sim-view-reset" data-ref="fit" aria-label="复位模拟视角" title="复位视角">${icon('fit')}</button>
        </div>
        <div class="sim-stage" data-ref="viewport" role="img" aria-label="模拟互感器与对应相位，可拖动旋转"></div>
        <div class="sim-view-meta"><span data-ref="channels"></span><span data-ref="hint">拖动旋转</span></div>
        <div class="sim-summary" data-ref="summary"></div>
      </section>
      <section class="sim-box sim-data">
        <div class="sim-heading">
          <h3>${glyph('wave')}一次电流趋势</h3>
          <span>最近 60 秒 · A</span>
        </div>
        <div class="sim-values" data-ref="values"></div>
        <svg data-ref="chart" class="sim-trend" role="img" aria-label="近一分钟的一次电流有效值变化，虚线表示演示阈值"></svg>
        <div class="sim-trend-meta"><span data-ref="sampling"></span><span data-ref="stamp"></span></div>
      </section>
      <section class="sim-box sim-events">
        <div class="sim-heading"><h3>${glyph('events')}告警与事件</h3><span data-ref="total"></span></div>
        <ol data-ref="events" aria-label="最近的告警和事件"></ol>
      </section>
      <section class="sim-box sim-lesson">
        <div class="sim-heading"><h3>${glyph('code')}告警如何触发</h3><span>教学规则</span></div>
        <div class="sim-rules">
          <p data-ref="reading"></p>
          <p data-ref="rule"></p>
          <p data-ref="assumption"></p>
        </div>
      </section>
    </div>
  </div>`;
}

function validRating(rating) {
  return rating && Number.isFinite(rating.primary) && rating.primary>0 &&
    Number.isFinite(rating.secondary) && rating.secondary>0;
}

export function initSimulation(host) {
  host.innerHTML=template();
  const ui=Object.fromEntries([...host.querySelectorAll('[data-ref]')].map(el=>[el.dataset.ref,el]));
  const buttons=[...host.querySelectorAll('[data-mode]')];
  const view=modelView(ui.viewport,ui.fit,ui.hint);
  const demo={ id:DEMO_ID, params:defaults(DEMO_ID), scheme:'product' };
  let current, rating, sim, running=false, timer, signature, eventHead;
  const renderTrend=()=>{if (running && sim) chart(ui.chart,sim);};
  new ResizeObserver(renderTrend).observe(ui.chart);
  const getDevice=()=>ui.source.value==='current' ? current : demo;

  function renderEvents() {
    if (sim.events[0]===eventHead) return;
    eventHead=sim.events[0];
    ui.total.textContent='最近 '+sim.events.length+' 条';
    ui.events.replaceChildren(...sim.events.map(({time,text,severity})=>{
      const row=document.createElement('li');
      row.dataset.severity=severity;
      const stamp=document.createElement('time');
      stamp.textContent=clock(time);
      row.append(stamp,document.createTextNode(text));
      return row;
    }));
    ui.events.scrollTop=0;
  }

  function display() {
    const {mode,paused,ratio,alarm,last,count}=sim;
    const offline=mode==='offline';
    const status=offline?'离线':paused?'已暂停':alarm?'在线 · 告警':'在线';
    ui.status.textContent=status;
    host.dataset.sim=offline?'offline':paused?'paused':alarm?'alarm':'online';
    for (const button of buttons) {
      button.setAttribute('aria-pressed',String(button.dataset.mode===mode));
      button.disabled=paused;
    }
    ui.pause.disabled=offline;
    ui.pause.innerHTML=paused?glyph('play')+'继续':glyph('pause')+'暂停';
    ui.values.innerHTML=last.primary.map((v,i)=>{
      const color=alarm?.phase===i?ALARM:COLORS[i];
      return '<div style="--phase:'+color+'"><span>'+phaseName(count,i)+'</span>'+
        '<strong>'+v.toFixed(1)+'</strong> A<small>二次 '+last.secondary[i].toFixed(2)+' A</small></div>';
    }).join('')+'<div class="sim-temperature" style="--phase:'+(alarm?.type==='temperature'?ALARM:'#b6c9dc')+'">'+
      '<span>模拟温度</span><strong>'+last.temperature.toFixed(1)+'</strong> °C<small>阈值 '+TEMP_LIMIT+' °C</small></div>';
    const result=offline?'数据中断 · 保留最后一次读数':alarm?alarm.text+' · '+
      (alarm.type==='temperature'?last.temperature+' °C > '+TEMP_LIMIT+' °C'
        :last.primary[alarm.phase].toFixed(1)+' A > '+ratio.primary+' A'):'电流与温度正常';
    ui.summary.innerHTML=glyph(offline?'offline':alarm?'info':'check');
    ui.summary.append(document.createTextNode((paused?'已暂停 · ':'')+result));
    ui.summary.dataset.alert=String(Boolean(alarm));
    ui.sampling.textContent=offline?'离线 · 停止采样':paused?'已暂停采样':'每秒 1 次 · 模拟有效值';
    ui.stamp.textContent='最后采样 '+clock(last.time);
    const i=count===3?1:0;
    ui.reading.textContent=phaseName(count,i)+'二次电流 ≈ '+last.primary[i].toFixed(1)+' × '+ratio.secondary+' ÷ '+ratio.primary+' = '+last.secondary[i].toFixed(2)+' A';
    ui.rule.textContent='每次采样，若任一相一次电流 > '+ratio.primary+' A 或温度 > '+TEMP_LIMIT+
      ' °C，就触发告警。仅在状态变化时记录事件，离线时停止判断。';
    renderEvents();
    view.highlight(alarm?.phase??-1);
    renderTrend();
  }
  function restart() {
    clearInterval(timer);
    if (running) timer=setInterval(()=>{
      if (!sim || sim.paused || sim.mode==='offline') return;
      sim.tick();
      display();
    },1000);
  }
  function reset() {
    const [primary,secondary]=ui.ratio.value.split('/').map(Number);
    const count=getDevice().id.startsWith('LSY') ? 3 : 1;
    const linked=ui.source.value==='current' && rating && rating.primary===primary && rating.secondary===secondary;
    ui.assumption.textContent=(linked?'变比沿用当前选型。':'变比为教学假设。')+'阈值仅用于演示，不作为保护定值。';
    ui.id.textContent=getDevice().id;
    ui.channels.textContent=(count===3?'三相 · A / B / C':'单相 · A')+'　'+primary+'/'+secondary+' A';
    ui.fault.textContent=count===3?'B 相异常':'电流异常';
    sim=createSimulation(count,{primary,secondary});
    display();
    restart();
  }
  function selectDevice() {
    const initial=ui.source.value==='current' && rating ? rating.primary+'/'+rating.secondary : '200/5';
    const options=new Set([initial,'100/5','200/5','400/5','600/5','200/1']);
    ui.ratio.replaceChildren(...[...options].map(key=>new Option(key+' A',key)));
    ui.ratio.value=initial;
    view.load(getDevice());
    reset();
  }
  ui.source.onchange=selectDevice;
  ui.ratio.onchange=reset;
  ui.reset.onclick=()=>{reset();view.reset();};
  ui.pause.onclick=()=>{sim.setPaused(!sim.paused);display();restart();};
  for (const button of buttons) button.onclick=()=>{
    sim.setMode(button.dataset.mode);
    display();
    restart();
  };
  return {
    enter(state,selectedRating) {
      running=true;
      current=state && getFamily(state.id) && !validate(state.id,state.params).errors.length ? state : null;
      rating=validRating(selectedRating)?selectedRating:null;
      const next=JSON.stringify([current,rating]);
      if (!sim || next!==signature) {
        signature=next;
        const source=ui.source.value;
        ui.source.replaceChildren(new Option('三相示例 · '+DEMO_ID,'demo'));
        if (current) ui.source.add(new Option('当前产品 · '+current.id,'current'));
        if (current && (source==='current' || rating || current.parts?.length)) ui.source.value='current';
        selectDevice();
      } else {
        sim.tick();
        display();
        restart();
      }
    },
    leave() {
      running=false;
      clearInterval(timer);
    },
  };
}
