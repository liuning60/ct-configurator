import { families, defaults, validate, metrics } from './families.js';
import { createViewer } from './viewer.js';
import { initLibrary, serialize, readLink, writeLink, showDialog } from './library.js';
import { icon, decorate } from './icons.js';

const $ = id => document.getElementById(id);
const all = selector => [...document.querySelectorAll(selector)];
const pressed = (node,value) => node.setAttribute('aria-pressed',String(value));
const format = value => String(Math.round(value*100)/100);
const fresh = id => ({ id, params:defaults(id), scheme:'engineering' });
const family = () => families.find(f=>f.id===state.id);
const drafts = new Map();
const back = [], forward = [];
let state = fresh(families[0].id), draft = state.params;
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
  $('size').textContent=report.size.map(format).join(' × ');
  const {volume,weight,opening}=metrics(id,params);
  $('volume').textContent=volume.toFixed(1);
  $('weight').textContent=weight.toFixed(2);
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
  el.innerHTML=icon(el.className ? 'info' : 'check');
  const message=document.createElement('span');
  message.textContent=invalid ? errors[0] : warnings.length ? warnings.join('。') : '尺寸校验通过';
  el.append(message);
  if (invalid) {
    const revert=document.createElement('button');
    revert.className='revert';
    revert.textContent='还原';
    revert.onclick=revertDraft;
    el.append(revert);
  }
  for (const btn of [$('save'),$('share'),$('export'),...all('[data-scheme]')]) btn.disabled=invalid;
  $('undo').disabled=!invalid && !back.length;
  $('redo').disabled=invalid || !forward.length;
  $('edited').hidden=family().fields.every(f=>f.value===state.params[f.key]);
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
    const control=key==='term_up'
      ? '<select id="value-term_up"><option value="1">上方</option><option value="-1">下方</option></select>'
      : '<div class="value"><input id="value-'+key+'" type="number" inputmode="decimal" '+attrs+'><span>'+unit+'</span></div>';
    container.innerHTML='<div class="row"><label for="value-'+key+'">'+label+'</label>'+control+'</div>';
    const input=container.querySelector('input,select');
    input.setAttribute('aria-label',label);
    input.value=draft[key];
    input.title='图纸值 '+value+' '+unit+'　范围 '+min+'–'+max;
    input.oninput=()=>editParams({[key]:key==='term_up' ? Number(input.value) : input.valueAsNumber},key,input);
    input.onchange=endEdit;
    input.onblur=endEdit;
    input.onkeydown=e=>{
      if (e.key==='Enter') {e.preventDefault();input.blur();}
      if (e.key==='Escape') {e.preventDefault();revertDraft();input.blur();}
    };
    if (key!=='term_up') {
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
  if (group==='端子') {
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
  for (const btn of all('.template')) pressed(btn,btn.dataset.id===state.id);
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
$('reset').onclick=()=>load({...state,params:defaults(state.id)},group,true);

for (const f of families) {
  const btn=document.createElement('button');
  btn.className='template';
  btn.dataset.id=f.id;
  btn.title=f.description;
  const src=viewer.thumbnail(f.id,defaults(f.id));
  if (src) {
    const img=document.createElement('img');
    img.alt='';
    img.src=src;
    btn.append(img);
  }
  const name=document.createElement('span');
  name.textContent=f.name;
  btn.append(name);
  btn.onclick=()=>{
    if (f.id===state.id) return;
    load(drafts.get(f.id) || {...fresh(f.id),scheme:state.scheme});
  };
  $('models').append(btn);
}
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
  if (e.target.matches('input[type=number],select')) return;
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
    '<p></p><p>包络尺寸包含底板、接线盒和端子等外伸结构。体积沿用图纸的简化公式，估重按等效密度 3.5 g/cm³ 换算。</p>'+
    '<p>以上数据用于选型参考。STL 按毫米导出装配体网格，未做实体合并。生产前请按正式图纸复核。</p>');
  body.querySelector('p').textContent='模型最低点距基准面 '+format(bottom)+' mm。';
};

for (const btn of all('[data-export]')) btn.onclick=async()=>{
  if (invalid) return;
  const type=btn.dataset.export;
  const name=state.id.replaceAll('/','-')+'.'+type;
  try {
    if (frame) refreshModel();
    const data=type==='json' ? new Blob([serialize(state)],{type:'application/json'})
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
function fromLink() {
  try {return readLink() || fresh(families[0].id);}
  catch (error) {notify(error.message+'，已保留当前模型');return state;}
}
display(fromLink());
window.addEventListener('hashchange',()=>load(fromLink()));
