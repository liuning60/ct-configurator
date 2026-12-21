import { initGateway } from './gateway.js';
import { initAnatomy } from './anatomy.js';
import { openProductGuide } from './product-guide.js';
import { initCatalog, reference, assemblyPanel } from './panels.js';
import { checkParts, csvParts, displayBounds } from './parts.js';
import { drawingSvg } from './drawing.js';
import { families, defaults, validate, metrics } from './families.js';
import { createViewer } from './viewer.js';
import { initLibrary, serialize, readLink, writeLink, showDialog } from './library.js';
import { icon, decorate } from './icons.js';
import { initSelection } from './selection.js';
import { initSimulation } from './simulation.js';
import { initLab } from './lab.js';
import { chooseRating, ratingText, canonicalRating } from './engineering.js';
import { ratingsFor } from './electrical-data.js';

const $ = id => document.getElementById(id);
const all = selector => [...document.querySelectorAll(selector)];
const pressed = (node,value) => node.setAttribute('aria-pressed',String(value));
const format = value => String(Math.round(value*100)/100);
const fresh = id => ({ id, params:defaults(id), scheme:'product' });
const family = () => families.find(f=>f.id===state.id);
const drafts = new Map();
const back = [], forward = [];
let state = fresh('LC6-10'), draft = state.params;
let assembly=false;
let workspace='design';
let group='选型', invalid=false, editing=null, timer, frame, bottom=0, dragging=false;
decorate();

// Keep history accessible even when the mobile header only has room for file actions.
const compact = matchMedia('(max-width:570px)');
const historyButtons = document.querySelector('.history');
function placeHistory() {
  if (compact.matches) $('reset').before(historyButtons);
  else document.querySelector('nav').before(historyButtons);
}
placeHistory();
compact.addEventListener('change',placeHistory);

function notify(message) {
  const toast=$('toast');
  toast.textContent=message;
  toast.hidden=false;
  clearTimeout(timer);
  timer=setTimeout(()=>toast.hidden=true,3100);
}

function setViewLabel(view) {
  const button=document.querySelector('[data-view="'+view+'"]');
  $('view').querySelector('span').textContent=button?.textContent || '自由视角';
  for (const item of all('[data-view]')) pressed(item,item===button);
}

const viewer = createViewer({
  getState:()=>invalid ? null : state,
  select:key=>panel.draw(key),
  commit:record=>panel.change(record),
  onOrbit:()=>setViewLabel(null),
  onChange:partial=>{
    dragging=true;
    editParams(partial,'terminal');
  },
  onEnd:()=>{
    dragging=false;
    endEdit();
  },
});

function refreshModel(reset=false) {
  if (frame) cancelAnimationFrame(frame);
  frame=0;
  const {id,params}=state;
  const report=viewer.update(state,reset,dragging);
  bottom=report.bottom;
  const separated=displayBounds(state);
  $('bounds-label').textContent=separated?'展示范围':'装配包络';
  $('envelope').title=separated?'含分开展示的零件和间隙，不代表安装尺寸':'包含示意零件外伸量，按 X、Y、Z 排列';
  $('size').textContent=report.size.map(format).join(' × ');
  $('body-label').textContent=params.W_ax?'环体外径 × 厚度':'壳体宽 × 高 × 厚';
  $('body-size').textContent=params.W_ax?'Ø'+params.D_out+' × '+params.W_ax:[params.W,params.H,params.THK].join(' × ');
  const {volume,weight,opening}=metrics(id,params);
  const extra=state.parts?.some(p=>p.kind || p.removed) || params.hood_count;
  $('weight').parentNode.title=extra?'已增删零件，暂不估算':'估算体积 '+volume.toFixed(1)+' cm³。按假定密度 3.5 g/cm³ 估重，仅供参考。';
  $('weight').textContent=extra?'—':weight.toFixed(2);
  if (assembly) panel.draw(reset?null:undefined);
  $('opening').textContent=opening;
  if (reset) setViewLabel('iso');
}

function scheduleModel() {
  if (!frame) frame=requestAnimationFrame(()=>refreshModel());
}

function checkForm() {
  const {errors,warnings}=validate(state.id,draft);
  invalid=errors.length>0;
  const el=$('check');
  el.className=invalid ? 'error' : warnings.length ? 'warn' : '';
  const custom=state.parts?.length;
  const modified=family().fields.some(f=>f.value!==state.params[f.key]);
  el.innerHTML=icon(el.className || custom ? 'info' : 'check');
  const message=document.createElement('span');
  message.textContent=invalid ? errors[0] : warnings.length ? warnings.join('。') : custom ? '自定义装配 · 请复核零件干涉'
    : !family().page ? '旧版模板 · 手册未收录' : modified ? '自定义参数 · 几何校验通过' : '按手册建模 · 点击图号核对尺寸';
  el.append(message);
  if (invalid) {
    const revert=document.createElement('button');
    revert.className='revert';
    revert.textContent='还原';
    revert.onclick=revertDraft;
    el.append(revert);
  }
  for (const btn of [$('drawing'),$('assemble'),$('save'),$('share'),$('export'),...all('[data-scheme]')]) btn.disabled=invalid;
  $('undo').disabled=!invalid && !back.length;
  $('redo').disabled=invalid || !forward.length;
  $('edited').hidden=!custom && !modified;
  $('rating-button').disabled=invalid;
  $('rating-button').textContent=(state.rating?(modified||custom?'原型 · ':'')+ratingText(state.rating):'电气参数　选择变比与准确级')+'　›';
  return !invalid;
}

function syncFields(source) {
  for (const spec of family().fields.filter(f=>f.group===group)) {
    const value=draft[spec.key];
    const input=$('value-'+spec.key);
    if (source!==input && (!input.value || Number(input.value)!==value)) input.value=Number.isFinite(value) ? value : '';
    input.setAttribute('aria-invalid',String(invalid && value!==state.params[spec.key]));
    const field=input.closest('.field');
    field.classList.toggle('dirty',value!==spec.value);
    const range=field.querySelector('input[type=range]');
    if (!range) continue;
    range.classList.toggle('out-of-range',!Number.isFinite(value) || value<spec.min || value>spec.max);
    range.value=Number.isFinite(value) ? value : state.params[spec.key];
    range.style.setProperty('--percent',100*(range.valueAsNumber-spec.min)/(spec.max-spec.min)+'%');
  }
}

function endEdit() {
  if (!editing) return;
  editing=null;
  writeLink(state);
}

function snapshot() {
  back.push({state,group});
  if (back.length>80) back.shift();
  forward.length=0;
}

// Invalid drafts remain editable. History, output files and geometry use only accepted states.
function editParams(partial,key,source) {
  if (editing!==key) endEdit();
  if (key==='W_ax' && state.params.neck_t===state.params.W_ax && Number.isFinite(partial.W_ax)) {
    // A full-depth support follows the casting, unless separately customised.
    if (partial.W_ax>=20 && partial.W_ax<=240) partial.neck_t=partial.W_ax;
  }
  draft={...draft,...partial};
  const ok=checkForm();
  if (ok && Object.keys(draft).some(k=>state.params[k]!==draft[k])) {
    if (!editing) snapshot();
    editing=key;
    state={...state,params:draft};
    checkForm();
    scheduleModel();
  }
  syncFields(source);
}

function revertDraft() {
  endEdit();
  draft=state.params;
  checkForm();
  syncFields();
}

function makeFields() {
  const panel=$('fields');
  panel.replaceChildren();
  for (const item of all('#groups button')) pressed(item,item.textContent===group);
  for (const spec of family().fields.filter(f=>f.group===group)) {
    const {key,label,min,max,step,unit,value}=spec;
    const container=document.createElement('div');
    container.className='field';
    const attrs='min="'+min+'" max="'+max+'" step="'+step+'"';
    const dropdown=key==='term_up' || key==='hood_count';
    const control=key==='hood_count'
      ? '<select id="value-hood_count"><option value="0">不选配</option><option value="1">显示护罩</option></select>'
      : key==='term_up'
      ? '<select id="value-term_up"><option value="1">上方</option><option value="-1">下方</option></select>'
      : '<div class="value"><input id="value-'+key+'" type="number" inputmode="decimal" '+attrs+'><span>'+unit+'</span></div>';
    container.innerHTML='<div class="row"><label for="value-'+key+'">'+label+'</label>'+control+'</div>';
    const input=container.querySelector('input,select');
    input.setAttribute('aria-label',label);
    input.value=draft[key];
    const ref=family().refKeys?.includes(key);
    if (!ref || spec.formula) {
      const tag=document.createElement('small');
      tag.className='approx';
      tag.textContent=spec.formula?'推算':'示意';
      if (spec.formula) tag.title='按手册标注 '+spec.formula+' = '+value+' mm';
      container.querySelector('label').append(tag);
    }
    input.title=(spec.formula?'按手册推算 '+spec.formula+' = ':ref?'手册值 ':'示意值 ')+value+' '+unit+'　范围 '+min+'–'+max;
    input.oninput=()=>editParams({[key]:dropdown ? Number(input.value) : input.valueAsNumber},key,input);
    input.onchange=endEdit;
    input.onblur=endEdit;
    input.onkeydown=e=>{
      if (e.key==='Enter') {e.preventDefault();input.blur();}
      if (e.key==='Escape') {e.preventDefault();revertDraft();input.blur();}
    };
    if (!dropdown) {
      const slider=document.createElement('input');
      Object.assign(slider,{type:'range',min,max,step,value:draft[key]});
      slider.setAttribute('aria-label',label+'滑块');
      slider.oninput=()=>editParams({[key]:slider.valueAsNumber},key,slider);
      slider.onchange=endEdit;
      slider.onblur=endEdit;
      container.append(slider);
    }
    panel.append(container);
  }
  if (group==='端子' && family().series==='LC') {
    const tip=document.createElement('p');
    tip.className='field-tip';
    tip.textContent='在模型正面拖动端子可调节位置。径向半径设为 0 时，随穿芯孔径自动调整。';
    panel.append(tip);
  }
  panel.scrollTop=0;
  syncFields();
}

function display(next,tab='选型',reset=true) {
  drafts.set(state.id,state);
  state=next;
  draft=state.params;
  group=tab;
  $('model-id').textContent=state.id;
  $('model-type').textContent=family().description;
  for (const btn of all('[data-scheme]')) pressed(btn,btn.dataset.scheme===state.scheme);
  markCatalog(family());
  if ($('reference').lastChild?.nodeType===3) $('reference').lastChild.remove();
  $('reference').append(family().page?family().drawing+'  ·  P'+family().page:'旧版模板');
  if (!family().fields.some(f=>f.group===group)) group='选型';
  $('groups').replaceChildren();
  for (const title of new Set(family().fields.map(f=>f.group))) {
    const item=document.createElement('button');
    item.textContent=title;
    item.onclick=()=>{
      if (title===group) return;
      if (invalid) {revertDraft();notify('已还原无效输入');}
      group=title;
      makeFields();
    };
    $('groups').append(item);
  }
  checkForm();
  makeFields();
  refreshModel(reset);
  writeLink(state);
}

function load(next,tab='选型',reset=true) {
  endEdit();
  if (serialize(state)!==serialize(next)) snapshot();
  display(next,tab,reset);
}
function goHistory(from,to) {
  endEdit();
  if (invalid) return revertDraft();
  if (!from.length) return;
  to.push({state,group});
  const previous=from.pop();
  display(previous.state,previous.group,previous.state.id!==state.id);
}
$('undo').onclick=()=>goHistory(back,forward);
$('redo').onclick=()=>goHistory(forward,back);
$('reset').onclick=()=>load({...fresh(state.id),scheme:state.scheme},group,true);
$('reference').onclick=()=>reference(state);

const panel=assemblyPanel({
  get:()=>state,viewer,notify,
  save:edits=>{
    try {
      const parts=checkParts(edits);
      endEdit();
      const next={...state,parts};
      if (serialize(next)!==serialize(state)) snapshot();
      state=next;
      checkForm();
      refreshModel();
      writeLink(state);
      return true;
    } catch(error) {notify(error.message);return false;}
  },
});
function switchPanel(active) {
  if (invalid) return;
  endEdit();
  assembly=active;
  pressed($('parameters'),!active);
  pressed($('assemble'),active);
  $('assembly').hidden=!active;
  $('fields').hidden=active;
  $('groups').hidden=active;
  $('rating-button').hidden=active;
  panel.draw();
}
$('assemble').onclick=()=>switchPanel(true);
$('parameters').onclick=()=>switchPanel(false);
function openDraft(id) {
  if(id===state.id) return;
  load(drafts.get(id)||{...fresh(id),scheme:state.scheme});
}
const markCatalog=initCatalog(viewer,openDraft,()=>state);
for (const btn of all('[data-scheme]')) {
  btn.onclick=()=>{
    if (invalid || state.scheme===btn.dataset.scheme) return;
    endEdit();
    snapshot();
    state={...state,scheme:btn.dataset.scheme};
    for (const option of all('[data-scheme]')) pressed(option,btn===option);
    checkForm();
    refreshModel();
    writeLink(state);
  };
}

function closeMenus() {
  for (const panel of all('.menu')) {
    panel.hidden=true;
    panel.previousElementSibling.setAttribute('aria-expanded','false');
  }
}
for (const button of [$('export'),$('view')]) {
  button.onclick=e=>{
    e.stopPropagation();
    const menu=button.nextElementSibling;
    const open=menu.hidden;
    closeMenus();
    menu.hidden=!open;
    button.setAttribute('aria-expanded',String(open));
  };
}
document.addEventListener('click',closeMenus);
document.addEventListener('keydown',e=>{
  if ($('modal').open) return;
  if (e.key==='Escape') {
    closeMenus();
    if (document.body.classList.contains('expanded')) $('expand').click();
  }
  if (workspace!=='design'||e.target.matches('input[type=number],select')) return;
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase()==='z') {
    e.preventDefault();
    $(e.shiftKey ? 'redo' : 'undo').click();
  }
});
for (const btn of all('[data-view]')) btn.onclick=()=>{
  viewer.fit(btn.dataset.view);
  setViewLabel(btn.dataset.view);
};
$('fit').onclick=()=>{viewer.fit('iso');setViewLabel('iso');};
function toggle(id,fn) {
  $(id).onclick=()=>{
    const on=$(id).getAttribute('aria-pressed')!=='true';
    pressed($(id),on);
    fn(on);
  };
}
toggle('wire',viewer.setWire);
toggle('dim',viewer.annotate);
toggle('expand',on=>{
  document.body.classList.toggle('expanded',on);
  $('expand').innerHTML=icon(on?'collapse':'expand');
  $('expand').title=on?'退出展开视图':'展开视图';
  $('expand').setAttribute('aria-label',$('expand').title);
});

$('about').onclick=()=>{
  const body=showDialog('尺寸与估重说明',
    '<p></p><p>包络尺寸包含底板、接线盒和端子等外伸结构。体积按简化几何估算，估重按假定密度 3.5 g/cm³ 换算。两项均为估算，手册未提供这些数值。增删零件后暂停估算。</p>'+
    '<p>以上数据用于选型参考。STL 按毫米导出装配体网格，未做实体合并。生产前请按正式图纸复核。</p>');
  const report=metrics(state.id,state.params);
  const volume=$('weight').textContent==='—'?'自定义零件与选配件未纳入估算。':'估算体积 '+report.volume.toFixed(1)+' cm³。';
  body.querySelector('p').textContent='模型最低点距基准面 '+format(bottom)+' mm。'+volume;
};

function previewDrawing() {
  if (invalid) return;
  if (frame) refreshModel();
  const sheet=drawingSvg(viewer.model(),state);
  const body=showDialog(state.id+' · 三视图','<div class="sheet">'+sheet+'</div><div class="actions"><button id="print-sheet">打印 / 保存 PDF</button><button class="primary" id="save-sheet">下载 SVG</button></div>');
  body.querySelector('#print-sheet').onclick=()=>window.print();
  body.querySelector('#save-sheet').onclick=()=>document.querySelector('[data-export="svg"]').click();
}
$('drawing').onclick=previewDrawing;

for (const btn of all('[data-export]')) btn.onclick=async()=>{
  if (invalid) return;
  const type=btn.dataset.export;
  const name=state.id.replaceAll('/','-')+'.'+type;
  try {
    if (frame) refreshModel();
    const data=type==='json' ? new Blob([serialize(state)],{type:'application/json'})
      : type==='csv' ? new Blob([csvParts(viewer.model())],{type:'text/csv;charset=utf-8'})
      : type==='svg' ? new Blob([drawingSvg(viewer.model(),state)],{type:'image/svg+xml'})
      : type==='stl' ? viewer.stl() : await viewer.screenshot();
    const link=document.createElement('a');
    link.download=name;
    link.href=URL.createObjectURL(data);
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  } catch {notify('导出失败，请重试或先导出参数备份');}
};

initLibrary({get:()=>state,load,notify});
const start=new URLSearchParams(location.search).get('view') || document.body.dataset.start;
const links=all('[data-workspace]');
let selection,sim,lab,anatomy,gateway;
const trialId='LSY18-10/150';
function setRating(r){
  const next={...state};
  if(r)next.rating=canonicalRating(state.id,r);
  else delete next.rating;
  load(next,group,false);
}
function configureRating(preferred){
  const body=showDialog(state.id+' · 电气参数','');
  chooseRating(body,state,r=>{
    $('modal').close();
    setRating(r);
    if(workspace==='lab')lab.enter(state);
    if(workspace==='anatomy')anatomy.enter(state);
  },workspace==='design'?()=>switchWorkspace('lab',2):null,typeof preferred==='string'?preferred:'');
}
$('rating-button').onclick=configureRating;
$('product-guide').onclick=()=>{
  if(invalid)return notify('请先修正无效输入，或点击还原');
  openProductGuide({onSeries:(id,model)=>{switchWorkspace('select');selection.series(id,model);}});
};
function openModel(id,preferred){
  if(invalid)revertDraft();
  switchWorkspace('design');
  if(assembly)switchPanel(false);
  openDraft(id);
  if(preferred)configureRating(preferred);
}
function switchWorkspace(next,lesson,value){
  if(!links.some(b=>b.dataset.workspace===next))next='design';
  if(invalid && next!=='design'){
    notify('请先修正无效输入，或点击还原');
    return;
  }
  endEdit();
  closeMenus();
  if(document.body.classList.contains('expanded'))$('expand').click();
  if(workspace==='sim')sim?.leave();
  if(workspace==='select')selection?.leave();
  if(workspace==='lab')lab?.leave();
  if(workspace==='anatomy')anatomy?.leave();
  if(workspace==='gateway')gateway?.leave();
  for(const b of links){
    const key=b.dataset.workspace;
    $(key+'-page').hidden=key!==next;
    if(key===next)b.setAttribute('aria-current','page');
    else b.removeAttribute('aria-current');
  }
  workspace=next;
  document.body.dataset.workspace=next;
  historyButtons.hidden=next!=='design';
  document.querySelector('body>header>nav').hidden=next!=='design';
  $('version-chip').hidden=next==='design';
  if(next==='select'){
    selection??=initSelection($('select-page'),{openModel,thumbnail:id=>viewer.thumbnail(id,defaults(id)),ratingsFor});
    selection.enter();
  }else if(next==='anatomy'){
    anatomy??=initAnatomy($('anatomy-page'),{configureRating,change:switchWorkspace});
    anatomy.enter(state,lesson);
  }else if(next==='gateway'){
    gateway??=initGateway($('gateway-page'));
    gateway.enter(lesson);
  }else if(next==='sim'){
    sim??=initSimulation($('sim-page'));
    sim.enter(state,state.rating || null);
  }else if(next==='lab'){
    lab??=initLab($('lab-page'),{configureRating,change:switchWorkspace,apply:r=>{
      setRating(r);notify('已把手册参数带入当前研发方案');
    }});
    lab.enter(state,lesson,value);
  }
  if(/^https?:$/.test(location.protocol)){
    const url=new URL(location.href);
    if(next!=='gateway')url.searchParams.delete('tour');
    if(next==='design')url.searchParams.delete('view');
    else url.searchParams.set('view',next);
    try {history.replaceState(history.state,'',url);} catch {}
  }
}
for(const b of links)b.onclick=()=>{if(b.dataset.workspace!==workspace)switchWorkspace(b.dataset.workspace);};
function fromLink() {
  try {return readLink() || fresh(['lab','sim','anatomy'].includes(start)?trialId:'LC6-10');}
  catch (error) {notify(error.message+'，已保留当前模型');return state;}
}
display(fromLink());
switchWorkspace(start==='products'?'select':start==='tour'?'gateway':start);
if(start==='products')$('product-guide').click();
window.addEventListener('hashchange',()=>{load(fromLink());switchWorkspace(workspace);});
