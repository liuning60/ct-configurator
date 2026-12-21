const TAU=2*Math.PI, rad=a=>a*TAU/360;
const tones=['#5cc2ff','#ffb969','#60dfc1'];
const [sky,gold,jade]=tones;
const fig=n=>Number(n.toFixed(3));
export function transform(amps,r){return amps*r.secondary/r.primary;}
export function phases(rms,angle,bPercent){
  return [0,-120,120].map((x,i)=>Math.SQRT2*rms*Math.sin(rad(angle+x))*(i===1?bPercent/100:1));
}
export function sampleRms(hz,fs){
  const values=Array.from({length:fs},(_,k)=>Math.sin(TAU*hz*k/fs)*Math.SQRT2);
  return Math.sqrt(values.reduce((s,x)=>s+x*x,0)/values.length);
}
export function loadVA(amps,ohms){return amps*amps*ohms;}
const L=(x,y,u,v,c='#40566c',w=1,attr='')=>`<path d="M${x},${y}L${u},${v}" stroke="${c}" stroke-width="${w}" ${attr}/>`;
const txt=(x,y,s,c='#b2c6da',size=15,a='middle')=>`<text x="${x}" y="${y}" fill="${c}" font-size="${size}" text-anchor="${a}">${s}</text>`;
const point=(x,y,c,r=4)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
const trace=(d,c,w=3,attrs='')=>`<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${attrs}/>`;
function wave({lines,angle,dots,limit,labels=['0','5','10','15','20 ms'],cycles=1}) {
  let shape='',x=t=>66+505*t;
  const y=a=>119-79*a/limit;
  for(let i=0;i<=20;i++)shape+=L(x(i/20),30,x(i/20),208,i%5?'#203447':'#314960');
  for(let i=-2;i<=2;i++)shape+=L(66,y(limit*i/2),571,y(limit*i/2),i?'#293e52':'#5a778e');
  for(let i=0;i<5;i++)shape+=txt(x(i/4),233,labels[i]);
  for(let i=-1;i<=1;i++)shape+=txt(54,y(i*limit)+5,fig(i*limit),'#9fb8cd',14,'end');
  shape+=txt(15,20,'A','#9fb8cd',14);
  for(const [fn,color] of lines) {
    shape+=trace(Array.from({length:381},(_,i)=>`${i?'L':'M'}${x(i/380)},${y(fn(i/380*cycles*360))}`).join(' '),color,2.6);
  }
  if(angle!=null){
    const px=x(angle/360);
    shape+=L(px,23,px,208,'#deefff',1.4,'stroke-dasharray="4 4"')+txt(px,17,angle+'°','#f1f6fa',14);
    for(const [fn,color] of lines)shape+=point(px,y(fn(angle)),'#101c28',7)+point(px,y(fn(angle)),color,4.6);
  }
  if(dots){
    const pts=Array.from({length:1+Math.floor(dots*.04+1e-8)},(_,i)=>[x(i/dots/.04),y(lines[0][0](i*360*50/dots))]);
    shape+=trace('M'+pts.map(p=>p.join(',')).join('L'),gold,1.6,'stroke-dasharray="4 4"');
    for(const [a,b] of pts)shape+=point(a,b,gold,3.1);
  }
  return shape;
}
function ring(amps,r) {
  const ratio=r.primary/r.secondary;
  let s=`<defs>
    <linearGradient id="coil-m" x2=".3" y2="1"><stop stop-color="#a5c7df"/><stop offset=".4" stop-color="#466885"/><stop offset="1" stop-color="#1b334b"/></linearGradient>
    <linearGradient id="cable-m" x2="0" y2="1"><stop stop-color="#0a548f"/><stop offset=".36" stop-color="#69c8fb"/><stop offset="1" stop-color="#095586"/></linearGradient>
    <linearGradient id="cu-m" x2=".25" y2="1"><stop stop-color="#ad5127"/><stop offset=".46" stop-color="#ffcd84"/><stop offset="1" stop-color="#cb6935"/></linearGradient>
  </defs>`;
  for(let i=24;i>=0;i-=2)s+=`<ellipse cx="${268+i}" cy="${119-i*.42}" rx="65" ry="83" stroke="${i?'#344c67':'url(#coil-m)'}" stroke-width="33" fill="none"/>`;
  s+=trace('M51 163L426 80','url(#cable-m)',22,'style="stroke-linecap:round"');
  s+=trace('M54 161L426 78',sky,2,'stroke-dasharray="6 9"');
  s+=trace('M268 36 A65 83 0 0 1 268 202','url(#coil-m)',33);
  s+=trace('M304 45 Q354 100 307 192','#d5edff',1.4,'opacity=".35"');
  for(let i=-8;i<=8;i++){
    const a=i*.129,dx=Math.cos(a),dy=Math.sin(a);
    const d=`M${268+43*dx} ${119+63*dy}q-3 -5 8 -3l${37*dx} ${39*dy-7}q6 -1 9 5`;
    s+=trace(d,'#643b29',7.7)+trace(d,'url(#cu-m)',5.7);
  }
  s+=trace('M318 37H487V87 M316 195H487V151',gold,3);
  s+=`<rect x="439" y="87" width="96" height="64" rx="10" fill="#2f2b28" stroke="${gold}"/>`+txt(487,114,fig(transform(amps,r))+' A',gold,19)+txt(487,136,'二次侧','#f2d1ad',14);
  s+=txt(100,102,'一次导体',sky,15)+txt(100,129,amps+' A',sky,22);
  s+=txt(260,239,'铁芯与绕组 · 匝数示意','#afc3d4',15)+txt(487,221,fig(ratio)+' 倍',gold,16);
  return s;
}
function circuit(u,res){
  const amps=u/res;
  return trace('M105 90V47H273 M384 47H500V200H105V150','#689ec6',4)+
   (amps>0?trace('M105 90V47H273 M384 47H500V200H105V150',sky,3,
     'stroke-dasharray="10 16" class="lab-flow" style="--period:'+Math.max(.13,.82/amps)+'s"'):'')+
   L(72,90,138,90,sky,5)+L(86,104,124,104,sky,4)+L(105,104,105,133,sky,4)+L(72,133,138,133,sky,5)+L(86,149,124,149,sky,4)+
   txt(58,92,'+',sky,20)+txt(58,153,'−',sky,21)+txt(162,126,u+' V',sky,21)+
   trace('M273 47l9 -16 18 32 18 -32 18 32 18 -32 18 32 12 -16',gold,4)+txt(329,97,res+' Ω',gold,20)+
   txt(329,149,fig(amps)+' A',jade,28)+txt(329,173,'回路电流',jade,14)+
   (u>0?trace('M175 38L193 47 175 56 M508 104L500 122 492 104 M400 192L382 200 400 208',jade,3):'')+
   txt(304,236,'理想直流回路 · 箭头为约定电流方向');
}
function burden(r,z) {
  const val=loadVA(r.secondary,z),max=Math.max(val,r.va)*1.1,mark=r.va/max*490+57;
  const color=val>r.va+1e-8?'#ff997f':jade;
  return txt(58,41,'按额定二次电流计算',sky,16,'start')+txt(548,41,r.secondary+' A','#e8f6ff',18,'end')+
    `<rect x="57" y="97" width="490" height="43" rx="5" fill="#24384c"/><rect x="57" y="97" width="${490*val/max}" height="43" rx="5" fill="${color}"/>`+
    L(mark,80,mark,156,gold,2.5)+txt(Math.min(486,Math.max(110,mark)),71,'额定 '+r.va+' VA',gold,16)+
    txt(57,187,'计算负荷  '+fig(val)+' VA',color,20,'start')+txt(545,187,fig(val/r.va*100)+'%','#e5eefc',19,'end')+
    txt(302,230,'只比较额定上限，准确级还取决于规定的负荷范围等条件。','#a7c1d9',14);
}
function pipeline(p,online) {
  const comps=[['采集仪表',p+' A'],['ESP32','数据帧'],['消息服务','MQTT'],['网页',online?p+' A':'离线']];
  let s='';
  for(let i=0;i<4;i++){
    const x=78+149*i,c=i===3&&!online?'#ff997f':tones[i%3];
    s+=`<rect x="${x-54}" y="61" width="108" height="104" rx="12" fill="${c}" fill-opacity=".07" stroke="${c}"/>`;
    if(i===0)s+=trace('M40 99Q59 59 78 99T116 99',c,3);
    if(i===1){
      s+=`<rect x="200" y="79" width="54" height="34" rx="4" fill="none" stroke="${c}" stroke-width="2"/>`;
      for(let k=0;k<5;k++)s+=L(205+k*11,74,205+k*11,79,c,2)+L(205+k*11,113,205+k*11,118,c,2);
      s+=txt(x,101,'MCU',c);
    }
    if(i===2)for(let j=0;j<3;j++)s+=`<rect x="${x-29}" y="${76+j*15}" width="58" height="11" rx="2" fill="none" stroke="${c}"/>`+point(x-20,81+j*15,c,2);
    if(i===3)s+=`<rect x="${x-30}" y="77" width="60" height="34" rx="4" fill="none" stroke="${c}" stroke-width="2"/>`+trace('M506 118H543 M525 113V118',c,2)+trace('M502 95L512 95 518 84 528 105 535 94 547 94',c,2);
    s+=txt(x,146,comps[i][0],'#eef6ff',17)+txt(x,196,comps[i][1],c,17);
    if(i<3){
      const k=x+74;
      s+=!online&&i===1?trace('M293 105L310 122M310 105L293 122','#ff997f',3):trace('M'+(k-12)+' 113h24m-7 -6l7 6 -7 6','#afc3d9',2);
    }
  }
  return s;
}
const ctl=(key,label,min,max,step,value,unit)=>({key,label,min,max,step,value,unit});
const angle=ctl('deg','观察时刻',0,360,5,45,'°');
const osc=(a,deg)=>Math.SQRT2*a*Math.sin(rad(deg));
export const lessons=[
  {
    name:'电压、电流与电阻',tag:'直流电路',title:'同样的电压，电阻加倍会怎样？',
    intro:'电压 U 表示每单位电荷在两点间的电势能差，电流 I 是单位时间内通过截面的电荷量。理想电阻 R 越大，电流越小。功率 P 表示每秒转换的能量。',
    task:'保持 6 V，把电阻从 3 Ω 调到 6 Ω。观察电流和功率。',
    controls:()=>[ctl('u','电压',0,12,.5,6,'V'),ctl('r','电阻',1,12,1,3,'Ω')],
    run:({u,r})=>[circuit(u,r),[['电压',u,'V'],['电流',u/r,'A'],['功率',u*u/r,'W']],`const I = ${u} / ${r}  // ${fig(u/r)} A\nconst P = ${u} * I  // ${fig(u*u/r)} W`],
    ask:['电压保持不变，电阻加倍，电流会怎样？',['变为一半','变为两倍','不变'],0,'I = U / R，分母加倍，电流减半。']
  },
  {
    name:'交流与有效值',tag:'正弦波',title:'电流每秒换向，为什么仪表不显示零？',
    intro:'50 Hz 表示每秒 50 个周期，每个周期 20 ms。正弦电流一周期的平均值为零，平方后取平均、再开方得到有效值 RMS。它对应相同电阻发热效果的直流电流。',
    task:'把观察时刻调到 90° 和 270°。瞬时值正负相反，有效值保持不变。',
    controls:()=>[ctl('a','有效值',1,20,1,10,'A'),angle],
    run:({a,deg})=>[wave({lines:[[t=>osc(a,t),sky]],angle:deg,limit:30}),[['有效值',a,'A'],['峰值',a*Math.SQRT2,'A'],['瞬时值',osc(a,deg),'A']],`const peak = ${a} * Math.SQRT2\nconst i = peak * Math.sin(${deg} * Math.PI / 180)`],
    ask:['正弦电流的有效值为 10 A，峰值约是多少？',['7.07 A','10 A','14.14 A'],2,'正弦波的峰值是有效值的 √2 倍。该关系不直接适用于其他波形。']
  },
  {
    name:'穿芯与电流变比',tag:'变比',title:'一根导体穿过铁芯，仪表怎么读出电流？',
    intro:'穿过铁芯的导体相当于一次绕组。交变电流产生变化的磁通，二次绕组感应出电压，在闭合的测量回路中形成电流。这里看理想稳态下的有效值。',
    task:'先猜一猜，把一次电流从额定值的 50% 降到 40%，仪表会读到多少？拖动滑块验证，再换一个变比试试。',
    controls:r=>[ctl('pct','一次侧额定电流占比',0,100,1,50,'%')],
    run:({pct},r)=>{
      const amps=fig(r.primary*pct/100);
      return [ring(amps,r),[['一次电流',amps,'A'],['变比系数',r.primary/r.secondary,'倍'],['二次电流',transform(amps,r),'A']],`const k = ${r.primary} / ${r.secondary}\nconst secondary = ${amps} / k  // ${fig(transform(amps,r))} A`];
    },
    ask:['200/5 A 的互感器，一次电流 80 A 时，理想二次电流是多少？',['2 A','5 A','16 A'],0,'变比系数是 200 ÷ 5 = 40。一次电流除以 40，得到 2 A。']
  },
  {
    name:'负荷与准确级',tag:'铭牌参数',title:'额定负荷 2.5 VA，到底限制了什么？',
    intro:'这里的负荷是仪表、导线等在二次回路中形成的负担。简化为纯电阻时，用额定二次电流的平方乘总电阻计算。VA 是视在功率单位，不能当作给 ESP32 供电的额度。',
    task:'拖动等效电阻，让负荷越过金色标线。超过额定值时，不能再据此假定满足原准确级。',
    controls:r=>{const z=r.va/(r.secondary*r.secondary);return [ctl('z','等效总电阻',0,fig(2*z),z/100,0.8*z,'Ω')];},
    run:({z},r)=>[burden(r,z),[['额定二次',r.secondary,'A'],['额定负荷',r.va,'VA'],['计算负荷',loadVA(r.secondary,z),'VA']],`const VA = ${r.secondary} ** 2 * ${Number(z.toFixed(6))}\nconst over = VA > ${r.va} + 1e-8  // ${loadVA(r.secondary,z)>r.va+1e-8}`],
    ask:['同一纯电阻负荷下，二次电流从 1 A 升到 5 A，负荷变为几倍？',['5 倍','25 倍','不变'],1,'S = I²R，所以电流变为 5 倍，负荷变为 25 倍。']
  },
  {
    name:'三相与相位差',tag:'三相电流',title:'三相电流为何能在同一时刻相加为零？',
    intro:'理想平衡三相的幅度相等，相位依次相差 120°。下图按 A、B、C 相序绘制。调低 B 相可以观察瞬时和的变化，实际回路还受接线方式约束。',
    task:'把 B 相调到 100%，拖动观察时刻。再将 B 相改为 60%，比较三相瞬时和。',
    controls:()=>[ctl('b','B 相幅度',0,150,5,100,'%'),angle],
    run:({b,deg})=>{
      const abc=phases(100,deg,b);
      return [wave({lines:tones.map((c,i)=>[t=>phases(100,t,b)[i],c]),angle:deg,limit:Math.max(150,Math.ceil(b*1.45))}),abc.map((v,i)=>['ABC'[i]+' 相瞬时值',v,'A']),`const [a, b, c] = [${abc.map(fig).join(', ')}]\n// 未舍入的瞬时和 ≈ ${fig(abc.reduce((s,v)=>s+v,0))} A`];
    },
    ask:['三相平衡时，每相有效值 100 A，三相瞬时电流的代数和是多少？',['300 A','100 A','0 A'],2,'同一时刻的三个带符号瞬时值相加为零。三个有效值不能直接这样相加。']
  },
  {
    name:'采样与混叠',tag:'数据采集',title:'明明有电流，采样结果为什么全是零？',
    intro:'蓝线是 50 Hz、1 A 有效值的理想正弦波，橙点是采样值。每次都恰好采在过零点时，程序会误以为完全没有信号。图示前 40 ms，计算使用整秒样本。',
    task:'依次试 100 Hz 和 1,000 Hz。实际采样还要考虑谐波、抗混叠滤波和校准。',
    controls:()=>[ctl('fs','每秒采样次数',50,1000,50,100,'Hz')],
    run:({fs})=>[wave({lines:[[t=>osc(1,t),sky]],cycles:2,dots:fs,limit:1.5,labels:['0','10','20','30','40 ms']}),[['每周期采样',fs/50,'点'],['真实有效值',1,'A'],['样本有效值',sampleRms(50,fs),'A']],`const sum = samples.reduce((s,x) => s+x*x, 0)\nconst rms = Math.sqrt(sum / samples.length)`],
    ask:['50 Hz 波形每周期要采 20 个点，采样率是多少？',['100 Hz','1,000 Hz','20 Hz'],1,'每秒 50 个周期，每周期 20 个点，合计 1,000 点。']
  },
  {
    name:'从仪表到物联网',tag:'数据通信',title:'网页上没有新数据，是停电还是断网？',
    intro:'设想合适的隔离采集仪表已完成测量，ESP32 读取数字结果，用 MQTT 发布消息，网页经过服务端取得数据。这里仅在浏览器内模拟，不会访问真实设备。',
    task:'把消息间隔增大到超过 5 秒。这个演示用超时判断离线，离线和实时零电流是两种状态。',
    controls:()=>[ctl('a','上次读数',0,200,1,100,'A'),ctl('age','距上次消息',0,12,1,1,'秒')],
    run:({a,age})=>[pipeline(a,age<=5),[['最后读数',a,'A'],['消息年龄',age,'秒'],['实时值',age<=5?a:'未知',age<=5?'A':'']],`const stale = ${age} > 5\nconst current = stale ? null : ${a}`],
    ask:['设备离线时，程序怎样处理实时读数？',['写入 0','继续当作实时值','标记未知并保留时间'],2,'断线时可以展示最后一次观测值及时间，同时标明失效，避免误判。']
  }
];
