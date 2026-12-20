import * as THREE from 'three';
import { terminalRadius } from './lc.js';
import { families, validate } from './families.js';
import { splitOpen } from './parts.js';

const { clamp, radToDeg } = THREE.MathUtils;

// A radius of zero follows the bore. Keep that setting for an angular drag.
function terminalParams(drag, p, point) {
  const pair = p.term_az !== undefined;
  const y = point.y * drag.side;
  const z = point.z - (p.H_core ?? (p.baseZ || 0) + p.D_out / 2);
  const radius = pair ? 'term_rc' : 'term_rc0';
  const angle = pair ? 'term_az' : 'term_az0';
  const auto = terminalRadius(drag.id, {...p,[radius]:0});
  const rc = clamp(Math.round(Math.hypot(y, z) * 2) / 2, p.D_in / 2 + 0.5,
    Math.min(p.D_out / 2 - 0.5, drag.maxRadius));
  const az = Math.round(radToDeg(Math.atan2(pair ? Math.max(0, -z) : Math.abs(z), y)));
  const change = {
    [radius]: drag.automatic && (rc === auto || auto > drag.maxRadius) ? 0 : rc,
    [angle]: pair ? clamp(az, 10, 170) : az,
  };
  if (!pair) change.term_up = az === 0 || az === 180 ? p.term_up : Math.sign(z);
  return change;
}

export function bindTerminals({ canvas, camera, getModel, getState, onChange, onEnd }) {
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const point = new THREE.Vector3();
  let drag = null;

  function ray(event) {
    const rect = canvas.getBoundingClientRect();
    pointer.set(2 * (event.clientX - rect.left) / rect.width - 1,
      1 - 2 * (event.clientY - rect.top) / rect.height);
    camera.updateMatrixWorld();
    raycaster.setFromCamera(pointer, camera);
    return raycaster.ray;
  }

  function pick(event) {
    const state = getState();
    const model = getModel();
    if (!state || !model || !state.id.startsWith('LC') || model.name !== state.id) return;
    if (Math.abs(ray(event).direction.x) < 0.08) return;
    // Only the nearest surface counts, so a concealed terminal cannot steal an orbit.
    const hit = raycaster.intersectObject(model, true)[0];
    let node = hit?.object;
    while (node && !node.userData.terminal) node = node.parent;
    if (node && !state.parts?.some(r=>r.key===node.userData.partKey)) return { node, hit, state };
  }

  function consume(event) {
    event.stopImmediatePropagation();
    event.preventDefault();
  }

  function down(event) {
    if (drag) return consume(event);
    if (event.button !== 0 || !event.isPrimary) return;
    const picked = pick(event);
    if (!picked) return;
    consume(event);
    const { node, hit, state: { id, params } } = picked;
    const radius = params.term_az !== undefined ? 'term_rc' : 'term_rc0';
    const fields = families.find(f => f.id === id).fields;
    canvas.setPointerCapture(event.pointerId);
    // Keep the grabbed point under the pointer and retain no mesh references.
    // The viewer replaces the whole model after each accepted edit.
    drag = {
      id, pointerId: event.pointerId, side: node.userData.side,
      automatic: params[radius] === 0, maxRadius: fields.find(f => f.key === radius).max,
      plane: new THREE.Plane(new THREE.Vector3(1, 0, 0), -hit.point.x),
      offset: node.getWorldPosition(new THREE.Vector3()).sub(hit.point),
    };
    canvas.style.cursor = 'grabbing';
  }

  function move(event) {
    if (!drag) {
      const hover = !event.buttons && event.pointerType !== 'touch' && pick(event);
      canvas.style.cursor = hover ? 'grab' : '';
      return;
    }
    consume(event);
    if (drag.pointerId !== event.pointerId) return;
    const state = getState();
    if (state?.id !== drag.id) return;
    if (!ray(event).intersectPlane(drag.plane, point)) return;
    const change = terminalParams(drag, state.params, point.add(drag.offset));
    if (Object.keys(change).every(key => change[key] === state.params[key])) return;
    if (!validate(state.id, { ...state.params, ...change }).errors.length) onChange(change);
  }

  function end(event) {
    if (!drag || drag.pointerId !== event.pointerId) return;
    consume(event);
    drag = null;
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    canvas.style.cursor = '';
    onEnd();
  }

  // Capture before OrbitControls sees the initial pointerdown.
  canvas.addEventListener('pointerdown', down, true);
  canvas.addEventListener('pointermove', move, true);
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(name, end, true);
  }
  canvas.addEventListener('pointerleave', () => { if (!drag) canvas.style.cursor = ''; });
  canvas.addEventListener('wheel', event => { if (drag) consume(event); }, { capture: true, passive: false });
}

const number = value => String(Math.round(value * 100) / 100);
const xy = v => number(v.x) + ' ' + number(v.y);

// Use absolute SVG coordinates and horizontal text so PNG export can replay the
// same paths and baselines without depending on SVG fonts or marker support.
export function drawDimensions(svg, camera, state, box, width, height) {
  if (!state || !box || box.isEmpty() || width < 80 || height < 80) return svg.replaceChildren();
  camera.updateMatrixWorld();
  const compact = width < 570 || height < 420;
  const center = box.getCenter(new THREE.Vector3());
  const eye = camera.position.clone().sub(center).normalize();
  const size = box.getSize(new THREE.Vector3());
  const paths = [], labels = [];
  const project = v => {
    const ndc = v.project(camera);
    if (ndc.z < -1 || ndc.z > 1) return null;
    return new THREE.Vector2((1 + ndc.x) * width / 2, (1 - ndc.y) * height / 2);
  };
  const corners = Array.from({ length: 8 }, (_, i) => project(new THREE.Vector3(
    i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z,
  )));
  const mid = project(center);
  if (!mid || corners.some(c => !c)) return svg.replaceChildren();

  function room(v, halfWidth = 0, halfHeight = 0) {
    const left = v.x - halfWidth, right = v.x + halfWidth;
    const top = v.y - halfHeight, bottom = v.y + halfHeight;
    if (left < 4 || right > width - 4 || top < 4 || bottom > height - 4) return false;
    if (top < (compact ? 53 : 80) && (left < (compact ? 145 : 190) || right > width - (compact ? 195 : 310))) return false;
    if (bottom > height - (compact ? 66 : 106) && left < (compact ? 72 : 110)) return false;
    if (bottom > height - (compact ? 45 : 72) && right > width - 205) return false;
    if (!compact && bottom > height - 56 && Math.abs(v.x - width * 0.46) < 158 + halfWidth) return false;
    return labels.every(label => Math.abs(label.pos.y - v.y) > halfHeight + 12
      || Math.abs(label.pos.x - v.x) > label.half + halfWidth + 5);
  }

  function dimension(a, b, text, offset, score) {
    if (!a || !b) return;
    const length = a.distanceTo(b);
    const half = text.length * 4 + 3;
    if (length < 18) return;
    const tangent = b.clone().sub(a).divideScalar(length);
    const normal = new THREE.Vector2(-tangent.y, tangent.x);
    const center = a.clone().lerp(b, 0.5);
    if (normal.dot(center.clone().sub(mid)) < 0) normal.negate();
    if (offset) {
      // Only silhouette edges belong on the outside of the projected box.
      if (corners.some(c => normal.dot(c) > normal.dot(a) + 0.1)) return;
      score += normal.y * 3 + normal.x + length / Math.max(width, height);
    }
    const start = a.clone().addScaledVector(normal, offset);
    const end = b.clone().addScaledVector(normal, offset);
    const gap = Math.min(half / Math.abs(tangent.x), 11 / Math.abs(tangent.y)) + 2;
    const slide = Math.min(length / 4, length / 2 - gap - 6);
    if (offset && slide < -2) return;
    center.addScaledVector(normal, offset);
    const shifts = offset && slide > 0 ? [0, -slide, slide] : [0];
    const pos = new THREE.Vector2();
    const shift = shifts.find(dx => room(pos.copy(center).addScaledVector(tangent, dx), half, 10));
    if (shift === undefined) return;
    if (shift) score -= 3;
    for (const tip of [start, end]) {
      if (tip.x < 4 || tip.y < 4 || tip.x > width - 4 || tip.y > height - 4) return;
      if (!room(tip)) score -= 5;
    }
    const line = [];
    function arrow(tip, base, sign) {
      const point = (x, y) => xy(tip.clone().addScaledVector(tangent, x * sign).addScaledVector(normal, y));
      if (offset) line.push('M' + xy(base.clone().addScaledVector(normal, 3)) + 'L' + point(0, 4));
      if (length >= 2 * gap + 8) {
        line.push('M' + point(5, 2) + 'L' + xy(tip) + 'L' + point(5, -2),
          'M' + xy(tip) + 'L' + point(length / 2 - gap + shift * sign, 0));
      }
    }
    arrow(start, a, 1);
    arrow(end, b, -1);
    return { line: line.join(''), pos, text, half, score };
  }

  function add(best) {
    if (!best) return;
    paths.push(best.line);
    labels.push(best);
  }

  // The opening belongs to the visible casting face, including asymmetric margins.
  const p = state.params;
  if (state.id === 'BH8-0.66/100') {
    if (Math.abs(eye.y) > 0.35) {
      const y = Math.sign(eye.y) * p.THK / 2, z = (p.H - p.WIN_T + p.WIN_B) / 2;
      const x1 = p.WIN_L - p.W / 2, x2 = p.W / 2 - p.WIN_R;
      const text = number(x2 - x1) + ' × ' + number(p.H - p.WIN_T - p.WIN_B);
      add(dimension(project(new THREE.Vector3(x1, y, z)), project(new THREE.Vector3(x2, y, z)), text, 0, 0));
    }
  } else if (state.id.startsWith('LSY')) {
    if (Math.abs(eye.y)>0.35) {
      const y=Math.sign(eye.y)*p.THK/2, z=p.axisZ, r=(p.D_in ?? p.winW)/2;
      if (Number.isFinite(r)) add(dimension(project(new THREE.Vector3(-r,y,z)),project(new THREE.Vector3(r,y,z)),
        p.D_in ? 'Ø'+number(p.D_in) : number(p.winW)+' × '+number(p.winH),0,0));
    }
  } else if (Math.abs(eye.x) > 0.35 && !splitOpen(state)) {
    const x = Math.sign(eye.x) * p.W_ax / 2, z = p.H_core ?? (p.baseZ || 0) + p.D_out / 2;
    const left = project(new THREE.Vector3(x, -p.D_in / 2, z));
    const right = project(new THREE.Vector3(x, p.D_in / 2, z));
    add(dimension(left, right, 'Ø' + number(p.D_in), 0, 0));
  }

  // For each world axis choose one of four parallel edges. Prefer lower and
  // right-hand edges and a generous gap, switching sides to avoid the controls.
  for (let axis = 0; axis < 3; axis++) {
    if (Math.abs(eye.getComponent(axis)) > 0.98) continue;
    const bit = 1 << axis, text = number(size.getComponent(axis));
    let best;
    for (let i = 0; i < 8; i++) {
      if (i & bit) continue;
      for (const offset of compact ? [18, 11] : [26, 16]) {
        const candidate = dimension(corners[i], corners[i | bit], text, offset, offset / 7);
        if (candidate && (!best || candidate.score > best.score)) best = candidate;
      }
    }
    add(best);
  }

  const create = tag => svg.ownerDocument.createElementNS('http://www.w3.org/2000/svg', tag);
  const path = create('path');
  path.setAttribute('d', paths.join(''));
  svg.replaceChildren(path, ...labels.map(({ pos, text }) => {
    const el = create('text');
    el.setAttribute('x', number(pos.x));
    el.setAttribute('y', number(pos.y + 4.5));
    el.setAttribute('text-anchor', 'middle');
    el.textContent = text;
    return el;
  }));
}
