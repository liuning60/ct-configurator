import * as T from 'three';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { placeObject, anglesToQuaternion, rounded } from './parts.js';

export function manipulator({scene,camera,canvas,model,getState,redraw,select,commit,orbit}) {
  const target=new T.Object3D();
  const tool=new TransformControls(camera,canvas);
  const helper=tool.getHelper();
  const outline=new T.BoxHelper(target,0x50caff);
  outline.material.depthTest=false;
  outline.material.transparent=true;
  outline.material.opacity=0.62;
  outline.renderOrder=10;
  outline.visible=false;
  scene.add(target,helper,outline);
  tool.enabled=false;
  tool.setSize(0.7);
  let active=null, start, pending;
  const current=()=>model()?.children.find(item=>item.userData.partKey===active);
  const record=()=>getState()?.parts?.find(r=>r.key===active) || {key:active};
  function choose(key,mode,snap) {
    active=key;
    const object=current();
    if (!object) {
      tool.detach();
      tool.enabled=false;
      outline.visible=false;
    } else {
      const {offset,angles}=record();
      target.position.copy(object.userData.mount.origin).add(new T.Vector3(...(offset||[])));
      target.quaternion.copy(anglesToQuaternion(angles));
      target.updateMatrixWorld(true);
      tool.setMode(mode);
      tool.setTranslationSnap(snap ? 1 : null);
      tool.setRotationSnap(snap ? Math.PI/12 : null);
      tool.enabled=key!=='b0';
      if (tool.enabled) tool.attach(target);
      else tool.detach();
      outline.setFromObject(object);
      outline.visible=true;
    }
    redraw();
  }
  tool.addEventListener('change',redraw);
  tool.addEventListener('dragging-changed',e=>{
    orbit.enabled=!e.value;
    start=null;
    if (e.value) { pending=null; return; }
    if (pending) {
      const next=pending;
      pending=null;
      commit(next);
    }
  });
  tool.addEventListener('objectChange',()=>{
    const obj=current();
    if (!obj || !tool.dragging) return;
    const shift=target.position.clone().sub(obj.userData.mount.origin);
    const offset=shift.toArray().map(v=>rounded(T.MathUtils.clamp(v,-2000,2000)));
    const angles=target.rotation.toArray().slice(0,3).map(v=>rounded(T.MathUtils.radToDeg(v)));
    pending={...record(),offset,angles};
    placeObject(obj,pending);
    outline.update();
    redraw();
  });
  canvas.addEventListener('pointerdown',e=>{
    if (!active || e.button!==0 || tool.dragging || tool.axis) return;
    start=[e.clientX,e.clientY];
  });
  canvas.addEventListener('pointerup',e=>{
    if (!active || !start || tool.dragging || Math.hypot(e.clientX-start[0],e.clientY-start[1])>5) return;
    start=null;
    const rect=canvas.getBoundingClientRect();
    const point=new T.Vector2((e.clientX-rect.left)*2/rect.width-1,1-(e.clientY-rect.top)*2/rect.height);
    const cast=new T.Raycaster();
    cast.setFromCamera(point,camera);
    let node=cast.intersectObject(model(),true)[0]?.object;
    while (node && !node.userData.partKey) node=node.parent;
    if (node) select(node.userData.partKey);
  });
  function clean(fn) {
    const a=outline.visible,b=helper.visible;
    outline.visible=false; helper.visible=false;
    try { return fn(); }
    finally { outline.visible=a; helper.visible=b; redraw(); }
  }
  return { choose,clean };
}
