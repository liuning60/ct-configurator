import { defaults, validate, metrics } from './families.js';
import { checkParts } from './parts.js';
import { canonicalRating, ratingText, projectChanges, standardPlan } from './engineering.js';

const prefix = 'ct-design:plan:v1:';
const $ = id => document.getElementById(id);

// Copy only known fields. Names, timestamps and unrelated URL parameters are private.
function checked(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('方案格式不正确');
  const { version = 1, id, scheme = 'engineering' } = value;
  let params=value.params;
  if (version !== 1) throw new Error('不支持此方案版本');
  if (scheme !== 'engineering' && scheme !== 'product') throw new Error('无法识别材质配色');
  if (id==='LC6-10' && params && !('rise' in Object(params))) params={rise:8,...params};
  if (id==='LC3-10' && params && !('term_stud_sp' in Object(params))) params={term_stud_sp:13,...params};
  const { errors } = validate(id, params);
  if (errors.length) throw new Error(errors[0]);
  const parts=checkParts(value.parts);
  const rating=value.rating===undefined ? {} : {rating:canonicalRating(id,value.rating)};
  return { id, params: { ...params }, scheme, ...rating, ...(parts.length?{parts}:{}) };
}

export function serialize(state) {
  return JSON.stringify({ version: 1, ...checked(state) }, null, 2);
}

export function readLink() {
  const hash = location.hash.slice(1);
  if (!hash) return null;
  if (hash.length > 16384) throw new Error('方案链接过长');
  const pairs = new URLSearchParams(hash);
  const id = pairs.get('id');
  const params = defaults(id);
  const seen = new Set();
  for (const [key, value] of pairs) {
    if (seen.has(key)) throw new Error('方案链接包含重复参数');
    seen.add(key);
    if (key === 'id' || key === 'scheme' || key==='parts' || key==='rating') continue;
    if (value.length>15 || !Object.prototype.hasOwnProperty.call(params, key) || !/^-?\d+(?:\.\d+)?$/.test(value)) {
      throw new Error('方案链接包含无效参数');
    }
    params[key] = Number(value);
  }
  let parts;
  if (pairs.has('parts')) {
    try { parts=JSON.parse(pairs.get('parts')); } catch { throw new Error('装配链接格式不正确'); }
  }
  let rating;
  if(pairs.has('rating')){
    try {rating=JSON.parse(pairs.get('rating'));} catch {throw new Error('电气参数链接格式不正确');}
  }
  return checked({ id, params, scheme: pairs.get('scheme') ?? 'engineering', parts, rating });
}

export function writeLink(state) {
  const { id, params, scheme, parts, rating } = checked(state);
  const original = defaults(id);
  const pairs = new URLSearchParams({ id });
  for (const key of Object.keys(original)) {
    if (params[key] !== original[key]) pairs.set(key, String(params[key]));
  }
  if (scheme !== 'engineering') pairs.set('scheme', scheme);
  if (parts?.length) pairs.set('parts',JSON.stringify(parts));
  if (rating) pairs.set('rating',JSON.stringify(rating));
  const hash = '#' + pairs.toString().replace(/%2F/g, '/');
  if (location.hash !== hash) {
    // Some browsers disallow history changes on local files and embedded previews.
    try { history.replaceState(history.state, '', hash); } catch { /* Still allow copying the fragment. */ }
  }
  return /^https?:$/.test(location.protocol) ? location.origin + location.pathname + hash : hash;
}

// Only static, application-authored markup belongs here. Insert user text via textContent/value.
export function showDialog(title, html) {
  const dialog = $('modal');
  $('dialog-title').textContent = title;
  $('dialog-body').innerHTML = html;
  dialog.scrollTop = 0;
  if (!dialog.open) dialog.showModal();
  return $('dialog-body');
}

function message(body, text) {
  const note = document.createElement('p');
  note.setAttribute('role', 'alert');
  note.textContent = text;
  body.append(note);
}

function button(label, handler) {
  const el = document.createElement('button');
  el.type = 'button';
  el.textContent = label;
  el.addEventListener('click', handler);
  return el;
}

export function initLibrary({ get, load, notify }) {
  const dialog = $('modal');
  const picker = $('import');
  dialog.append(picker);
  $('close').onclick = () => dialog.close();
  dialog.addEventListener('click', e => {
    if (e.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close();
  });

  $('save').onclick = () => {
    let plan;
    try { plan = checked(get()); } catch (err) { return notify(err.message); }
    const body = showDialog('保存方案', `
      <form>
        <label for="plan-name">方案名称</label>
        <input id="plan-name" maxlength="48" required autocomplete="off">
        <p>方案保存在当前浏览器。跨设备使用时，请导出 JSON 文件或复制分享链接。</p>
        <div class="actions"><button type="button">取消</button><button class="primary">保存</button></div>
      </form>`);
    const input = $('plan-name');
    input.value = plan.id + ' · ' + metrics(plan.id, plan.params).opening + ' mm';
    input.focus();
    input.select();
    input.oninput = () => input.setCustomValidity('');
    body.querySelector('[type="button"]').onclick = () => dialog.close();
    body.querySelector('form').onsubmit = e => {
      e.preventDefault();
      const name = input.value.trim();
      if (!name) {
        input.setCustomValidity('请输入方案名称');
        input.reportValidity();
        return;
      }
      try {
        // An independent key per snapshot preserves same-name revisions and saves made in other tabs.
        const key = prefix + crypto.getRandomValues(new Uint32Array(4)).join('-');
        localStorage.setItem(key, JSON.stringify({ name, savedAt: Date.now(), plan }));
      } catch {
        if (!body.querySelector('[role="alert"]')) message(body, '本地存储不可用或已满，请通过导出 JSON 备份。');
        return;
      }
      dialog.close();
      notify('已保存到我的方案');
    };
  };

  function confirmDelete(record) {
    const body = showDialog('删除方案', `
      <p></p><p>删除后无法恢复，当前工作区不受影响。</p>
      <div class="actions"><button>取消</button><button class="primary">确认删除</button></div>`);
    body.querySelector('p').textContent = '确定删除“' + record.name + '”吗？';
    const cancel = body.querySelector('button');
    cancel.onclick = openLibrary;
    cancel.focus();
    body.querySelector('.primary').onclick = () => {
      try { localStorage.removeItem(record.key); }
      catch { message(body, '无法访问本地存储，方案未删除。'); return; }
      openLibrary();
    };
  }

  function compare(plan,name) {
    const body=showDialog('方案对比','<p></p><table class="reference-table revisions"><thead><tr><th>项目</th><th>所选版本</th><th>当前工作区</th></tr></thead><tbody></tbody></table><div class="actions"></div>');
    const changes=projectChanges(plan,get());
    body.querySelector('p').textContent=name+' · '+(changes.length?changes.length+' 项差异':'与当前工作区一致');
    body.querySelector('table').hidden=!changes.length;
    for(const values of changes){
      const row=body.querySelector('tbody').insertRow();
      for(const val of values)row.insertCell().textContent=val;
    }
    body.querySelector('.actions').append(button('返回方案列表',openLibrary),button('载入所选版本',()=>{load(plan);dialog.close();}));
  }

  function openLibrary() {
    const body = showDialog('我的方案', `
      <p>保存在当前浏览器中。点选方案可载入工作区。</p>
      <div id="records"></div>
      <div class="actions"><button id="baseline">对比初始模板</button><button class="primary">导入 JSON</button></div>`);
    body.querySelector('#baseline').onclick=()=>compare(standardPlan(get().id),'初始模板 '+get().id);
    body.querySelector('.primary').onclick = () => picker.click();
    const list = $('records');
    const records = [];
    let skipped = 0;
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key?.startsWith(prefix)) continue;
        try {
          const { name, savedAt, plan } = JSON.parse(localStorage.getItem(key));
          if (typeof name !== 'string' || !name.trim() || name.length > 48 || !Number.isSafeInteger(savedAt)) {
            throw new Error();
          }
          records.push({ key, name, savedAt, plan: checked(plan) });
        } catch { skipped++; }
      }
    } catch {
      message(list, '本地存储不可用，仍可导入 JSON 文件。');
      return;
    }
    if (skipped) message(list, '部分方案无法读取，原始记录已保留。');
    if (!records.length && !skipped) body.querySelector('p').textContent = '暂无保存的方案。可从工作区保存，或导入 JSON 文件。';
    for (const record of records.sort((a, b) => b.savedAt - a.savedAt)) {
      const row = document.createElement('div');
      row.className = 'record';
      const open = button(record.name, () => {
        load(checked(record.plan));
        dialog.close();
        notify('已载入方案');
      });
      const detail = document.createElement('small');
      detail.textContent = record.plan.id + ' · ' + new Date(record.savedAt).toLocaleString('zh-CN', {
        year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
      });
      if(record.plan.rating)detail.textContent+=' · '+ratingText(record.plan.rating);
      open.append(detail);
      const diff=button('对比',()=>compare(record.plan,record.name));
      const remove = button('删除', () => confirmDelete(record));
      remove.setAttribute('aria-label', '删除方案 ' + record.name);
      row.append(open,diff,remove);
      list.append(row);
    }
  }

  $('library').onclick = openLibrary;
  picker.onchange = async () => {
    const file = picker.files?.[0];
    if (!file) return;
    picker.value = '';
    const list = $('records');
    if (!list) return;
    list.querySelector('[data-import-error]')?.remove();
    try {
      if (file.size > 64 * 1024) throw new Error('方案文件不能超过 64 KB');
      const raw = await file.text();
      if (!dialog.open || !list.isConnected) return;
      const plan = checked(JSON.parse(raw.replace(/^\uFEFF/, '')));
      load(plan);
      dialog.close();
      notify('已导入方案，可点击“保存方案”保留');
    } catch (err) {
      const alert = document.createElement('p');
      alert.setAttribute('role', 'alert');
      alert.dataset.importError = '';
      alert.textContent = err instanceof SyntaxError ? '文件不是有效的 JSON，请检查后重试。'
        : err instanceof DOMException ? '文件无法读取，请重新选择。' : err.message;
      list.prepend(alert);
      dialog.scrollTop = 0;
    }
  };

  $('share').onclick = async () => {
    let link;
    try { link = writeLink(get()); } catch (err) { return notify(err.message); }
    const local = link.startsWith('#');
    try {
      await navigator.clipboard.writeText(link);
      notify(local ? '已复制参数片段，请粘贴到设计台网址末尾' : '已复制分享链接');
    } catch {
      const body = showDialog(local ? '复制参数片段' : '复制分享链接', `
        <label for="share-text"></label>
        <input id="share-text" readonly>
        <div class="actions"><button class="primary">完成</button></div>`);
      body.querySelector('label').textContent = local
        ? '手动复制下方参数片段，粘贴到设计台网址末尾。' : '请手动复制下方链接。';
      const input = $('share-text');
      input.value = link;
      input.focus();
      input.select();
      body.querySelector('button').onclick = () => dialog.close();
    }
  };
}
