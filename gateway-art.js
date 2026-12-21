// Illustrations of devices, not dimensioned drawings or terminal maps.
const labels = {
  ct:'穿芯电流互感器与一次导体', meter:'三路电流测量仪表', rs485:'隔离式 RS-485 转换板',
  esp32:'ESP32-S3 双 USB 开发板', screen:'三路电流监控屏'
};
const phases=['#5ac7ff','#46debc','#ffc16b'];
const each=(n,draw)=>Array.from({length:n},(_,i)=>draw(i)).join('');
const rect=(x,y,w,h,r,c,line='none')=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}" stroke="${line}" stroke-width=".7"/>`;
const dot=(x,y,r,c)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
const path=(d,c)=>`<path d="${d}" fill="${c}" fill-rule="evenodd"/>`;
const line=(d,c,w=1)=>`<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
let serial=0;

export function hardwareArt(kind){
  if(!Object.hasOwn(labels,kind)) throw new RangeError('未知硬件类型');
  // Several identical CTs can share the same page. Keep paint servers local.
  const id='gw-art-'+(++serial)+'-';
  const fills=new Map();
  let body='';
  function blend(key,stops,x=0,y=1){
    const fill='url(#'+id+key+')';
    fills.set(fill,'<linearGradient id="'+id+key+'" x2="'+x+'" y2="'+y+'">'+
      stops.map((c,i)=>`<stop offset="${i/(stops.length-1)}" stop-color="${c}"/>`).join('')+'</linearGradient>');
    return fill;
  }
  const steel=blend('metal',['#a5bac8','#eef6fa','#b4c8d5','#92a7b5','#e3ecf3'],.9,.6);
  const dark=blend('case',['#526880','#26384c','#1a2838','#101923'],.45,1);
  const gold=blend('gold',['#b16e28','#f7ce74','#ffefb1','#b87126'],.8,.3);
  const screw=(x,y,r)=>dot(x,y,r+.6,'#122231')+dot(x,y,r,steel)+line(`M${x-r*.65} ${y+r*.65}l${r*1.3} ${-r*1.3}`,'#455564',.85);
  const chip=(x,y,w,h,n)=>each(n,i=>rect(x-2,y+1+i*(h-3)/(n-1),w+4,1.4,.2,steel))+
    rect(x,y,w,h,1.1,'#0c131c','#596774')+dot(x+2.3,y+2.3,.65,'#9cb6be');
  if(kind==='ct'){
    const side=blend('resin',['#8a2a20','#df6d49','#b5402b','#802114','#5a1714','#280f14']);
    const face=blend('face',['#f58963','#c0462e','#a83122','#75211c'],.4,1);
    const blue=blend('cable',['#1b69b0','#77d3ff','#2f9efb','#1b61b8','#0c3e7a']);
    body=path('M24 72L52 67H91L63 78H24Z',steel)+path('M24 78H63L91 67V70L63 81H24Z','#526b83')+
      rect(27,74,9,2.3,1,'#2f3943')+rect(55,74,7,2.3,1,'#2f3943')+
      path('M37 56H75V69L55 75H37Z','#7e271e')+
      '<g transform="rotate(-13 55 40)">'+
      rect(52,34,54,12,1,blue)+
      path('M45 9H67A24 30 0 0 1 67 69H45Z M45 24H61V54H45Z',side)+
      line('M46 9H67A24 30 0 0 1 90 32','#f49777',.95)+
      '<ellipse cx="45" cy="39" rx="24" ry="30" fill="#4d1715"/>'+
      path('M45 9a24 30 0 1 0 .01 0Z M45 25a11.5 14 0 1 0 .01 0Z',face)+
      line('M21 39a24 30 0 0 1 41-21','#fbae90',1.15)+line('M34 41a11.3 14 0 0 0 22 1','#e97851',1.5)+
      path('M6 33H55.4Q57.7 39 55.4 45H6Z',blue)+line('M8 35H55','#a4e4ff',.8)+
      '<ellipse cx="6" cy="39" rx="4" ry="6" fill="#164d8b"/><ellipse cx="6" cy="39" rx="2.8" ry="4.5" fill="#eb9a53"/>'+
      line('M5 36v5M7 37v5','#ffcd81',.9)+'</g>'+
      path('M52 56L58 52H78L73 56Z','#e67c55')+path('M73 56L78 52V63L73 68Z','#4b1617')+
      rect(51,56,22,12,1.5,'#81221d','#e47752')+rect(61,55,2,13,.6,'#d85e3f')+
      each(2,i=>dot(56+i*12,62,4.2,gold)+screw(56+i*12,62,2.65));
  }else if(kind==='meter'){
    const lcd=blend('lcd',['#0d2936','#153e4a','#122735'],.5,1);
    body=rect(22,7,75,72,6,'#3d5064','#849cae')+path('M92 12L97 18V69L91 76Z','#22313f')+
      rect(15,5,77,72,5,dark,'#9bb0c0')+rect(18,8,71,66,3,'#253443','#486379')+
      rect(22,15,63,43,2.5,'#050f17','#6a7b86')+rect(24,17,59,39,1.5,lcd)+
      line('M24 11.6h16','#8496a5',1.6)+dot(81,11.6,1.5,'#62efc6')+
      each(3,i=>{
        const y=24+i*10;
        return dot(30,y+2,1.8,phases[i])+rect(36,y,41,4,1,'#345064')+
          rect(36,y,[30,21,37][i],4,1,phases[i]);
      })+each(4,i=>rect(24+i*15,63,12,6,1.6,i===3?'#3d9acc':'#899daa','#b3c7d9'))+
      line('M28 65h4m12 1 1.5-1.5L47 66m12-1 1.5 1.5L62 65m11 1h3v-2','#213345',1);
  }else if(kind==='rs485'){
    const pcb=blend('pcb',['#299777','#146650','#0e4b43'],.3,1);
    const jack=blend('jack',['#a0e485','#64b962','#358452']);
    body='<g transform="rotate(-7 56 42)">'+
      path('M15 18H94Q98 18 98 22V65Q98 69 94 69H15Q11 69 11 65V22Q11 18 15 18Z M53 21H56V66H53Z','#0b382d')+
      path('M15 15H94Q98 15 98 19V62Q98 66 94 66H15Q11 66 11 62V19Q11 15 15 15Z M53 19H56V63H53Z',pcb)+
      line('M13 16H95M97 17V61','#63c8a1',.85)+
      each(4,i=>{const x=i%2?92:17,y=i<2?21:60;return dot(x,y,3.5,gold)+dot(x,y,2,'#142d34');})+
      line('M20 30h14l6-6h9M19 42h14l5-5h9M21 54h13l5-5h9M59 46h21l8 8h5M59 41h22l6-6h6M59 35h11l9-9h10','#44b08f',1.5)+
      rect(6,23,19,36,2,'#295637')+each(3,i=>rect(5,23+i*11.5,18,11,.8,jack)+screw(14,28.5+i*11.5,3.8))+
      rect(5,23,3.4,34,.6,'#427a47')+chip(31,29,10,19,4)+chip(47,36,15,20,5)+
      rect(43,19,23,12,1.8,dark,'#89bdc1')+line('M47 23h13m-13 3h8','#99b9ca',1.2)+
      chip(69,29,9,15,4)+each(3,i=>rect(69,47+i*4.5,7,2.6,.3,steel)+rect(70,47+i*4.5,5,2.6,.3,'#c89e72'))+
      rect(86,27,10,27,1,'#152b2a')+each(4,i=>rect(88,29+i*7,18,2.5,.3,gold))+
      dot(80,54,1.8,'#7bffb8')+dot(80,60,1.8,'#ffc971')+'</g>';
  }else if(kind==='esp32'){
    const shield=blend('rf',['#f7fdff','#c6d8e5','#95aabc','#e4edf3'],.8,.5);
    const pins=each(22,i=>rect(0,i*4.16,2.65,2.6,.25,gold)+rect(.6,.6+i*4.16,1.35,1.3,.1,'#644b27'));
    body='<g transform="rotate(-8 56 42)">'+
      rect(10,20,94,49,3,'#495665')+rect(10,17,94,49,3,'#18232d','#7e91a3')+
      each(2,i=>`<g transform="translate(101 ${20+i*41}) rotate(90)">${pins}</g>`)+
      rect(3,26,43,31,1.2,'#09141a','#637b8a')+
      line('M15 30H6v4h6v4H6v4h6v4H6v7h8V42h3','#d7ae57',1.45)+
      each(2,j=>each(11,i=>rect(17+i*2.65,25+j*31,1.45,2,.1,gold)))+
      rect(15,27,30,29,1.4,shield,'#edf3f7')+rect(17,29,26,25,1.2,'none','#8499a7')+
      line('M21 35h14m-14 3h18m-18 10h8','#778d9f',1.3)+dot(38,48,2.2,'#718697')+
      each(2,i=>rect(51,27+i*20,9,9,1,steel)+dot(55.5,31.5+i*20,3.1,'#101d25'))+
      chip(66,30,10,10,4)+chip(66,46,8,9,3)+dot(54,41,1.7,'#ff855a')+
      rect(79,40,5.5,5.5,.85,steel)+dot(81.75,42.75,1.85,'#60fbe3')+
      each(3,i=>rect(79+i*3.5,29,2.3,6,.1,steel)+rect(79+i*3.5,30,2.3,4,.15,'#bb976a'))+
      each(2,i=>rect(90,26+i*19,15,12,1.2,steel,'#f7fbff')+rect(102,26+i*19,6,12,1.6,'#81939f','#c1d0dd')+
        rect(104,27.7+i*19,3,8.6,1.1,'#0d202b')+line(`M95 ${29+i*19}v2m0 2v2`,'#586e80',1.5))+
      '</g>';
  }else{
    body=path('M49 62H63L65 76H47Z',steel)+rect(37,75,38,4,1.8,steel)+
      rect(5,7,102,59,4,dark,'#8cabbf')+rect(8,10,96,50,1.8,'#0c1e2c')+
      line('M13 15h20','#789caf',1.7)+dot(98,15,1.45,'#61ebc2')+
      line('M14 22H98M14 33H98M14 44H98M14 55H98M14 22V55M35 22V55M56 22V55M77 22V55M98 22V55','#274454',.75)+
      ['M14 29L23 27 32 30 43 25 54 28 63 26 71 20 80 24 89 27 98 24',
       'M14 38L23 36 32 40 43 37 54 39 63 33 71 37 80 39 89 35 98 36',
       'M14 50L23 49 32 51 43 46 54 48 63 45 71 47 80 44 89 49 98 46']
        .map((d,i)=>line(d,phases[i],1.9)+dot(98,[24,36,46][i],2.15,phases[i])).join('')+
      dot(56,63,1,'#60dfb0');
  }
  const defs=[...fills].filter(([key])=>body.includes(key)).map(([,def])=>def).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 112 84" role="img" aria-label="${labels[kind]}"><defs>${defs}</defs>${body}</svg>`;
}
