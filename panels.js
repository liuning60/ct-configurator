import { families, defaults, seriesNames, getFamily } from './families.js';
import { icon } from './icons.js';
import { showDialog } from './library.js';
import { fittings, createFitting, partRows } from './parts.js';

const $=id=>document.getElementById(id);
const node=(tag,text,cls)=>{
  const el=document.createElement(tag);
  if (text!==undefined) el.textContent=text;
  if (cls) el.className=cls;
  return el;
};
const button=(title,fn,cls)=>{
  const b=node('button',title,cls);
  b.onclick=fn;
  return b;
};
const current=(el,flag)=>el.setAttribute('aria-pressed',String(flag));
const series={LC:'LC6-10',LK:'LK6-10',LSY:'LSY18-10/150'};
const catalog=families.filter(f=>f.page && f.drawing);

export function initCatalog(viewer,open,get) {
  const shortcuts=new Map();
  const image=(id)=>{
    const url=viewer.thumbnail(id,defaults(id));
    const img=node('img');img.alt='';
    if (url) img.src=url;
    else img.hidden=true;
    return img;
  };
  $('total').textContent=catalog.length;
  function choose(id) {
    if ($('modal').open) $('modal').close();
    open(id);
  }
  function browse(initial='') {
    const body=showDialog('产品型号库',
      '<div class="searchbox">'+icon('search')+'<input type="search" placeholder="搜索型号或图号" aria-label="搜索型号或图号"></div>'+
      '<div id="cat-groups"></div><div id="product-grid"></div>');
    const search=body.querySelector('input');
    if (location.protocol==='https:' || location.protocol==='http:') {
      const link=node('a','尺寸核对表 ↗');
      link.href='./dimensions.html';
      link.target='_blank';
      link.rel='noopener';
      search.after(link);
    }
    let tab=initial, version=0;
    const tabs=[$('cat-groups')];
    for(const key of ['',...Object.keys(series)]) {
      const label=key?key+' '+seriesNames[key]:'全部';
      const total=key?catalog.filter(f=>f.series===key).length:catalog.length;
      const b=button(label+' '+total,()=>{tab=key;search.value='';list();});
      b.dataset.key=key;
      tabs[0].append(b);
    }
    function list() {
      const seq=++version;
      const grid=$('product-grid');
      grid.replaceChildren();
      const term=search.value.trim().toLowerCase();
      for (const b of tabs[0].children) current(b,tab===b.dataset.key);
      const items=catalog.filter(f=>(!tab||f.series===tab) &&
        [f.id,f.drawing,f.description,seriesNames[f.series]].some(s=>s.toLowerCase().includes(term)));
      const queue=[];
      for (const f of items) {
        const b=button('',()=>choose(f.id),'catalog-item');
        const slot=node('div',undefined,'catalog-img');
        b.append(slot,node('strong',f.id),node('small',f.drawing+'  ·  P'+f.page));
        current(b,get().id===f.id);
        b.title=f.description;
        grid.append(b);
        queue.push([slot,f.id]);
      }
      if (!items.length) grid.append(node('p','未找到匹配的型号或图号。'));
      grid.scrollTop=0;
      function paint() {
        if (!queue.length || seq!==version || !grid.isConnected || !$('modal').open) return;
        const [slot,id]=queue.shift();
        slot.append(image(id));
        if (queue.length) requestAnimationFrame(paint);
      }
      requestAnimationFrame(paint);
    }
    search.oninput=()=>{tab='';list();};
    list();
    search.focus();
  }
  $('catalog').onclick=()=>browse();
  for (const [key,id] of Object.entries(series)) {
    const b=button('',()=>{
      if (getFamily(get().id).series===key) browse(key);
      else choose(series[key]);
    },'template');
    b.title=key+' '+seriesNames[key]+' · 再次点击选择型号';
    const label=node('span',seriesNames[key]);
    b.append(image(id),label);
    shortcuts.set(key,b);
    $('models').append(b);
  }
  return f=>{
    if (series[f.series]) series[f.series]=f.id;
    for (const [key,b] of shortcuts) {
      current(b,key===f.series);
      if (key===f.series && b.dataset.id!==f.id) {
        b.firstElementChild.replaceWith(image(f.id));
        b.dataset.id=f.id;
      }
    }
  };
}

function shown(d,value) {
  if (d.key==='term_up') return value===1?'上方':'下方';
  if (d.thread) return 'M'+value;
  return value+(d.unit?' '+d.unit:'');
}
export function reference(state) {
  const f=getFamily(state.id);
  const body=showDialog(f.id+' · 尺寸来源','');
  const intro=node('p',f.page?'《电流互感器用户手册》印刷第 '+f.page+' 页（PDF 第 '+(f.page+9)+' 页） · '+f.drawing+
    (f.summary?'。规格表见印刷第 '+f.summary+' 页（PDF 第 '+(f.summary+9)+' 页）。':''):'原版自定义模板');
  body.append(intro,node('p',f.note || '按对应型号外形图建模。'));
  const table=node('table',undefined,'reference-table');
  table.innerHTML='<thead><tr><th>参数</th><th>手册值 / 推算</th><th>当前值</th></tr></thead>';
  for (const d of f.fields) {
    const tr=node('tr');
    const source=d.formula?'推算 '+d.formula+' = '+shown(d,d.value):f.refKeys?.includes(d.key)?shown(d,d.value):'示意';
    tr.append(node('td',d.label),node('td',source),
      node('td',shown(d,state.params[d.key]),d.value===state.params[d.key]?'':'changed'));
    table.append(tr);
  }
  body.append(table);
  if (f.fields.some(d=>d.thread)) body.append(node('p','M 表示公制螺纹。模型按公称直径示意，未建牙型，不能用作钻底孔的尺寸。','field-tip'));
  body.append(node('p','手册未标尺寸用于外观示意。推算公式仅解释默认值。修改参数或添加零件后，方案需另行复核。','field-tip'));
}

export function assemblyPanel({get,viewer,save,notify}) {
  let selected=null, mode='translate', snap=true;
  const parent=$('assembly');
  function change(update) {
    const parts=(get().parts || []).filter(p=>p.key!==update.key);
    if (Object.keys(update).length>1) parts.push(update);
    return save(parts);
  }
  function add() {
    const body=showDialog('添加零件','<p>下列零件用于自定义装配，尺寸为示意值。添加后可调整位置、角度和规格。</p><div class="fitting-grid"></div>');
    for(const [kind,spec] of Object.entries(fittings)) {
      const b=button('',()=>{
        try {
          const parts=get().parts||[];
          const record=createFitting(kind,parts);
          selected=record.key;
          mode='translate';
          $('modal').close();
          save([...parts,record]);
        } catch(e) {
          if ($('modal').open) $('modal').close();
          notify(e.message);
        }
      });
      b.innerHTML=icon(spec.icon);
      b.append(node('strong',spec.name),node('small',spec.spec));
      body.querySelector('.fitting-grid').append(b);
    }
  }
  function draw(key=selected) {
    if (parent.hidden) {viewer.selectPart(null,mode,snap);return;}
    const items=partRows(viewer.model());
    selected=items.find(p=>p.key===key)?.key || items.find(p=>p.key!=='b0')?.key || 'b0';
    const rec=get().parts?.find(p=>p.key===selected)||{key:selected};
    viewer.selectPart(selected,mode,snap);
    const oldScroll=parent.scrollTop;
    parent.replaceChildren();
    const bar=node('div',undefined,'bar');
    const select=node('select');
    select.setAttribute('aria-label','当前装配零件');
    items.forEach((p,i)=>{
      const option=node('option',(i+1)+' · '+p.name+(p.key==='b0'?'（基准）':''));
      option.value=p.key;
      option.selected=p.key===selected;
      select.append(option);
    });
    select.onchange=()=>draw(select.value);
    const addButton=button('添加零件',add,'add-part');
    addButton.insertAdjacentHTML('afterbegin',icon('plus'));
    bar.append(select,addButton);
    parent.append(bar);
    const row=items.find(p=>p.key===selected);
    parent.append(node('p','包络  '+row.size.join(' × ')+' mm','part-size'));
    if (selected==='b0') {
      parent.append(node('p','主体作为定位基准，在“尺寸参数”中调整。请点选模型上的零件，或从上方列表选择。','field-tip'));
    } else {
      const tools=node('div',undefined,'bar tool-row');
      for (const [value,label] of [['translate','移动'],['rotate','旋转']]) {
        const b=button(label,()=>{mode=value;draw();});
        b.insertAdjacentHTML('afterbegin',icon(value==='rotate'?'reset':'move'));
        current(b,value===mode);
        tools.append(b);
      }
      const snapButton=button('吸附',()=>{snap=!snap;draw();});
      current(snapButton,snap);
      snapButton.title='按 1 mm 或 15° 步进';
      tools.append(snapButton);
      parent.append(tools);
      const key=mode==='translate'?'offset':'angles';
      const limit=mode==='translate'?2000:360;
      function inputs(field,values,specs) {
        const line=node('div',undefined,'axis-inputs');
        values.forEach((v,i)=>{
          const [label,min,max]=specs[i];
          const wrap=node('label',label);
          const input=node('input');
          Object.assign(input,{type:'number',min,max,step:'any',value:v});
          input.onchange=()=>{
            const value=input.valueAsNumber;
            if (!Number.isFinite(value) || value<min || value>max) {
              notify('请输入 '+min+' 至 '+max+' 的数值');
              input.value=v;
              return;
            }
            const next=[...values];next[i]=value;
            if (!change({...rec,[field]:next})) input.value=v;
          };
          input.onkeydown=e=>{if(e.key==='Enter') input.blur();};
          wrap.append(input);
          line.append(wrap);
        });
        parent.append(line);
      }
      const unit=mode==='translate'?'mm':'°';
      inputs(key,rec[key] || [0,0,0],['X','Y','Z'].map(n=>[n+' '+unit,-limit,limit]));
      if (rec.kind) {
        parent.append(node('p','零件规格 · mm','part-size'));
        inputs('dims',rec.dims,fittings[rec.kind].dims.map(([label,,min,max])=>[label,min,max]));
      }
      const reset=button('位置复原',()=>change(rec.kind?{key:selected,kind:rec.kind,dims:rec.dims}:{key:selected}));
      const remove=button('移除零件',()=>change(rec.kind?{key:selected}:{key:selected,removed:true}),'delete-part');
      const actions=node('div',undefined,'bar');
      actions.append(reset,remove);
      parent.append(actions,node('p','在模型上点选零件，拖动坐标轴调整。数值为相对安装位置的偏移。吸附步长为 1 mm 或 15°。','field-tip'));
    }
    parent.scrollTop=oldScroll;
  }
  return {draw,change};
}
