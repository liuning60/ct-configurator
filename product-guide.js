import {families, seriesNames} from './families.js';
import {showDialog} from './library.js';
import {icon} from './icons.js';

// Series overviews on printed pages 11, 34 and 67. The drawings and
// dimensions belong to the model registry, not the directory.
const sections = [
  {series:'LC', page:11, summary:'电缆穿过环形窗口，用于环网柜电缆室的电流测量与保护。'},
  {series:'LK', page:34, summary:'铁芯可分为两个半环，适合已有电缆的环网柜。'},
  {series:'LSY',page:67, summary:'三相套管共用一个壳体，用于三相及零序电流测量与保护。'},
];
const templates = families.filter(f=>f.page).map(({id,series,page,drawing})=>({
  id, type:seriesNames[series]+'电流互感器', page, drawing, series,
}));
const consecutive=(page,type,ids)=>ids.map((id,i)=>({id,page:page+i,type}));

// Entries with no geometry are deliberately separate from the model registry.
// Use the individual detail pages where the contents or picture index disagree.
export const manualProducts = [
  ...templates,
  ...consecutive(23,'套管式电流互感器',Array.from({length:11},(_,i)=>'LT'+(i+1)+'-10')),
  ...consecutive(50,'开启式电流互感器',['LMK1-0.66/80','LMK2-0.66/100','LMK3-0.66/120']),
  ...consecutive(55,'零序式电流互感器',[
    'LXZ1-10/100','LXZ2-10/110','LXZ3-10/110','LXZ4-10/120','LXZ5-10/160','LXZ6-10/100',
    'LXZ7-10/120','LXZ8-10/120','LXZ9-10/120','LXZ10-10/140','LXZ11-10/160','LXZ12-10/180',
  ]),
  ...consecutive(91,'支柱式电流互感器',['LZ1-10','LZ2-10','LMZ3-10','LMZ4-10','LMZ5-10']),
  ...consecutive(97,'双电缆电流互感器',['LP1-10','LP2-10','LP3-10']),
  ...consecutive(101,'户外式电流互感器',['LKW-10','LMKW-0.66','LZW-10']),
  ...consecutive(104,'电流互感器',['WIC1','LMZ-0.66','CSH-φ200']),
  ...consecutive(108,'电流互感器',['LZW32Ⅰ-10','LZW32Ⅱ-10','LZZX-10','LZZBJ9-10C','LZZBJ9-20Q','LMZ-10Q']),
  {page:114,id:'扩频卡钳',type:'卡钳'},
  {page:115,id:'铁芯',type:'铁芯'},
].sort((a,b)=>a.page-b.page);

const normalize=value=>value.normalize('NFKC').toUpperCase().replace(/[\s\-–—/ΦØ⌀]/gu,'');
export function guideMatches(query='',scope='all'){
  const term=normalize(query);
  return manualProducts.filter(item=>{
    if(scope==='model' && !item.series || scope==='reference' && item.series)return false;
    if(/^P\d+$/.test(term))return term==='P'+item.page;
    return [item.id,item.type,item.drawing].some(v=>v && normalize(v).includes(term));
  });
}

function seriesCard({series,page,summary}){
  const count=templates.filter(f=>f.series===series).length;
  return `<button type="button" data-series="${series}" aria-label="进入 ${series} 系列选型，共 ${count} 款">
    <span><b>${series}</b>${seriesNames[series]}${icon('right')}</span>
    <span>${summary}</span>
    <span>${count} 款可选型 <small>概述 P${page}</small></span>
  </button>`;
}

function row({id,page,type,series,drawing}){
  const action=series?`<button type="button" data-series="${series}" data-model="${id}" aria-label="选型 ${id}">选型${icon('right')}</button>`:'仅资料';
  return `<tr><th scope="row">${id}${drawing?'<small>'+drawing+'</small>':''}</th>
    <td>${type}</td><td>P${page} <span>/</span> ${page+9}</td><td>${action}</td></tr>`;
}

export function openProductGuide({onSeries}){
  const body=showDialog('产品资料',`<div class="product-guide">
    <div class="guide-maker">河北中开明泰电力科技有限公司</div>
    <div class="guide-series">${sections.map(seriesCard).join('')}</div>
    <div class="guide-expo">
      <div><strong>展商资料</strong><a href="https://www.epchinashow.com/EP/SuppliersProfile/simp?c=315788" target="_blank" rel="noopener noreferrer">上海国际电力电工展 ↗</a></div>
      <p><b>电流互感器</b>　展品包括一二次融合电流互感器（南网用）和 LK-10 系列。LK-10 面向紧凑型环网柜，可用于电流测量、取电和微机保护。其他产品有充气柜用互感器、剩余电流互感器和高频 CT。</p>
      <p><b>铁芯</b>　包括环形、R 型和 CD 型硅钢铁芯，以及超微晶铁芯。展商介绍的硅钢加工工序有分切、卷绕、退火、浸漆和切口。</p>
    </div>
    <div class="guide-index"><strong>手册目录</strong><output aria-live="polite"></output></div>
    <div class="guide-filters">
      <label class="searchbox">${icon('search')}<input type="search" aria-label="检索手册型号、类别、图号或印刷页码" placeholder="型号、类别、图号或 P86" autocomplete="off"></label>
      <select aria-label="三维模型筛选"><option value="all">全部条目</option><option value="model">可选型</option><option value="reference">仅资料</option></select>
    </div>
    <div class="guide-list" tabindex="0" role="region" aria-label="手册条目">
      <table><thead><tr><th scope="col">型号 / 条目</th><th scope="col">类别</th><th scope="col">印刷页 / PDF 页</th><th scope="col">三维</th></tr></thead><tbody></tbody></table>
      <p hidden>手册中未找到匹配项，请换个关键词或调整筛选。</p>
    </div>
    <div class="guide-note">页码对应《电流互感器用户手册》。“仅资料”可按页码查阅原手册，暂未建模。产品应用实例见 P116。</div>
  </div>`);
  const host=body.querySelector('.product-guide');
  const input=host.querySelector('input'), scope=host.querySelector('select');
  const list=host.querySelector('.guide-list');
  function filter(){
    const hits=guideMatches(input.value,scope.value);
    host.querySelector('output').textContent=hits.length+' 项 · '+hits.filter(x=>x.series).length+' 款可选型';
    list.querySelector('tbody').innerHTML=hits.map(row).join('');
    list.querySelector('p').hidden=hits.length>0;
    list.scrollTop=0;
  }
  input.oninput=scope.onchange=filter;
  host.onclick=event=>{
    const button=event.target.closest('button[data-series]');
    if(!button)return;
    document.getElementById('modal').close();
    onSeries(button.dataset.series,button.dataset.model);
  };
  filter();
}
