import { createGateway, rating, ctModel, hex, query, topic, limits } from './gateway-engine.js';
import { hardwareArt } from './gateway-art.js';
import { icon } from './icons.js';
import { showDialog } from './library.js';

const docs={
  meter:'https://www.eastrongroup.com/eastrongroup/2026/04/09/EastronSDM630MCT-2TUsermanualV12.pdf#page=22',
  esp:'https://docs.espressif.com/projects/esp-dev-kits/zh_CN/latest/esp32s3/esp-dev-kits-zh_CN-master-esp32s3.pdf#page=15',
  rs485:'https://www.waveshare.com/ttl-to-rs485-b.htm',
  ct:'https://www.se.com/us/en/faqs/FA125574/',
  screen:'https://docs.espressif.com/projects/esp-idf/en/stable/esp32s3/api-reference/protocols/mqtt.html'
};
const devices=[
  ['ct','三只互感器','LC6-10 × 3','三个相同的单相互感器分别测 A、B、C 相。手册 P18 的示例为 200/5 A，测量 0.5 级，额定负荷 10 VA。每只都有独立测量通道。','互感器安全说明'],
  ['meter','三相仪表','Eastron SDM630MCT × 1','选用电流输入 1/5 A、RS485 Modbus RTU 的互感器接入版。它负责采样并计算三相有效值。本实验设定仪表已经按 40 倍还原一次电流。实物要核对具体版本、倍率、寄存器字序、负荷与供电。','电流寄存器表'],
  ['rs485','隔离转换器','Waveshare TTL TO RS485 (B) × 1','用于仪表 RS485 总线和开发板 3.3 V 串口之间的信号转换，带电源和信号隔离。它仅转换数字通信信号，不接收互感器的电流输出。','转换器规格'],
  ['esp32','ESP32-S3','ESP32-S3-DevKitC-1-N8R8 × 1','建议用乐鑫官方开发板，板载天线，8 MB Flash 和 8 MB PSRAM。它每秒主动读取一次仪表，把三路数据打成一个 JSON 消息，用 2.4 GHz Wi-Fi 发给 MQTT 消息服务。','乐鑫开发板选型'],
  ['screen','监控网页','电脑与 MQTT 消息服务','网关按主题发布，服务端订阅并交给网页。网页检查数据质量和最后到达时间。三只互感器共用一个网关，只有网关需要联网。这里用浏览器内存模拟全流程。','ESP-MQTT 文档'],
];
const tour=[
  ['认识三只互感器','三只互感器各看一相','先看 B 相。一次电流 100 A，变比 200/5 A，相当于除以 40，二次电流就是 2.5 A。三路各自进入仪表。','查看三相仪表'],
  ['仪表换算','仪表算出三路有效值','仪表看到 2、2.5、1.5 A。按本实验设定，读数已经乘过 40，得到 80、100、60 A。后面的程序不用再乘一次。','让 ESP32 读取'],
  ['读取仪表','一条请求读取三个数','ESP32 通过隔离转换器询问 1 号仪表。功能码 04 从偏移 6 开始读 6 个寄存器。每两个寄存器拼成一个浮点数，正好是三相。','发布到网页'],
  ['上线监控','一块板上报三路电流','ESP32 每秒发布一条 JSON。网页按 CT-01、CT-02、CT-03 区分三路。下方“数据报文”能看到每个字段。','让 B 相升高'],
  ['模拟超限','只有 CT-02 触发告警','B 相现在是 180 A，高于演示阈值 160 A。A、C 两相继续正常。电流偏高说明这一路负载发生变化，单凭这一点无法判断互感器损坏。','模拟 Wi-Fi 中断'],
  ['断网判断','网关仍在读，网页收不到','这里快进了 6 秒。仪表的 B 相已回落到 100 A，网页最后收到的仍是 180 A。超过 5 秒没有新包，三路实时值均标为未知。','恢复数据上报'],
  ['恢复验证','收到新包，三路恢复','三路回到 80、100、60 A。趋势图保留断网缺口。接着试试“B 相归零”和“仪表超时”，比较有数值的 0 和没有读数的 null。','进入自由实验'],
];
const levels={waiting:'待上报',pending:'等待新包',offline:'离线',timeout:'仪表超时',invalid:'无效',zero:'零电流',high:'超限',ok:'正常',online:'在线'};
const scenarios=[['high','B 相超限'],['zero','B 相归零'],['invalid','B 相数据无效'],['bus','仪表超时'],['wifi','断开 Wi-Fi'],['recover','恢复通信'],['normal','恢复初始值']];
const colors=['#60bfff','#ffbd64','#5edbb4'];
const fmt=n=>n==null?'—':String(n);
const time=t=>Math.floor(t/60).toString().padStart(2,'0')+':'+(t%60).toString().padStart(2,'0');
const refLink=(id,label)=>`<a href="${docs[id]}" target="_blank" rel="noopener noreferrer">${label} ↗</a>`;
const safety=`传统电流互感器一次有电流时，严禁二次开路。1 A / 5 A 输出严禁直连 ESP32、转换器或面包板。仪表供电、电压回路、绝缘和负荷由厂方电气工程师核定。`;
function hardwareList(focus){
  const body=showDialog('硬件清单与分工',`<div class="gw-kit">
    <p>先用浏览器跑通流程。动手学习时，先准备开发板、匹配的 USB 数据线和电脑，使用模拟值练习发消息。仪表与互感器留给工厂验证。</p>
    ${devices.map(([id,name,model,desc,label])=>`<section class="${id===focus?'gw-focus':''}">
      <div class="gw-art">${hardwareArt(id)}</div><div><small>${name}</small><h3>${model}</h3><p>${desc}</p>${refLink(id,label)}</div></section>`).join('')}
    <p class="gw-care">${safety} 这里只展示信号关系，不提供现场接线图。</p>
  </div>`);
  if(focus)body.querySelector('.gw-focus')?.scrollIntoView({block:'nearest'});
}

function topology(){
  const via=['独立三路','RS485','UART','Wi-Fi'];
  return devices.map(([id,name],i)=>`${i?`<div class="gw-path" data-path="${i}"><span>${via[i-1]}</span><i></i><small>${['','5 A 额定','Modbus','3.3 V','MQTT'][i]}</small></div>`:''}
    <button type="button" class="gw-device" data-unit="${id}" aria-label="查看${name}说明">
      <div class="gw-art">${id==='ct'?[0,1,2].map(()=>hardwareArt('ct')).join(''):hardwareArt(id)}</div>
      <strong>${name}</strong><span></span>
    </button>`).join('');
}
function channel(i){
  return `<div class="gw-chan" style="--tone:${colors[i]}">
    <div class="gw-row"><h3>${'ABC'[i]} 相 <small>CT-0${i+1}</small></h3><span class="gw-badge"></span></div>
    <div class="gw-reading"><strong></strong><span></span></div>
    <p class="gw-last"></p>
    <label class="gw-source"><span>模拟一次 <b></b></span><span>二次 <b></b></span>
      <input type="range" aria-label="${'ABC'[i]} 相一次电流" min="0" max="${limits.maximum}" step="1"></label>
  </div>`;
}
function chart(history){
  const y=v=>102-v*.46;
  const end=history.at(-1)?.t??0,first=end-59;
  const x=t=>40+(t-first)*554/59;
  const lines=colors.map((c,i)=>{
    let d='',on=false;
    for(const {t,values} of history){
      const v=values[i];
      if(v===null){on=false;continue;}
      d+=(on?'L':'M')+x(t).toFixed(2)+' '+y(v).toFixed(2)+'h0.01';
      on=true;
    }
    return `<path d="${d}" fill="none" stroke="${c}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`;
  });
  return `<svg viewBox="0 0 614 130" role="img" aria-label="网页收到的三路一次电流趋势，虚线为演示阈值，空白表示无有效数据">
    <g font-size="12" fill="#9fb1c5">${[0,80,160,200].map(v=>`<text x="30" y="${y(v)+4}" text-anchor="end">${v}</text>
      <path d="M40 ${y(v)}H594" stroke="${v===160?'#d98965':'#2e4053'}" ${v===160?'stroke-dasharray="5 4"':''}/>`).join('')}
    <text x="40" y="124">−59 s</text><text x="315" y="124" text-anchor="middle">−30 s</text><text x="594" y="124" text-anchor="end">现在</text></g>
    ${lines.join('')}</svg>`;
}
const markup=()=>`<div class="gw-wrap">
  <div class="gw-heading gw-row">
    <div><h2>三路电流监控 <small>虚拟实验</small></h2><p>${ctModel} × 3　·　${rating.primary}/${rating.secondary} A　·　一台仪表，一块 ESP32</p></div>
    <div class="gw-row gw-buttons"><button data-g="kit">${icon('parts')} 硬件清单</button><button data-g="start" class="primary">▷　带我走一遍</button></div>
  </div>
  <section class="gw-panel gw-course">
    <div class="gw-row"><span data-g="step"></span><div class="gw-row gw-buttons"><button data-g="previous">上一步</button><button data-g="play"></button><button data-g="next" class="primary"></button></div></div>
    <div class="gw-track" role="group" aria-label="实验步骤">${tour.map(([label],i)=>`<button data-lesson="${i+1}" aria-label="第 ${i+1} 步 ${label}">${i+1}<span>${label}</span></button>`).join('')}</div>
    <div class="gw-story" role="status"><b data-g="title"></b><span data-g="note"></span></div>
  </section>
  <section class="gw-panel gw-flow">
    <div class="gw-row"><h3>信号路径</h3><span class="gw-caption">点击设备查看用途 · 仅模拟，未连接实物</span></div>
    <div class="gw-topology">${topology()}</div>
    <div data-g="detail"></div>
  </section>
  <div class="gw-row gw-heading2"><h3>网页监控</h3><div class="gw-row"><span class="gw-caption" data-g="clock"></span><span class="gw-badge" data-g="connection"></span></div></div>
  <div class="gw-channels">${colors.map((_,i)=>channel(i)).join('')}</div>
  <div class="gw-scenarios" role="group" aria-label="切换模拟场景">${scenarios.map(([id,name])=>`<button data-case="${id}">${name}</button>`).join('')}</div>
  <div class="gw-bottom">
    <section class="gw-panel"><div class="gw-row"><h3>最近 60 个采样点</h3><span class="gw-caption">电流 A · 虚线为 160 A 演示阈值</span></div>
      <div data-g="trend"></div><div class="gw-key">${colors.map((c,i)=>`<span style="--tone:${c}">${'ABC'[i]} 相</span>`).join('')}<small>缺失值留空</small></div></section>
    <section class="gw-panel gw-log"><div class="gw-row"><h3>事件记录</h3><button data-g="save">导出 JSON ${icon('download')}</button></div><ol data-g="events"></ol></section>
  </div>
  <details class="gw-panel gw-frames"><summary>数据报文 · Modbus RTU 与 MQTT</summary>
    <div class="gw-frame-grid"><div><h3>ESP32 轮询仪表</h3><p>从站 1 · 9600 8N1 · 功能码 04 · 偏移 0x0006 · 数量 6</p><pre data-g="request"></pre>
    <p>按 SDM630MCT 手册 V1.2，电流值始于 30007、30009、30011。这里用高字在前的 Float32，单位 A。模拟无效值用 NaN，具体设备以对应型号的协议为准。${refLink('meter','寄存器表')}</p></div>
    <div><h3>网页最后收到的消息</h3><p>主题　${topic}</p><pre data-g="payload"></pre></div></div>
    <p>模拟时间每秒推进一步，手动改变场景也会触发一次采样。网关按一次电流有效值上报，现场需核对仪表倍率，避免重复乘 40。离线时保留最后一包，实时值记为 null。</p>
  </details>
  <div class="gw-foot"><p>网页显示各路电流与数据质量，不能单独判断互感器是否损坏、发热或绝缘异常。160 A 仅为教学告警阈值。</p><p>${safety} ${refLink('ct','安全说明')}</p></div>
</div>`;
const linkText={
  waiting:'等待上报',pending:'消息延迟',timeout:'网关在线 · 仪表超时',offline:'网关离线',online:'网关在线'
};
export function initGateway(host){
  host.innerHTML=markup();
  const model=createGateway();
  const all=s=>Array.from(host.querySelectorAll(s));
  const ui=Object.fromEntries(all('[data-g]').map(el=>[el.dataset.g,el]));
  const units=all('[data-unit]'),path=all('[data-path]'),steps=all('[data-lesson]'),modes=all('[data-case]');
  const cards=all('.gw-chan').map(el=>({
    el,status:el.querySelector('.gw-badge'),value:el.querySelector('strong'),unit:el.querySelector('.gw-reading span'),
    last:el.querySelector('.gw-last'),slider:el.querySelector('input'),labels:el.querySelectorAll('.gw-source b')
  }));
  let interval,dragging=false,guide=false,auto=false,countdown=0,active=false,opened=false,previousLog='';
  const press=(btn,on)=>btn.setAttribute('aria-pressed',String(on));
  function explain(v){
    if(!v.meter)return '一次 80 / 100 / 60 A　÷ 40　→　二次 2 / 2.5 / 1.5 A';
    if(!v.reader)return '仪表显示　'+v.measured.join(' / ')+' A　·　已换算为一次电流';
    if(!v.bus)return v.wifi?'网关仍在发送心跳，仪表没有应答。实时电流均为 null。':'仪表没有应答。';
    const text='ESP32 读到　'+v.local.map(fmt).join(' / ')+' A';
    if(!v.monitor)return text+'　·　等待读数上报';
    if(!v.wifi)return text+'　·　网页已有 '+v.age+' 秒未收到新包';
    if(v.mode==='invalid')return text+'　·　B 相数值无效，仅该路为 null';
    if(v.channels.some(x=>x.state==='high'))return text+'　·　超限通道 '+v.channels.filter(c=>c.state==='high').map(c=>c.id).join('、');
    if(v.channels.some(x=>x.state==='zero'))return text+'　·　0 A 是收到的有效读数';
    return text+'　·　每秒上报一次，三路共用一条消息';
  }
  function render(){
    const v=model.view,n=v.stage;
    const [,,note,next]=tour[n-1];
    ui.step.textContent='步骤 '+n+' / 7　'+tour[n-1][0];
    ui.title.textContent=tour[n-1][1];
    ui.note.textContent=note;
    ui.next.textContent=next+' →';
    ui.play.textContent=auto?'暂停讲解':'自动演示';
    ui.play.hidden=n===7;
    ui.previous.disabled=n===1;
    ui.start.textContent=guide?'自由实验':'▷　带我走一遍';
    host.querySelector('.gw-course').hidden=!guide;
    steps.forEach((b,i)=>{press(b,i===n-1);b.classList.toggle('gw-done',i<n-1);});
    const labels=['A / B / C',v.meter?'三路有效值':'待采样',v.reader?(v.bus?'隔离通信':'总线超时'):'待读取',v.reader?(v.monitor&&!v.wifi?'Wi-Fi 中断':'网关运行'):'待启动',linkText[v.link]];
    const states=['ok',v.meter?'ok':'waiting',v.reader?(v.bus?'ok':'timeout'):'waiting',v.reader?(v.monitor&&!v.wifi?'offline':'ok'):'waiting',v.link];
    units.forEach((b,i)=>{
      b.querySelector('span').textContent=labels[i];
      b.dataset.state=states[i];
      b.classList.toggle('gw-focus',guide&&[0,1,3,4,4,3,4][n-1]===i);
    });
    path.forEach((b,i)=>{b.dataset.state=[states[1],states[2],states[2],v.monitor?(v.wifi?'ok':'offline'):'waiting'][i];});
    ui.detail.textContent=explain(v);
    ui.detail.dataset.state=['offline','timeout','pending'].includes(v.link)?v.link:'info';
    ui.connection.dataset.state=v.link;
    ui.connection.textContent=linkText[v.link];
    ui.clock.textContent=`T+${time(v.t)}　·　${v.packet?'第 '+v.packet.seq+' 包':'未收包'}`;
    cards.forEach(({el,status,value,unit,last,slider,labels},i)=>{
      const ch=v.channels[i];
      el.dataset.state=status.dataset.state=ch.state;
      status.textContent=levels[ch.state];
      value.textContent=fmt(ch.value);
      unit.textContent=ch.value===null?'未知':'A';
      last.textContent=ch.value!==null?'一次电流有效值':ch.last?`上次 ${ch.last.value} A · ${v.t-ch.last.t} 秒前`:'等待第一条有效消息';
      labels[0].textContent=v.input[i]+' A';
      labels[1].textContent=v.secondary[i]+' A';
      if(!dragging)slider.value=v.input[i];
      slider.style.setProperty('--percent',100*v.input[i]/limits.maximum+'%');
    });
    modes.forEach(b=>press(b,b.dataset.case===v.mode&&v.mode!=='normal'));
    ui.trend.innerHTML=chart(v.history);
    const signature=v.events.map(e=>e.t+e.text).join('|');
    if(signature!==previousLog){
      previousLog=signature;
      ui.events.innerHTML=v.events.map(e=>`<li data-level="${e.level}"><time>${time(e.t)}</time>${e.text}</li>`).join('');
    }
    ui.request.textContent=v.reader?'请求  '+hex(query)+'\n响应  '+(v.bus?hex(v.reply):'超时'):'尚未启动轮询';
    ui.payload.textContent=v.packet?JSON.stringify(v.packet,null,2):'还没有消息';
  }
  function free(){
    if(model.view.stage<4)model.seek(4);
    guide=auto=false;
  }
  function lesson(n){
    guide=true;auto=false;model.seek(n);render();
  }
  function advance(){
    if(model.view.stage===7)free();
    else{
      model.advance();
      if(model.view.stage===7)auto=false;
      countdown=7;
    }
    render();
  }
  function run(){
    if(!active||dragging||document.hidden||document.getElementById('modal').open)return;
    if(auto&&--countdown<=0)return advance();
    model.tick();render();
  }
  ui.start.onclick=()=>{
    if(guide)free();
    else {guide=auto=true;countdown=7;model.seek(1);}
    render();
  };
  ui.play.onclick=()=>{auto=!auto;countdown=7;render();};
  ui.previous.onclick=()=>lesson(model.view.stage-1);
  ui.next.onclick=()=>{auto=false;advance();};
  steps.forEach((b,i)=>b.onclick=()=>lesson(i+1));
  ui.kit.onclick=()=>hardwareList();
  units.forEach(b=>b.onclick=()=>hardwareList(b.dataset.unit));
  modes.forEach(b=>b.onclick=()=>{free();model.setAction(b.dataset.case);render();});
  cards.forEach(({slider,labels},i)=>{
    slider.onpointerdown=e=>{slider.setPointerCapture(e.pointerId);dragging=true;};
    slider.onlostpointercapture=slider.onblur=slider.onpointercancel=()=>{dragging=false;};
    slider.oninput=()=>{
      slider.style.setProperty('--percent',100*slider.valueAsNumber/limits.maximum+'%');
      labels[0].textContent=slider.value+' A';
      labels[1].textContent=String(slider.valueAsNumber*rating.secondary/rating.primary)+' A';
    };
    slider.onchange=()=>{dragging=false;free();model.setCurrent(i,slider.valueAsNumber);render();};
  });
  ui.save.onclick=()=>{
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([JSON.stringify(model.exportData(),null,2)],{type:'application/json'}));
    a.download='ct-gateway-simulation-'+model.view.t+'.json';a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),2000);
  };
  return {
    enter(step){
      if(step===1)lesson(1);
      if(!opened){
        opened=true;
        if(new URLSearchParams(location.search).get('tour')==='1'||document.body.dataset.start==='tour')lesson(1);
      }
      active=true;clearInterval(interval);interval=setInterval(run,1000);render();
    },
    leave(){dragging=active=auto=false;clearInterval(interval);}
  };
}
