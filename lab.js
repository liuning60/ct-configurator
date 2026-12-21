import { lessons } from './lessons.js';
import { defaultRating, altered, ratioName, uncertain } from './engineering.js';
import { getFamily } from './families.js';

const key='ct-lab:progress:1';
const numeric=value=>typeof value==='number'?String(Number(value.toFixed(4))):String(value);
const pad=n=>String(n).padStart(2,'0');
const sources=[
  ['交流与有效值','https://www.ni.com/docs/en-US/bundle/ni-daqmx/page/measuring-voltage.html'],
  ['互感器工作原理','https://electrical-engineering-portal.com/res2/Instrument-Transformers-Application-Guide.pdf'],
  ['CT 二次侧安全','https://www.se.com/us/en/faqs/FA125574/'],
  ['保护准确级','https://library.e.abb.com/public/6b46fd6f83f21af9c125716b0036fca6/Contactor%20ctrl%20motor_applguide_756085ENa.pdf#page=8'],
  ['采样与混叠','https://www.ni.com/en/shop/data-acquisition/measurement-fundamentals/analog-fundamentals/anti-aliasing-filters-and-their-usage-explained.html'],
  ['ESP32 消息通信','https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/protocols/mqtt.html']
];
export function initLab(host,{change,configureRating,apply}){
  const find=s=>host.querySelector(s);
  const completed=new Set();
  try {for(const i of JSON.parse(localStorage.getItem(key)||'[]'))if(Number.isInteger(i)&&lessons[i])completed.add(i);} catch {}
  let n=0,state;
  const values=new Map();
  host.innerHTML=`<div class="lab-layout">
    <div class="lab-rail">
      <div class="lab-index"><h2>电气实验室</h2><span></span></div>
      <div class="lab-list" role="group" aria-label="实验目录"></div>
      <div class="lab-endnote"><b>安全边界</b>仅用于原理演示。一次侧有电流时，传统电流互感器的二次回路严禁开路。1 A / 5 A 输出不能直接接 ESP32。实物试验请由电气工程师负责。</div>
    </div>
    <div class="lab-content">
      <div class="lab-heading"><div><p class="lab-kicker"></p><h2></h2></div><button class="lab-switch">运行模拟 ↗</button></div>
      <p class="lab-intro"></p>
      <div class="lab-experiment">
        <div class="lab-screen"><div class="lab-legend"></div>
          <svg viewBox="0 0 600 258" role="img" class="lab-drawing"></svg>
          <div class="lab-metrics" aria-live="polite"></div>
        </div>
        <div class="lab-controls">
          <div class="lab-top"><h3>动手试试</h3><button class="lab-reset">复位</button></div>
          <div class="lab-inputs"></div>
          <p class="lab-task"></p>
          <div class="lab-code"><small>JavaScript</small><pre></pre></div>
        </div>
      </div>
      <div class="lab-detail"></div>
      <div class="lab-check"><div><small>随堂练习</small><h3></h3><div class="lab-options"></div><p role="status"></p></div><button class="lab-next primary"></button></div>
      <details class="lab-refs"><summary>原理资料与安全说明</summary><p>计算基于理想模型。型号数据来自厂家手册，模拟结果不能用于定值、计量或设备保护。</p>${sources.map(([t,url])=>`<a href="${url}" target="_blank" rel="noreferrer">${t} ↗</a>`).join('')}</details>
    </div></div>`;
  function mark(){
    find('.lab-index span').textContent=completed.size+' / '+lessons.length+' 已完成';
    [...find('.lab-list').children].forEach((b,i)=>{
      b.setAttribute('aria-pressed',String(i===n));
      b.lastElementChild.textContent=completed.has(i)?'✓':'';
      b.setAttribute('aria-label',lessons[i].name+(completed.has(i)?'，已完成':''));
    });
  }
  lessons.forEach((d,i)=>{
    const btn=document.createElement('button');
    btn.innerHTML=`<span>${pad(i+1)}</span>${d.name}<b></b>`;
    btn.onclick=()=>go(i);
    find('.lab-list').append(btn);
  });
  function go(i){
    n=i;
    draw();
    host.scrollTop=0;
    const list=find('.lab-list'),b=list.children[n];
    if(list.scrollWidth>list.clientWidth)list.scrollLeft+=b.getBoundingClientRect().left-list.getBoundingClientRect().left;
  }
  function draw(){
    const d=lessons[n],isCT=n===2||n===3;
    const f=getFamily(state.id),has=!!defaultRating(state.id);
    const r=state.rating || defaultRating(state.id) || defaultRating('LSY18-10/150');
    mark();
    find('.lab-kicker').textContent='实验 '+pad(n+1)+'   /   '+d.tag;
    find('.lab-heading h2').textContent=n===3?'额定负荷 '+r.va+' VA，到底限制了什么？':d.title;
    find('.lab-intro').textContent=d.intro;
    find('.lab-task').textContent=d.task;
    find('.lab-drawing').setAttribute('aria-label',d.name+'原理示意，数值见图下方');
    find('.lab-legend').innerHTML=(isCT?(has?state.id+' · P'+f.page:'教学示例 · LSY18')+'　'+ratioName(r)+' A':
      ['理想直流回路','50 Hz　/　一个周期','','','50 Hz　/　各相基准 100 A','50 Hz　/　蓝线为信号，橙点为采样','仪表 → 消息 → 显示'][n])+'<span>教学模拟</span>';
    const detail=find('.lab-detail');
    detail.replaceChildren();detail.hidden=!isCT;
    const inputs=find('.lab-inputs');
    inputs.replaceChildren();
    const controls=d.controls(r);
    const id=n===2?'ratio-'+r.primary:isCT?n+'-'+state.id+'-'+ratioName(r)+'-'+r.va:String(n);
    const v=values.get(id)||Object.fromEntries(controls.map(c=>[c.key,c.value]));
    values.set(id,v);
    function compute(){
      const [drawing,metrics,code]=d.run(v,r);
      find('.lab-drawing').innerHTML=drawing;
      find('.lab-metrics').innerHTML=metrics.map(([label,val,unit])=>`<div><span>${label}</span><strong>${numeric(val)}</strong> <small>${unit}</small></div>`).join('');
      find('.lab-code pre').textContent=code;
    }
    if(isCT){
      const picker=document.createElement('button');
      picker.className='lab-spec';
      picker.textContent=(state.rating?'方案':'参考')+'　'+ratioName(r)+' A · '+r.grade+' · '+r.va+' VA　›';
      picker.onclick=configureRating;picker.disabled=!has;
      inputs.append(picker);
      const formula=String(r.grade).includes('P')?'保护级的 P 表示保护用途。以 10P10 为例，在规定条件及额定负荷下，准确限值系数为 10，在额定准确限值一次电流下复合误差限值为 10%。':'测量级用来限定规定条件下的比差和相位差。0.5 级不能理解为所有工况下的误差都固定为 0.5%。';
      const meanings=n===2?'一根导体穿过一次时，一次绕组为 1 匝。理想情况下，两侧电流与匝数成反比，实际读数还会受励磁和负荷影响。':formula;
      detail.innerHTML=`<div><b>${r.usage} · ${r.grade} 级</b>　${meanings} ${r.usage==='双绕组'?'双绕组只列本次选中的一列，另一绕组要单独确认。':''} ${has?uncertain(f.id):''}${altered(state)?' 结构已修改，原型额定参数需重新验证。':''}</div>`;
      if(has){
        const inspect=document.createElement('button');
        inspect.textContent='拆开看原理';
        inspect.onclick=()=>change('anatomy',n===2?v.pct:undefined);
        detail.append(inspect);
        const action=document.createElement('button');
        action.textContent=state.rating?'查看三维方案 →':'应用此组合';
        action.onclick=()=>{if(state.rating)change('design');else{apply(r);state={...state,rating:r};draw();}};
        detail.append(action);
      }
    }
    for (const c of controls){
      const label=document.createElement('label');
      label.innerHTML=`<span>${c.label}<output></output></span><input type="range" aria-label="${c.label}">`;
      const el=label.querySelector('input');
      Object.assign(el,{min:c.min,max:c.max,step:Number(c.step.toFixed(7)),value:v[c.key]});
      function sync(){
        v[c.key]=Number(el.valueAsNumber.toFixed(7));
        label.querySelector('output').textContent=numeric(v[c.key])+' '+c.unit;
        el.style.setProperty('--percent',100*(v[c.key]-c.min)/(c.max-c.min)+'%');
      }
      el.oninput=()=>{sync();compute();};
      inputs.append(label);sync();
    }
    find('.lab-reset').onclick=()=>{values.delete(id);draw();};
    compute();
    const [question,options,answer,why]=d.ask;
    find('.lab-check h3').textContent=question;
    const choices=find('.lab-options'),feedback=find('.lab-check p');
    choices.replaceChildren();feedback.textContent='';
    options.forEach((text,index)=>{
      const button=document.createElement('button');
      button.textContent=text;
      button.onclick=()=>{
        const ok=index===answer;
        for (const b of choices.children)delete b.dataset.correct;
        button.dataset.correct=String(ok);
        feedback.textContent=ok?'答对了。'+why:'再试一次。'+why;
        if(ok){
          completed.add(n);mark();
          try{localStorage.setItem(key,JSON.stringify([...completed]));}catch{}
        }
      };
      choices.append(button);
    });
    const last=n===lessons.length-1;
    find('.lab-next').textContent=last?'进入硬件实验 →':'下一节 →';
    find('.lab-next').onclick=()=>last?change('gateway',1):go(n+1);
  }
  find('.lab-switch').onclick=()=>change('sim');
  return {enter(plan,lesson,value){
    state=plan;
    if(lesson===2 && Number.isFinite(value)){
      const r=plan.rating || defaultRating(plan.id) || defaultRating('LSY18-10/150');
      values.set('ratio-'+r.primary,{pct:value});
    }
    go(lesson??n);
  },leave(){}};
}
