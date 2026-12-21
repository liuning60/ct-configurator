import { families, seriesNames } from './families.js';
import { icon } from './icons.js';

const shapes = {round:'圆孔', flat:'平边孔', window:'矩形窗'};
const normalize = text => text.normalize('NFKC').toUpperCase().replace(/[\s-]/g,'');
const unique = list => [...new Set(list)];
const ratios = list => unique(list).sort((a,b)=>{
  const [x,y]=a.split('/').map(Number), [u,v]=b.split('/').map(Number);
  return x-u || v-y;
});
const preset = {series:'LSY',shape:'round',diameter:80,pitch:150};

// Selection uses only reference dimensions, never the active workbench's edited values.
// Presence of clear_span identifies a flat even if the PDF omits its dimension (LK13).
export function selectionProducts(ratingsFor=()=>[]) {
  return families.filter(f=>f.page && f.drawing).map(f=>{
    const fields=f.fields.filter(d=>f.refKeys.includes(d.key) && !d.formula);
    const p=Object.fromEntries(fields.map(d=>[d.key,d.value]));
    const shape=p.winW?'window':f.fields.some(d=>d.key==='clear_span')?'flat':'round';
    const electrical=(ratingsFor(f.id) || []).filter(r=>Number.isFinite(r.primary) && Number.isFinite(r.secondary)
      && r.primary>0 && r.secondary>0);
    const ratio=ratios(electrical.map(r=>r.primary+'/'+r.secondary));
    return {id:f.id,series:f.series,shape,fields,p,ratio,page:f.page,drawing:f.drawing,
      keyword:normalize([f.id,f.drawing,seriesNames[f.series]].join('|')),
      opening:shape==='window'?p.winW+' × '+p.winH:'Ø'+p.D_in,
      body:p.W?p.W+' × '+p.H:'Ø'+p.D_out,
      thickness:p.THK ?? p.W_ax,
      clearance:shape==='flat'?p.clear_span:p.D_in};
  });
}

export function filterSelection(products,q={}) {
  const term=normalize(q.keyword || '');
  const active=key=>q[key]!=null && q[key]!=='';
  const dimensions=['diameter','width','height','pitch','thickness'];
  if (dimensions.some(k=>active(k) && (!Number.isFinite(+q[k]) || +q[k]<=0))) return [];
  return products.filter(item=>
    (!term || item.keyword.includes(term)) &&
    (!q.series || item.series===q.series) && (!q.shape || item.shape===q.shape) &&
    (!active('diameter') || item.clearance>=+q.diameter) &&
    (!active('width') || item.p.winW>=+q.width) && (!active('height') || item.p.winH>=+q.height) &&
    (!active('pitch') || item.p.pitch===+q.pitch) &&
    (!active('thickness') || item.thickness<=+q.thickness) &&
    (!q.ratio || item.ratio.includes(q.ratio)));
}

export function comparisonRows(products) {
  const rows=[];
  function add(label,value,source=false) {
    const values=products.map(value);
    rows.push({label,values,different:!source && new Set(values).size>1,source});
  }
  add('产品系列',p=>seriesNames[p.series]);
  add('穿芯孔形',p=>shapes[p.shape]);
  add('穿芯尺寸',p=>p.opening);
  if (products.some(p=>p.shape==='flat')) add('平边净距',p=>p.shape==='flat'?p.clearance??'未标注':'—');
  add('主体厚度',p=>p.thickness);
  const seen=new Set(['D_in','winW','winH','W_ax','THK','clear_span']);
  for(const item of products) for(const d of item.fields) {
    if (seen.has(d.key)) continue;
    seen.add(d.key);
    const hole=d.key==='mountD' || d.key==='footD';
    add(hole?(d.key==='mountD'?'正面安装孔':'底部安装孔'):d.label,p=>{
      const field=p.fields.find(t=>t.key===d.key);
      return field?(field.thread?'M':hole?'Ø':'')+field.value:'—';
    });
  }
  if (products.some(p=>p.ratio.length)) add('已录变比 (A)',p=>p.ratio.join('、')||'未录入');
  add('图号',p=>p.drawing,true);
  add('印刷页 / PDF 页',p=>p.page+' / '+(p.page+9),true);
  return rows;
}

const options=values=>values.map(v=>`<option value="${v}">${v}</option>`).join('');
const sizeField=(name,label)=>`<label>${label}<span class="pick-number"><input name="${name}" type="number" min="0" step="any" inputmode="decimal" placeholder="不限"><small>mm</small></span></label>`;

function filters(products) {
  const ratio=ratios(products.flatMap(p=>p.ratio));
  const pitch=unique(products.map(p=>p.p.pitch).filter(Boolean)).sort((a,b)=>a-b);
  const series=['','LC','LK','LSY'].map(k=>`<button type="button" data-series="${k}"><span>${k?k+' '+seriesNames[k]:'全部系列'}</span><small>${products.filter(p=>!k || k===p.series).length}</small></button>`).join('');
  return `<form class="pick-filter" aria-label="产品筛选">
    <div class="pick-line"><h2>筛选条件</h2><button type="button" data-reset>${icon('reset')}重置</button></div>
    <label class="pick-search">${icon('search')}<input type="search" name="keyword" aria-label="搜索型号或图号" placeholder="搜索型号或图号" autocomplete="off"></label>
    <div class="pick-series" role="group" aria-label="产品系列">${series}</div>
    <details><summary><span>尺寸${ratio.length?'与变比':''}筛选 <small data-applied></small></span>${icon('chevron')}</summary>
    <div class="pick-fields">
      <label>穿芯孔形<select name="shape"><option value="">全部孔形</option><option value="round">圆孔</option><option value="flat">平边孔</option><option value="window">矩形窗</option></select></label>
      <div data-circular>${sizeField('diameter','最小孔径 / 平边净距')}</div>
      <div class="pick-pair" data-window hidden>${sizeField('width','最小窗宽')}${sizeField('height','最小窗高')}</div>
      <label>相间距 (mm)<select name="pitch"><option value="">不限</option>${options(pitch)}</select></label>
      ${sizeField('thickness','主体最大厚度')}
      ${ratio.length?`<label>额定电流比 (A)<select name="ratio"><option value="">不限</option>${options(ratio)}</select></label><p data-rating hidden>仅显示已录入该变比的型号。其他型号请查阅手册。</p>`:''}
    </div></details>
    <p class="pick-guidance">按手册标注筛选。平边孔以净距为准，未标净距的型号不参与最小孔径筛选。</p>
  </form>`;
}

function card(p) {
  const front=p.series==='LSY'?'壳体宽 × 高':'环体外径';
  const extra=p.shape==='flat'?['平边净距',p.clearance??'未标注']:p.p.pitch?['相间距',p.p.pitch]:null;
  return `<article class="pick-card">
    <button type="button" class="pick-view" data-open="${p.id}" aria-label="在研发台打开 ${p.id}">
      <span class="pick-image" data-image="${p.id}">${icon('box')}</span>
      <span class="pick-type">${seriesNames[p.series]}</span>
      <strong>${p.id}</strong>
    </button>
    <dl><div><dt>${shapes[p.shape]}</dt><dd>${p.opening}</dd></div>
      ${extra?`<div><dt>${extra[0]}</dt><dd>${extra[1]}</dd></div>`:''}
      <div><dt>${front}</dt><dd>${p.body}</dd></div>
      <div><dt>主体厚度</dt><dd>${p.thickness}</dd></div></dl>
    <p title="手册印刷第 ${p.page} 页，PDF 第 ${p.page+9} 页">${p.drawing}　P${p.page}</p>
    <div class="pick-line"><button type="button" data-add="${p.id}" aria-pressed="false"></button>
      <button type="button" data-open="${p.id}">研发台 ${icon('right')}</button></div>
  </article>`;
}

export function initSelection(host,{openModel,thumbnail,ratingsFor}) {
  const products=selectionProducts(ratingsFor);
  const chosen=[];
  let selectedSeries='',active=false,frame=0;
  host.classList.add('ct-picker');
  host.innerHTML=`<div class="pick-scroll">
    ${filters(products)}
    <div class="pick-body">
      <div class="pick-heading"><h2>匹配型号 <output aria-live="polite"></output></h2>
        <button type="button" data-preset>${icon('aperture')} 快选 · LSY 圆孔 ≥80　相间距 150</button></div>
      <p class="pick-sub">尺寸单位 mm　·　P 为手册印刷页　·　可选 2 至 3 款对比</p>
      <div class="pick-grid">${products.map(card).join('')}</div>
      <div class="pick-empty" hidden>${icon('search')}<h2>未找到匹配型号</h2>
        <p>请放宽尺寸要求，或检查型号与图号。</p><button type="button" data-reset>清空筛选</button></div>
    </div>
  </div>
  <div class="pick-tray" hidden></div>
  <dialog class="pick-dialog" aria-label="型号对比"></dialog>`;
  const $=selector=>host.querySelector(selector);
  const form=$('form'), el=form.elements, grid=$('.pick-grid'), tray=$('.pick-tray'), modal=$('dialog');
  const cards=[...grid.children], buttons=cards.map(c=>c.querySelector('[data-add]'));
  const seriesButtons=[...form.querySelectorAll('[data-series]')];
  const mobile=matchMedia('(max-width: 760px)');
  const layout=()=>{form.querySelector('details').open=!mobile.matches;};
  layout();
  mobile.addEventListener('change',layout);

  // Keep 43 independent WebGL snapshots out of the input event and stop when hidden.
  const pending=new Set();
  function paint() {
    frame=0;
    if (!active) return;
    while(pending.size) {
      const target=pending.values().next().value;
      pending.delete(target);
      if(!host.contains(target) || target.closest('[hidden]')) continue;
      const uri=thumbnail?.(target.dataset.image);
      if(uri) {
        const image=new Image();
        image.alt='';
        image.src=uri;
        target.replaceChildren(image);
      }
      target.dataset.ready='true';
      if (pending.size) frame=requestAnimationFrame(paint);
      return;
    }
  }
  function enqueue(target) {
    pending.add(target);
    if(active && !frame) frame=requestAnimationFrame(paint);
  }
  const observer=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
    for(const {target,isIntersecting} of entries) {
      if(!isIntersecting) {pending.delete(target);continue;}
      observer.unobserve(target);
      if(!target.dataset.ready) enqueue(target);
    }
  },{root:$('.pick-scroll'),rootMargin:'180px'}):null;
  function refresh() {
    const windowShape=el.shape.value==='window';
    $('[data-circular]').hidden=windowShape;
    $('[data-window]').hidden=!windowShape;
    el.diameter.disabled=windowShape;
    el.width.disabled=el.height.disabled=!windowShape;
    if(el.ratio) $('[data-rating]').hidden=!el.ratio.value;
    const q={series:selectedSeries,...Object.fromEntries(new FormData(form))};
    const count=Object.entries(q).filter(([key,value])=>key!=='keyword' && key!=='series' && value).length;
    $('[data-applied]').textContent=count?'已选 '+count+' 项':'';
    let invalid=false;
    for(const input of form.querySelectorAll('input[type=number]')) {
      const bad=!input.disabled && (input.validity.badInput || (input.value!=='' && !(input.valueAsNumber>0)));
      input.setAttribute('aria-invalid',String(bad));
      invalid=invalid || bad;
    }
    const matches=new Set(invalid?[]:filterSelection(products,q));
    for(const b of seriesButtons) b.setAttribute('aria-pressed',String(b.dataset.series===selectedSeries));
    $('output').textContent=matches.size+' 款';
    $('.pick-empty').hidden=matches.size>0;
    $('.pick-empty h2').textContent=invalid?'请输入大于 0 的尺寸':'未找到匹配型号';
    $('.pick-empty p').textContent=q.ratio?'仅匹配已录入的变比，可清除变比后查看其他型号。':'请放宽尺寸要求，或检查型号与图号。';
    cards.forEach((c,i)=>{c.hidden=!matches.has(products[i]);});
    if(!active) return;
    for(const slot of grid.querySelectorAll('article:not([hidden]) [data-image]:not([data-ready])')) {
      if(observer) observer.observe(slot);
      else enqueue(slot);
    }
  }
  function updateTray() {
    const count=chosen.length;
    tray.hidden=!count;
    buttons.forEach((button,i)=>{
      const picked=chosen.includes(products[i]);
      button.disabled=count===3 && !picked;
      button.setAttribute('aria-pressed',String(picked));
      button.setAttribute('aria-label',(picked?'取消对比 ':'加入对比 ')+products[i].id);
      button.innerHTML=picked?icon('check')+'已选':icon('plus')+'对比';
      button.title=button.disabled?'最多同时对比 3 款':'';
    });
    tray.innerHTML=`<span>已选 ${count}/3</span><div>${chosen.map(p=>`<button data-remove="${p.id}" aria-label="移除 ${p.id}">${p.id}${icon('close')}</button>`).join('')}</div>
      <button data-clear>清空</button><button class="primary" data-compare ${count<2?'disabled':''}>型号对比</button>`;
  }
  function compare() {
    const rows=comparisonRows(chosen);
    modal.innerHTML=`<div class="pick-line"><h2>型号对比</h2><label><input type="checkbox">仅看差异</label>
      <button data-close aria-label="关闭型号对比">${icon('close')}</button></div>
      <p>尺寸单位 mm　·　高亮行表示差异　·　— 表示未标注或不适用</p>
      <div class="pick-table"><table>
      <thead><tr><th scope="col">型号</th>${chosen.map(p=>`<th scope="col"><span class="pick-image" data-image="${p.id}">${icon('box')}</span>${p.id}
        <button data-open="${p.id}">研发台 ${icon('right')}</button></th>`).join('')}</tr></thead>
      <tbody>${rows.map(r=>`<tr class="${r.source?'pick-source':r.different?'pick-different':'pick-same'}">
        <th scope="row">${r.label}</th>${r.values.map(v=>`<td>${v}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    modal.querySelector('input').onchange=e=>modal.classList.toggle('pick-only',e.target.checked);
    modal.classList.remove('pick-only');
    modal.showModal();
    for(const slot of modal.querySelectorAll('[data-image]')) enqueue(slot);
  }
  form.onsubmit=e=>e.preventDefault();
  form.oninput=()=>{refresh(); if(!mobile.matches) $('.pick-scroll').scrollTop=0;};
  form.onchange=e=>{if(e.target.tagName==='SELECT') refresh();};
  host.addEventListener('click',event=>{
    const b=event.target.closest('button');
    if(!b || b.disabled) return;
    const {series,open,add,remove,preset:fast,reset,compare:show,clear,close}=b.dataset;
    if(open) {
      if(modal.open) modal.close();
      openModel(open,products.find(p=>p.id===open)?.ratio.includes(el.ratio?.value)?el.ratio.value:'');
    } else if(add || remove) {
      const product=products.find(p=>p.id===(add||remove));
      const at=chosen.indexOf(product);
      if(at>=0) chosen.splice(at,1);
      else if(add && chosen.length<3) chosen.push(product);
      updateTray();
    } else if(clear!==undefined) {
      chosen.length=0;
      updateTray();
    } else if(show!==undefined && chosen.length>=2) compare();
    else if(close!==undefined) modal.close();
    else if(series!==undefined || fast!==undefined || reset!==undefined) {
      if(series!==undefined) selectedSeries=series;
      else {
        form.reset();
        selectedSeries='';
        if(fast!==undefined) {
          selectedSeries=preset.series;
          for(const key of ['shape','diameter','pitch']) el[key].value=preset[key];
        }
      }
      refresh();
      $('.pick-scroll').scrollTop=0;
    }
  });
  updateTray();
  return {
    series(id,model=''){
      form.reset();
      selectedSeries=id;
      el.keyword.value=model;
      refresh();
      $('.pick-scroll').scrollTop=0;
    },
    enter(){active=true; refresh();},
    leave(){
      active=false;
      observer?.disconnect();
      pending.clear();
      cancelAnimationFrame(frame);
      frame=0;
      if(modal.open) modal.close();
    },
  };
}
