import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { STLExporter } from 'three/addons/exporters/STLExporter.js';
import { buildModel } from './geometry.js';
import { bindTerminals, drawDimensions } from './overlays.js';

function release(group) {
  const resources = new Set();
  group.traverse(part => {
    if (part.isMesh) {
      resources.add(part.geometry);
      resources.add(part.material);
      if (part.material.map) resources.add(part.material.map);
    }
  });
  for (const resource of resources) resource.dispose();
  group.removeFromParent();
}

function studio() {
  const scene = new T.Scene();
  const hemi = new T.HemisphereLight(0xdfeeff, 0x8593aa, 1.03);
  hemi.position.set(0, 0, 1);
  scene.add(hemi);
  function light(color, intensity, x, y, z) {
    const source = new T.DirectionalLight(color, intensity);
    source.position.set(x, y, z);
    scene.add(source);
    return source;
  }
  const key=light(0xfff9ee, 2.12, 5, 2, 8);
  key.castShadow=true;
  key.shadow.mapSize.set(1024,1024);
  key.shadow.bias=-0.0003;
  key.shadow.normalBias=0.18;
  key.shadow.intensity=0.68;
  scene.add(key.target);
  scene.userData.keyLight=key;
  light(0xc1ddff, 1.33, -4, -4, 3);
  light(0xe2f3ff, 0.52, 1, -6, 1);
  return scene;
}

// The ground is a viewport aid. It never enters the exported assembly.
function gridPlane() {
  return new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide,
    vertexShader: `
      varying vec2 pos;
      void main() {
        pos = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0);
      }`,
    fragmentShader: `
      varying vec2 pos;
      float grid(vec2 v) {
        vec2 d = abs(fract(v-0.5)-0.5) / max(fwidth(v),vec2(0.00001));
        return 1.0 - min(min(d.x,d.y),1.0);
      }
      void main() {
        float a = grid(pos*32.0)*0.20 + grid(pos*8.0)*0.13;
        float shade = exp(-dot(pos,pos)*125.0)*0.77;
        float fade = 1.0-smoothstep(0.07,0.72,length(pos));
        gl_FragColor = vec4(mix(vec3(0.30,0.44,0.56),vec3(0.01,0.025,0.05),shade*1.6), (a+shade)*fade);
      }`,
  }));
}

const vector = (...v) => new T.Vector3(...v);
function direction(id, mode) {
  const round = id.startsWith('LC');
  if (mode === 'front') return round ? vector(1,0,0) : vector(0,-1,0);
  if (mode === 'side') return round ? vector(0,1,0) : vector(1,0,0);
  if (mode === 'top') return round ? vector(0.00001,0,1) : vector(0,-0.00001,1);
  return round ? vector(1,-0.33,0.22) : vector(0.54,-1,0.41);
}

// Fit the actual projected mesh vertices, including asymmetric hardware and the pedestal.
function frame(camera, model, center, dir, occupancy) {
  camera.position.copy(center).add(dir.normalize());
  camera.lookAt(center);
  camera.updateMatrixWorld();
  const slope = Math.tan(T.MathUtils.degToRad(camera.fov / 2));
  const sy = slope * occupancy, sx = slope * camera.aspect * Math.min(0.84,occupancy+0.08);
  const origin = center.clone().applyMatrix4(camera.matrixWorldInverse);
  const v = vector(), transform = new T.Matrix4();
  let distance = 0;
  model.traverse(part => {
    if (!part.isMesh) return;
    transform.multiplyMatrices(camera.matrixWorldInverse, part.matrixWorld);
    const pos = part.geometry.attributes.position;
    for (let i=0; i<pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(transform).sub(origin);
      distance = Math.max(distance, v.z + Math.max(Math.abs(v.x)/sx, Math.abs(v.y)/sy));
    }
  });
  camera.position.copy(center).addScaledVector(dir,distance);
  camera.updateMatrixWorld();
  return distance;
}

function drawAxes(canvas, camera) {
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0,0,192,192);
  const axes = ['X','Y','Z'].map((name,i) => {
    const v = vector().setComponent(i,1).transformDirection(camera.matrixWorldInverse);
    return { name, v, color: ['#ff8282','#63d7a5','#54adff'][i] };
  });
  ctx.save();
  ctx.translate(96,96);
  ctx.lineWidth=3;
  ctx.textBaseline='middle';
  ctx.textAlign='center';
  ctx.font='bold 23px Arial';
  for (const {name,color,v} of axes.sort((a,b)=>a.v.z-b.v.z)) {
    const x=v.x*68, y=-v.y*68;
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.32;
    ctx.beginPath();
    ctx.moveTo(0,0); ctx.lineTo(-x*0.6,-y*0.6); ctx.stroke();
    ctx.globalAlpha=1;
    ctx.beginPath();
    ctx.moveTo(0,0); ctx.lineTo(x*0.82,y*0.82); ctx.stroke();
    ctx.fillStyle=color;
    ctx.fillText(name,x,y);
  }
  ctx.restore();
}

export function createViewer({ getState, onChange, onEnd, onOrbit }) {
  const host = document.getElementById('viewport');
  const dimensions = document.getElementById('dimensions');
  const axes = document.getElementById('axes');
  const scene = studio();
  const camera = new T.PerspectiveCamera(30, 1, 0.5, 16000);
  camera.up.set(0,0,1);
  const floor = gridPlane();
  scene.add(floor);
  let model, state, box, renderer, controls;
  let wire = false, annotated = false, manual = false, view = 'iso';
  let width=1, height=1, queued=0;

  function render() {
    queued = 0;
    if (!model || !renderer) return;
    renderer.render(scene, camera);
    drawAxes(axes,camera);
    if (annotated) drawDimensions(dimensions,camera,state,box,width,height);
  }
  function invalidate() {
    if (!queued) queued=requestAnimationFrame(render);
  }
  function fit(mode = view) {
    if (!model || !renderer) return;
    view = mode;
    manual = false;
    const center = box.getCenter(vector());
    const occupancy = Math.min(annotated ? 0.60 : 0.71, Math.max(0.49, 1-(height<300 ? 89 : height<400 ? 106 : 162)/height));
    const d = frame(camera,model,center,direction(state.id,view),occupancy);
    controls.target.copy(center);
    controls.minDistance=d*0.22;
    controls.maxDistance=d*5;
    controls.update();
    invalidate();
  }
  function resize() {
    width=Math.max(host.clientWidth,1);
    height=Math.max(host.clientHeight,1);
    camera.aspect=width/height;
    camera.updateProjectionMatrix();
    renderer.setSize(width,height,false);
    if (!manual) fit();
    invalidate();
  }
  try {
    renderer = new T.WebGLRenderer({antialias:true,alpha:true});
    const env = new RoomEnvironment();
    const pmrem = new T.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(env,0.03).texture;
    scene.environmentIntensity=0.47;
    env.dispose();
    pmrem.dispose();
    const canvas = renderer.domElement;
    host.append(canvas);
    bindTerminals({canvas, camera, getModel:()=>model, getState,onChange,onEnd});
    controls = new OrbitControls(camera, canvas);
    controls.zoomSpeed=0.86;
    controls.rotateSpeed=0.82;
    controls.addEventListener('change',invalidate);
    controls.addEventListener('start',()=>{manual=true; onOrbit();});
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.type=T.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate=false;
    resize();
    new ResizeObserver(resize).observe(host);
    canvas.addEventListener('webglcontextrestored',invalidate);
    canvas.addEventListener('webglcontextlost',()=>{document.getElementById('viewer-error').hidden=false;});
    canvas.addEventListener('webglcontextrestored',()=>{document.getElementById('viewer-error').hidden=true;});
  } catch (error) {
    console.error('三维预览初始化失败',error);
    renderer = null;
    document.getElementById('viewer-error').hidden=false;
    for (const el of document.querySelectorAll('.tools button, [data-export="png"]')) el.disabled=true;
  }

  function thumbnail(id, params) {
    if (!renderer) return '';
    const sample=buildModel(id,params);
    const cam = new T.PerspectiveCamera(30, 1.4, 0.5, 16000);
    cam.up.set(0,0,1);
    frame(cam,sample,new T.Box3().setFromObject(sample,true).getCenter(vector()),direction(id,'iso'),0.93);
    scene.add(sample);
    floor.visible=false;
    renderer.setSize(154,110,false);
    renderer.render(scene,cam);
    const url=renderer.domElement.toDataURL();
    release(sample);
    floor.visible=true;
    renderer.setSize(width,height,false);
    return url;
  }
  function setWire(value) {
    wire = value;
    model.traverse(obj=>{ if (obj.isMesh) obj.material.wireframe = value; });
    invalidate();
  }
  function update(next, reset=false, dragging=false) {
    const previousId=state?.id;
    if (model) release(model);
    state=next;
    model=buildModel(state.id,state.params,state.scheme);
    scene.add(model);
    box=new T.Box3().setFromObject(model,true);
    const size=box.getSize(vector());
    const span=Math.max(...size.toArray());
    if (renderer) {
      const key=scene.userData.keyLight;
      box.getCenter(key.target.position);
      key.position.copy(key.target.position).addScaledVector(vector(5,2,8),span*0.22);
      const r=span*0.9;
      Object.assign(key.shadow.camera,{left:-r,right:r,top:r,bottom:-r,near:span,far:span*3.25});
      key.shadow.camera.updateProjectionMatrix();
      renderer.shadowMap.enabled=true;
      renderer.shadowMap.needsUpdate=true;
    }
    floor.scale.setScalar(span*4);
    floor.position.z=-0.12;
    if (wire) setWire(true);
    if (reset || previousId!==state.id) fit('iso');
    else if (!manual && !dragging) fit();
    invalidate();
    return {size:size.toArray(),bottom:box.min.z};
  }
  function screenshot() {
    render();
    const output=document.createElement('canvas');
    const {width:w,height:h}=renderer.domElement;
    output.width=w; output.height=h;
    const ctx=output.getContext('2d');
    const bg=ctx.createRadialGradient(w*0.5,h*0.4,0,w*0.5,h*0.4,Math.max(w,h)*0.68);
    bg.addColorStop(0,'#253548'); bg.addColorStop(1,'#101822');
    ctx.fillStyle=bg; ctx.fillRect(0,0,w,h);
    ctx.drawImage(renderer.domElement,0,0);
    if (annotated) {
      ctx.save();
      ctx.scale(w/width,h/height);
      ctx.strokeStyle='#6cb7ff'; ctx.lineWidth=1.2;
      dimensions.querySelectorAll('path').forEach(el=>ctx.stroke(new Path2D(el.getAttribute('d'))));
      ctx.fillStyle='#99d0ff'; ctx.font='14px Arial'; ctx.lineWidth=4; ctx.strokeStyle='#142131';
      dimensions.querySelectorAll('text').forEach(el=>{
        const x=Number(el.getAttribute('x')), y=Number(el.getAttribute('y'));
        ctx.textAlign=el.getAttribute('text-anchor')==='middle' ? 'center' : el.getAttribute('text-anchor') || 'start';
        ctx.strokeText(el.textContent,x,y);
        ctx.fillText(el.textContent,x,y);
      });
      ctx.restore();
    }
    return new Promise(resolve=>output.toBlob(resolve));
  }
  return {
    thumbnail, update, fit, setWire, screenshot,
    annotate(value) {
      annotated=value;
      if (!value) dimensions.replaceChildren();
      if (!manual) fit();
      invalidate();
    },
    stl() {
      return new Blob([new STLExporter().parse(model,{binary:true})],{type:'model/stl'});
    },
  };
}
