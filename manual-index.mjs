import { families, seriesNames } from './families.js';

const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const catalog=families.filter(f=>f.page && f.drawing);

export function manualIndex() {
  let direct=0, derived=0;
  const rows=catalog.map(f=>{
    const labels=[], formulae=[];
    for(const d of f.fields) {
      if (!f.refKeys.includes(d.key)) continue;
      if (d.formula) {
        derived++;
        formulae.push('<span class="formula">推算 · '+escape(d.label)+' '+escape(d.formula)+' = <b>'+d.value+'</b></span>');
      } else {
        direct++;
        const prefix=d.thread?'M':['D_in','D_out','mountD','footD'].includes(d.key)?'Ø':'';
        labels.push('<span>'+escape(d.label)+' <b>'+prefix+d.value+'</b></span>');
      }
    }
    const extra=f.summary?'<small>规格表 P'+f.summary+'</small>':'';
    return '<tr data-series="'+f.series+'"><td><a href="./index.html#id='+f.id+'&amp;scheme=product" target="_blank" rel="noopener">'+f.id+' ↗</a><small>'+f.drawing+'</small></td>'+
      '<td>P'+f.page+'<small>PDF '+(f.page+9)+'</small>'+extra+'</td><td><div>'+labels.join('')+'</div>'+formulae.join('')+
      '</td><td>'+escape(f.note)+'</td></tr>';
  });
  const tabs=['LC','LK','LSY'].map(k=>'<option value="'+k+'">'+k+' '+seriesNames[k]+' · '+catalog.filter(f=>f.series===k).length+'</option>');
  return `<!doctype html>
<html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>河北中开明泰电力科技有限公司 · 互感器尺寸核对表</title>
<link rel="icon" href="brand-mark.svg">
<style>
*{box-sizing:border-box}body{margin:0;background:#f2f6fa;color:#213650;font:14px/1.65 -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft Yahei",sans-serif}
main{max-width:1440px;margin:auto;padding:32px 4vw 60px}header{border-top:4px solid #246fc2}
h1{font-size:clamp(22px,3vw,31px);letter-spacing:.02em;line-height:1.3;margin:12px 0}
p{max-width:82ch;margin:8px 0;color:#53697b}header>b{display:block;margin-top:17px;color:#1c63a4}
nav{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:24px 0 12px}
input,select,button{color:inherit;border:1px solid #bccad7;border-radius:6px;background:white;font:inherit;padding:7px 12px;min-width:0}
button{margin-left:auto;cursor:pointer}input{width:320px;max-width:100%}a{color:#145d9f;font-weight:650;text-decoration:none}a:hover{text-decoration:underline}
section{background:white;border:1px solid #dce5ec;border-radius:8px;overflow-x:auto}
table{border-collapse:collapse;width:100%;min-width:860px;text-align:left;font-variant-numeric:tabular-nums}
th,td{padding:15px 16px;vertical-align:top;border-bottom:1px solid #e0e7ef}
th{background:#193652;color:#fff;font-weight:500}td:first-child,td:nth-child(2){white-space:nowrap}
td:last-child{width:31%;font-size:13px;color:#53697b}small{display:block;color:#5a7086;font-size:12px}
td div{display:flex;gap:2px 17px;flex-wrap:wrap}td span{white-space:nowrap}td b{font-weight:650;color:#143b62}
tr:hover td{background:#f7fbff}.formula{display:block;margin-top:4px;color:#875018;font-size:13px}
footer{color:#52677b;margin-top:15px}#empty{padding:0 14px}
@media print{@page{size:A4 landscape;margin:10mm}body{font-size:10px;background:white}main{padding:0}
nav{display:none}section{overflow:visible;border:none}th,td{padding:6px 8px}
table{min-width:0}td:last-child,small,.formula{font-size:10px}tr{break-inside:avoid}
th{color:#1b3a56;background:#edf4fa}h1{font-size:22px}a{color:inherit}}
</style>
<main>
<header><b><img style="vertical-align:middle;margin-right:10px" alt="中开明泰" width="30" height="31" src="brand-mark.svg">河北中开明泰电力科技有限公司</b>
<h1>互感器尺寸核对表</h1>
<p>${catalog.length} 款型号 · ${direct} 项手册标注 · ${derived} 项按标注推算。尺寸单位为 mm，Ø 表示直径，M 表示螺纹公称直径。</p>
<p>点击型号打开对应的三维模型。P 为手册印刷页码，PDF 为阅读器页码。表中只列已录入的手册尺寸和推算值，未标尺寸的示意零件不参与核对。</p></header>
<nav><select aria-label="筛选系列" id="series"><option value="">全部系列</option>${tabs.join('')}</select>
<input id="search" type="search" placeholder="搜索型号、图号或尺寸，如 Ø83" aria-label="搜索核对表">
<output id="count" aria-live="polite">${catalog.length} 款</output><button onclick="window.print()">打印 / 保存 PDF</button></nav>
<section><table><thead><tr><th>型号与图号</th><th>来源页</th><th>手册尺寸与推算依据</th><th>取值说明</th></tr></thead><tbody>${rows.join('\n')}</tbody></table>
<p id="empty" hidden>没有匹配的型号，请更换关键词或系列。</p></section>
<footer>此表与三维模板共用同一份参数。详图和规格表有差异时，请参照取值说明。选型和装配示意仅供沟通，生产前需复核正式图纸。</footer>
</main>
<script>
const byId=id=>document.getElementById(id);
const normalize=s=>s.toLowerCase().replace(/[φΦ⌀]/g,'ø').replace(/\\s/g,'');
function filter(){
  const key=normalize(byId('search').value),series=byId('series').value;
  let total=0;
  for(const row of document.querySelectorAll('tbody tr')){
    row.hidden=Boolean((series && series!==row.dataset.series)||!normalize(row.textContent).includes(key));
    if(!row.hidden) total++;
  }
  byId('count').textContent=total+' 款';byId('empty').hidden=Boolean(total);
}
byId('search').oninput=byId('series').onchange=filter;
</script></html>`;
}
