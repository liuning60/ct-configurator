import { initStage } from './anatomy-model.js';
import { fallbackDiagram } from './anatomy-fallback.js';
import { principleSample, waveMarkup, waveNote } from './principle.js';
import { defaultRating, ratioName, altered } from './engineering.js';
import { getFamily } from './families.js';
import { icon } from './icons.js';

const parts=[
  ['primary','一次导体','#57b6ff','电流从哪里来？','蓝色导体属于被测线路，穿过铁芯窗口一次，相当于一次绕组的一匝。导体中的交流电流随时间改变方向。','相位从 90° 换到 270°，看看蓝色导体上的箭头如何反向。'],
  ['core','环形铁芯','#45dcc7','铁芯为什么做成环形？','闭合的铁芯为磁通提供路径。磁通可以理解为穿过铁芯截面的磁场总量。绿色箭头表示磁通的参考方向。','把相位调到 90°。此时磁通为零，变化却最快。'],
  ['winding','二次绕组','#ffb565','两侧没有电线相连，怎么传递信号？','穿过铜线圈的磁通发生变化，绕组就会产生感应电动势。测量回路闭合时，仪表中就有电流。','切到组合视图，旋转模型，看看每一圈铜线如何绕过铁芯截面。'],
  ['insulation','绝缘外壳','#b39df6','为什么要有绝缘层？','绝缘材料用于电气隔离和保护内部结构。这里切去部分外壳以便观察内部，各个部件之间的展示间隙没有尺寸含义。','拖动拆解滑块，分清外壳、铁芯和线圈的位置。'],
  ['meter','测量仪表','#e8d18d','电流在变化，仪表为何不变？','仪表显示一个完整周期的有效值，波形光标显示某一时刻的瞬时值。变比可以把二次有效值换算回一次有效值。','保持一次电流不变，拖动相位。留意仪表数字和波形光标的区别。'],
];
const fmt=v=>String(Number(v.toFixed(3)));
const entry='LSY18-10/150';
export function anatomyReference(plan){
  const id=defaultRating(plan.id)?plan.id:entry;
  const rating=plan.rating||defaultRating(id);
  return {id,rating,reference:!plan.rating,custom:altered(plan),page:getFamily(id).page};
}
const layout=()=>`<div class="an-wrap">
  <div class="an-title"><div><h2>电流互感器的内部结构</h2><p data-a="source"></p></div>
    <div class="an-actions"><button data-a="rating" title="从手册选择电流比和准确级"></button><button data-a="lab">变比实验 ${icon('right')}</button></div>
  </div>
  <div class="an-grid">
    <section class="an-figure">
      <div class="an-tools">
        <div class="an-toggle" role="group" aria-label="结构视图"><button data-a="together">组合</button><button data-a="apart">拆解</button></div>
        <button data-a="arrows" aria-pressed="true">方向箭头</button>
        <button data-a="fit" title="复位视角" aria-label="复位视角">${icon('fit')}</button>
      </div>
      <div class="an-stage" data-a="stage" role="group" aria-label="可交互的单相结构示意"></div>
      <div class="an-hint" data-a="hint">拖动旋转 · 滚轮缩放 · 点选部件</div>
      <label class="an-slider an-spread">拆解程度<input aria-label="拆解程度" data-a="spread" type="range" min="0" max="100" value="100"><output></output></label>
      <div class="an-parts" role="group" aria-label="选中一个部件">${parts.map(([id,name,color],i)=>`<button data-piece="${id}" style="--tone:${color}"><span>0${i+1}</span>${name}</button>`).join('')}</div>
      <div class="an-guide">
        <div class="an-line"><small data-a="number"></small><button data-a="next"></button></div>
        <h3 data-a="title"></h3><p data-a="description"></p><p data-a="try"></p>
      </div>
    </section>
    <section class="an-lab"><div class="an-line"><h3>电磁感应</h3><span class="an-tag">50 Hz · 理想单相</span></div>
      <div class="an-values"><div>一次有效值<strong data-a="i1"></strong></div><div>二次有效值<strong data-a="i2"></strong></div></div>
      <label class="an-slider">一次电流占比<input type="range" min="0" max="100" data-a="load" value="50" aria-label="一次电流占额定值百分比"><output></output></label>
      <div class="an-equation" data-a="formula"></div>
      <div class="an-line"><h3>一个交流周期</h3><button data-a="play" aria-pressed="false">▷　慢放</button></div>
      <div class="an-plot" data-a="wave"></div>
      <label class="an-slider">相位<input type="range" aria-label="相位" min="0" max="360" data-a="angle" value="45"><output></output></label>
      <div class="an-tick" role="group" aria-label="定位波形相位">${[0,90,180,270].map(d=>`<button data-deg="${d}">${d}°</button>`).join('')}</div>
      <div class="an-inst"><span>二次瞬时值 <b data-a="instant"></b></span><span>相对磁通 <b data-a="flux"></b></span></div>
      <p class="an-explain">${waveNote} 慢放时一个周期用 8 秒展示。</p>
      <details class="an-details"><summary>用 JavaScript 看换算</summary><pre data-a="code"></pre></details>
    </section>
  </div>
  <div class="an-notes"><div>单相穿芯原理示意，仅引用所选型号的变比。拆解只改变画面布局，所有计算均假设铁芯和二次回路闭合。内部构造、比例和匝数仅作教学展示，不用于制造。</div>
    <div>传统电流互感器一次有电流时，二次回路严禁开路。请勿照图拆装实物。
      <a target="_blank" rel="noopener noreferrer" href="https://talema.com/introduction-current-transformers/">原理资料 ↗</a>
      <a target="_blank" rel="noopener noreferrer" href="https://www.se.com/us/en/faqs/FA125574/">安全说明 ↗</a>
    </div>
  </div>
</div>`;

export function initAnatomy(host,{configureRating,change}){
  host.innerHTML=layout();
  const ui=Object.fromEntries([...host.querySelectorAll('[data-a]')].map(el=>[el.dataset.a,el]));
  const buttons=[...host.querySelectorAll('[data-piece]')],stops=[...host.querySelectorAll('[data-deg]')];
  let current=0,showField=true,ratio,playing=false,timer=0,move=0,active=false,stage;
  const set=(button,v)=>button.setAttribute('aria-pressed',String(v));
  const position=(el,v,unit='%')=>{
    el.value=v;
    el.style.setProperty('--percent',100*v/Number(el.max)+'%');
    el.nextElementSibling.textContent=v+unit;
  };
  function choose(id){
    const index=parts.findIndex(row=>row[0]===id);
    if(index<0)return;
    current=index;
    const [,name,c,title,description,tip]=parts[current];
    buttons.forEach((b,i)=>set(b,i===current));
    host.style.setProperty('--selected',c);
    ui.number.textContent=`0${current+1} / 05　${name}`;
    ui.title.textContent=title;
    ui.description.textContent=description;
    ui.try.textContent=tip;
    ui.next.textContent=parts[(current+1)%5][1]+' →';
    redraw();
  }
  buttons.forEach(b=>b.onclick=()=>choose(b.dataset.piece));
  ui.next.onclick=()=>choose(parts[(current+1)%parts.length][0]);
  try{stage=initStage(ui.stage,choose);}
  catch{
    ui.stage.replaceChildren();
    ui.fit.hidden=true;
    ui.hint.textContent='二维示意 · 点选部件查看原理';
    ui.stage.onclick=e=>choose(e.target.closest('[data-part]')?.dataset.part);
    stage={enter(){},leave(){},draw(frame){ui.stage.innerHTML=fallbackDiagram(frame);}};
  }
  function redraw(){
    if(!active)return;
    const spread=ui.spread.valueAsNumber/100,pct=ui.load.valueAsNumber,deg=ui.angle.valueAsNumber;
    const {rms1,rms2,i2,flux,emf}=principleSample(ratio,pct,deg);
    stage.draw({part:parts[current][0],spread,flow:emf,flux,showField,rms2});
    ui.wave.innerHTML=waveMarkup(ratio,pct,deg);
    set(ui.together,spread===0);set(ui.apart,spread===1);
    for(const b of stops)set(b,deg===+b.dataset.deg);
    ui.instant.textContent=fmt(i2)+' A';
    ui.flux.textContent=fmt(flux);
    ui.i1.textContent=fmt(rms1)+' A';
    ui.i2.textContent=fmt(rms2)+' A';
    ui.formula.textContent=`${fmt(rms1)} × ${ratio.secondary} ÷ ${ratio.primary} = ${fmt(rms2)} A`;
    ui.code.textContent=`const k = ${ratio.primary} / ${ratio.secondary}\nconst rms = ${fmt(rms1)} / k\nconst rad = ${deg} * Math.PI / 180\nconst i = Math.SQRT2 * rms * Math.sin(rad)`;
  }
  const updateSpread=v=>{position(ui.spread,v);redraw();};
  function slide(to){
    cancelAnimationFrame(move);
    const from=ui.spread.valueAsNumber,start=performance.now();
    if(matchMedia('(prefers-reduced-motion: reduce)').matches||from===to)return updateSpread(to);
    function tick(now){
      const f=Math.min(1,(now-start)/650);
      updateSpread(Math.round(from+(to-from)*f*f*(3-2*f)));
      if(f<1&&active)move=requestAnimationFrame(tick);
    }
    move=requestAnimationFrame(tick);
  }
  ui.together.onclick=()=>slide(0);ui.apart.onclick=()=>slide(100);
  ui.spread.oninput=()=>{cancelAnimationFrame(move);updateSpread(ui.spread.valueAsNumber);};
  ui.load.oninput=()=>{position(ui.load,ui.load.valueAsNumber);redraw();};
  ui.arrows.onclick=()=>{showField=!showField;set(ui.arrows,showField);redraw();};
  ui.fit.onclick=()=>stage.fit();
  function play(on){
    cancelAnimationFrame(timer);
    playing=on;set(ui.play,on);
    ui.play.textContent=on?'Ⅱ　暂停':'▷　慢放';
    if(!on)return;
    const start=performance.now(),initial=ui.angle.valueAsNumber;
    function tick(now){
      if(!playing||!active)return;
      const deg=(initial+Math.floor((now-start)*.045))%360;
      if(deg!==ui.angle.valueAsNumber){position(ui.angle,deg,'°');redraw();}
      timer=requestAnimationFrame(tick);
    }
    timer=requestAnimationFrame(tick);
  }
  ui.play.onclick=()=>play(!playing);
  const angle=v=>{play(false);position(ui.angle,v,'°');redraw();};
  ui.angle.oninput=()=>angle(ui.angle.valueAsNumber);
  stops.forEach(b=>b.onclick=()=>angle(Number(b.dataset.deg)));
  ui.rating.onclick=()=>{play(false);configureRating();};
  ui.lab.onclick=()=>change('lab',2,ui.load.valueAsNumber);
  return {
    enter(plan,value){
      const ref=anatomyReference(plan);
      ratio=ref.rating;active=true;
      ui.source.textContent=`${ref.id} · 手册 P${ref.page}　${ref.reference?'参考变比':'方案变比'}${ref.custom?' · 改型需复核':''}`;
      ui.rating.textContent=ratioName(ratio)+' A　⌄';
      ui.rating.disabled=ref.id!==plan.id;
      position(ui.load,value??ui.load.valueAsNumber);
      position(ui.spread,ui.spread.valueAsNumber);
      position(ui.angle,ui.angle.valueAsNumber,'°');
      stage.enter();
      choose(parts[current][0]);
    },
    leave(){active=false;play(false);cancelAnimationFrame(move);stage.leave();}
  };
}
