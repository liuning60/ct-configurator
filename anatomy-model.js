import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const vec=(...p)=>new T.Vector3(...p);
const tau=2*Math.PI;
const annulus=(inner,outer,depth,arc=0)=>{
  const outline=new T.Shape(),start=arc?Math.PI-arc/2:0,end=arc?Math.PI+arc/2:tau;
  outline.absarc(0,0,outer,start,end,false);
  if(arc) {
    outline.absarc(0,0,inner,end,start,true);
    outline.closePath();
  }else{
    const hole=new T.Path();
    hole.absarc(0,0,inner,0,tau,true);
    outline.holes.push(hole);
  }
  const bevel=Math.min(.032,depth/6,(outer-inner)/5);
  return new T.ExtrudeGeometry(outline,{depth:depth-2*bevel,curveSegments:80,
    bevelSize:bevel,bevelThickness:bevel,bevelSegments:3}).translate(0,0,bevel-depth/2);
};
const curve=points=>new T.CatmullRomCurve3(points);
const pipe=(points,radius,n=42)=>new T.TubeGeometry(curve(points),n,radius,10,false);
const color=(hex,metalness=.25,roughness=.38)=>new T.MeshStandardMaterial({color:hex,metalness,roughness});
const soft=x=>Math.sign(x)*Math.abs(x)**.42;
const polar=(r,angle,z=0)=>vec(r*Math.cos(angle),r*Math.sin(angle),z);

// Presentation-space coordinates only. No dimensions or turns from this scene
// participate in validation, estimates, drawings or exported production geometry.
export function anatomyModel(){
  const root=new T.Group(),groups={},pickable=[],indicators=[];
  const tint={primary:0x269fff,core:0x36bda6,winding:0xfe7826,insulation:0x8967ef,meter:0xffdd85};
  for(const name of Object.keys(tint)){
    const group=new T.Group();
    group.name=name;root.add(group);groups[name]=group;
  }
  function add(group,geometry,mat,p=vec()){
    const mesh=new T.Mesh(geometry,mat);
    mesh.position.copy(p);mesh.userData.part=group.name;
    group.add(mesh);pickable.push(mesh);return mesh;
  }
  const {primary,core,winding,insulation,meter}=groups;
  const copper=color(0xe27932,.76,.28),coat=color(0x1976c6,.25,.24),metal=color(0x466778,.63,.32);
  const sleeve=(radius,length)=>new T.CylinderGeometry(radius,radius,length,56).rotateX(Math.PI/2);
  add(primary,sleeve(.253,6.8),coat);
  add(primary,sleeve(.202,7.6),copper);
  for(const sign of [-1,1]) {
    for(let i=0;i<3;i++)add(primary,sleeve(.259,.038),color(0x9ed7ff),vec(0,0,sign*(3.12+i*.08)));
    for(let j=0;j<7;j++) add(primary,sleeve(.059,.06),color(0xf0a25d,.68),polar(j?.13:0,j*tau/6,sign*3.81));
  }
  add(core,annulus(.96,1.83,.76),metal);
  const strip=color(0x9ec0c9,.68,.29);
  for(let i=0;i<11;i++){
    const r=1.01+.076*i;
    for(const z of [-.381,.381])add(core,new T.TorusGeometry(r,.009,5,112),strip,vec(0,0,z));
  }
  const enamel=color(0xf18232,.65,.24);
  // A single continuous wire around the local rectangular core section.
  const wire=[];
  for(let i=0;i<=16*44;i++){
    const f=i/(16*44),a=1.14-2.28*f,b=tau*16*f;
    wire.push(polar(1.395+.553*soft(Math.cos(b)),a,.505*soft(-Math.sin(b))));
  }
  add(winding,pipe(wire,.053,16*56),enamel);
  const shell=color(0x897aca,.15,.32);
  const cut=2.76;
  add(insulation,annulus(.69,2.11,1.37,cut),shell);
  const rim=color(0xbdafff,.27,.22);
  for(const z of [-.58,.58])add(insulation,annulus(2.09,2.16,.075,cut),rim,vec(0,0,z));
  const sheath=color(0x544395,.22);
  add(insulation,annulus(2.10,2.13,.13,cut),sheath);

  const device=new T.Group();
  device.name='meter';meter.add(device);
  device.position.set(3.64,0,.22);
  device.rotation.y=.46;
  const box=(x,y,z,r)=>new RoundedBoxGeometry(x,y,z,4,r);
  const casing=color(0xc3d1d5,.3,.42),bezel=color(0x1c2c3f,.18,.3);
  add(device,box(1.68,1.48,.76,.105),casing);
  add(device,box(1.51,1.27,.15,.07),bezel,vec(0,0,.37));
  const panel=add(device,new T.PlaneGeometry(1.36,.78),new T.MeshBasicMaterial({color:0x142738}),vec(0,.105,.448));
  for(let i=-1;i<=1;i++)add(device,box(.24,.077,.067,.026),i===1?color(0x4ccab8):casing,vec(.37*i,-.445,.45));
  const arrowMaterial=(c)=>new T.MeshBasicMaterial({color:c,transparent:true,depthWrite:false});
  const arrow=(parent,kind,pos,direction,size,c)=>{
    const mark=new T.Mesh(new T.ConeGeometry(size*.39,size,16),arrowMaterial(c));
    parent.add(mark);mark.position.copy(pos);
    indicators.push({mark,kind,dir:direction.clone().normalize()});
  };
  for(const sign of [-1,1]){
    const terminal=vec(-.84,sign*.41,0).applyEuler(device.rotation).add(device.position);
    add(device,new T.CylinderGeometry(.096,.096,.22,20).rotateZ(Math.PI/2),copper,vec(-.88,sign*.41,0));
    const points=[wire[sign===1?0:wire.length-1],vec(1.23,sign*1.86,0),vec(2.47,sign*1.52,.09),
      vec(2.54,sign*.55,.43),terminal.clone().add(vec(-.16,0,.06)),terminal];
    add(meter,pipe(points,.042),color(sign===1?0xf4bc6c:0xdf702a,.4));
    const track=curve(points);
    arrow(meter,'flow',track.getPoint(.305),track.getTangent(.305).multiplyScalar(-sign),.20,0xffe2a0);
    arrow(primary,'flow',vec(.26,.205,sign*2.5),vec(0,0,-1),.36,0xc3f1ff);
  }
  for(let j=0;j<9;j++){
    const a=j*tau/9;
    arrow(core,'flux',polar(1.4,a,.436),vec(Math.sin(a),-Math.cos(a),0),.245,0x5dffe2);
  }
  const fluxRing=new T.Mesh(new T.TorusGeometry(1.4,.018,8,128),arrowMaterial(0x45dcc7));
  core.add(fluxRing);fluxRing.position.z=.424;
  let previous,offset=-1;
  const up=vec(0,1,0),axis=vec();
  function update({part,spread,flow,flux,showField}){
    if(offset!==spread){
      insulation.position.set(-1.84*spread,.05*spread,1.15*spread);
      winding.position.set(1.96*spread,0,-.53*spread);
      meter.position.copy(winding.position);
      root.position.set(-.83+.06*spread,-.19+.06*spread,0);
      offset=spread;
    }
    if(previous!==part){
      previous=part;
      for(const mesh of pickable){
        if(mesh.material.emissive)mesh.material.emissive.setHex(mesh.userData.part===part?tint[part]:0).multiplyScalar(.21);
      }
    }
    fluxRing.visible=showField && Math.abs(flux)>1e-5;
    fluxRing.material.opacity=Math.sqrt(Math.abs(flux));
    for(const {mark,kind,dir} of indicators){
      const v=kind==='flow'?flow:flux;
      mark.visible=showField && Math.abs(v)>1e-5;
      mark.material.opacity=.43+.57*Math.sqrt(Math.abs(v));
      mark.quaternion.setFromUnitVectors(up,axis.copy(dir).multiplyScalar(Math.sign(v)||1));
    }
  }
  return {root,groups,pickable,update,panel,indicators};
}

export function initStage(host,select){
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-5,5,3,-3,.1,100);
  const pmrem=new T.PMREMGenerator(renderer),room=new RoomEnvironment();
  scene.environment=pmrem.fromScene(room,.035).texture;
  scene.environmentIntensity=.78;
  room.dispose();pmrem.dispose();
  scene.add(new T.HemisphereLight(0xe9f4ff,0x69788e,.9));
  for(const [c,power,...coords] of [[0xfff6df,2.35,4,6,5],[0xbadfff,2.6,-5,4,-3],[0xadcaff,1,-4,-2,3]]){
    const light=new T.DirectionalLight(c,power);
    light.position.set(...coords);scene.add(light);
  }
  const model=anatomyModel();scene.add(model.root);
  const display=document.createElement('canvas');display.width=360;display.height=210;
  const ctx=display.getContext('2d');
  const texture=new T.CanvasTexture(display);texture.colorSpace=T.SRGBColorSpace;
  model.panel.material.map=texture;model.panel.material.color.setHex(0xffffff);
  const surface=renderer.domElement;host.append(surface);
  const orbit=new OrbitControls(camera,surface);
  orbit.enablePan=false;orbit.minZoom=.55;orbit.maxZoom=2.8;
  const ray=new T.Raycaster();
  let down=null,lastWidth=0,lastHeight=0,spread=0,previous='',visible=false;
  const render=()=>{if(visible)renderer.render(scene,camera);};
  function fit(){
    camera.position.set(8.7,4.5,12);
    camera.zoom=1;camera.updateProjectionMatrix();orbit.update();render();
  }
  function reframe(){
    const w=host.clientWidth,h=host.clientHeight;
    if(!w||!h)return;
    if(w!==lastWidth || h!==lastHeight)renderer.setSize(w,h,false);
    lastWidth=w;lastHeight=h;
    const half=Math.max(2.68+(spread*.24), (3.69+1.68*spread)*h/w);
    camera.top=half;camera.bottom=-half;camera.left=-half*w/h;camera.right=half*w/h;
    camera.updateProjectionMatrix();render();
  }
  surface.addEventListener('pointerdown',e=>{down=[e.clientX,e.clientY];});
  surface.addEventListener('pointerup',e=>{
    if(!down||Math.hypot(e.clientX-down[0],e.clientY-down[1])>5)return;
    const rect=surface.getBoundingClientRect();
    ray.setFromCamera({x:2*(e.clientX-rect.left)/rect.width-1,y:1-2*(e.clientY-rect.top)/rect.height},camera);
    const hit=ray.intersectObjects(model.pickable,false)[0];
    if(hit)select(hit.object.userData.part);
  });
  orbit.addEventListener('change',render);
  const observer=new ResizeObserver(reframe);
  fit();
  return {
    enter(){visible=true;observer.observe(host);reframe();},
    leave(){visible=false;observer.disconnect();},
    fit,
    draw(frame){
      const reading=frame.rms2.toFixed(2);
      if(reading!==previous){
        previous=reading;
        ctx.fillStyle='#081d26';ctx.fillRect(0,0,360,210);
        ctx.textAlign='center';ctx.fillStyle='#95b8c6';ctx.font='600 31px monospace';
        ctx.fillText('AC   RMS',180,52);
        ctx.fillStyle='#94ffdc';ctx.font='bold 90px monospace';ctx.fillText(reading+' A',180,159,347);
        texture.needsUpdate=true;
      }
      model.update(frame);
      if(spread!==frame.spread){spread=frame.spread;reframe();}else render();
    },
  };
}
