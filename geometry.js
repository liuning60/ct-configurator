import * as THREE from 'three';

// Millimetres, Z up. Local XY sketches face +Z, +X (LC), or −Y (BH).
const frontLC = new THREE.Matrix4().makeBasis(
  new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0),
);
const frontBH = new THREE.Matrix4().makeRotationX(Math.PI / 2);
const tau = 2 * Math.PI;
const radians = degrees => degrees * Math.PI / 180;

function materials(product) {
  const finish = (color, roughness, metalness = 0.06) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness });
  return {
    resin: finish(product ? 0xb23c30 : 0x91a9c4, 0.44),
    trim: finish(product ? 0x8b2a20 : 0x758da9, 0.51),
    base: finish(0xaebecb, 0.41, 0.47),
    phenolic: finish(0x222d3b, 0.38),
    washer: finish(product ? 0xc19655 : 0x84929f, 0.35, 0.54),
    steel: finish(0xdce4ee, 0.31, 0.52),
    recess: finish(0x354353, 0.59, 0.25),
  };
}

function mesh(parent, name, geometry, material, x = 0, y = 0, z = 0) {
  const part = new THREE.Mesh(geometry, material);
  part.name = name;
  part.position.set(x, y, z);
  part.castShadow = part.receiveShadow = true;
  parent.add(part);
  return part;
}

function rectangle(w, h, radius, cx = 0, cy = 0) {
  const shape = new THREE.Shape();
  const r = Math.min(radius, w / 2, h / 2);
  const x0 = cx - w / 2, x1 = cx + w / 2;
  const y0 = cy - h / 2, y1 = cy + h / 2;
  shape.moveTo(x0 + r, y0);
  shape.lineTo(x1 - r, y0);
  shape.absarc(x1 - r, y0 + r, r, -Math.PI / 2, 0);
  shape.lineTo(x1, y1 - r);
  shape.absarc(x1 - r, y1 - r, r, 0, Math.PI / 2);
  shape.lineTo(x0 + r, y1);
  shape.absarc(x0 + r, y1 - r, r, Math.PI / 2, Math.PI);
  shape.lineTo(x0, y0 + r);
  shape.absarc(x0 + r, y0 + r, r, Math.PI, 1.5 * Math.PI);
  shape.closePath();
  return shape;
}

function hole(shape, x, y, r) {
  const cut = new THREE.Path();
  cut.absarc(x, y, r, 0, tau, true);
  shape.holes.push(cut);
}

// Reserve the bevel inside the nominal drawing dimensions, including depth.
function solid(shape, depth, bevel = 0, segments = 6) {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: depth - 2 * bevel, steps: 1, curveSegments: segments,
    bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel,
    bevelSegments: 3,
  });
  return geo.translate(0, 0, bevel - depth / 2);
}

// Print on the actual planar surface so lettering adds no STL shells or thickness.
// Padding keeps dark ink from bleeding onto the body in lower-resolution mipmaps.
function nameplate(part, id, front, cy, w, h, axis) {
  if (typeof document === 'undefined' || w < 14 || h < 4) return;
  const canvas = document.createElement('canvas');
  const width = 512, height = Math.round(width * h / w), pad = 48;
  canvas.width = width + 2 * pad;
  canvas.height = height + 2 * pad;
  const g = canvas.getContext('2d');
  if (!g) return;
  g.fillStyle = part.material.color.getStyle();
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.translate(pad, pad);
  g.fillStyle = '#263546';
  g.fillRect(5, 5, width - 10, height - 10);
  g.strokeStyle = '#96acbe';
  g.lineWidth = 2;
  g.strokeRect(12, 12, width - 24, height - 24);
  g.fillStyle = '#edf4fa';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = 'bold ' + Math.round(height * 0.43) + 'px Arial, sans-serif';
  g.fillText(id, width / 2, height * 0.4, width * 0.79);
  g.font = 'bold ' + Math.round(height * 0.145) + 'px Arial, sans-serif';
  g.fillStyle = '#c0d2df';
  g.fillText('CURRENT TRANSFORMER', width / 2, height * 0.73, width * 0.79);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const ink = part.material.clone();
  ink.color.set(0xffffff);
  ink.map = texture;
  part.material = ink;
  const geo = part.geometry;
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const onFace = j => Math.abs((axis === 'x' ? pos.getX(j) : -pos.getY(j)) - front) < 1e-4;
  const sx = width / (w * canvas.width), sy = height / (h * canvas.height);
  for (let i = 0; i < pos.count; i += 3) {
    const visible = onFace(i) && onFace(i + 1) && onFace(i + 2);
    for (let j = i; j < i + 3; j++) {
      if (visible) uv.setXY(j, 0.5 + (axis === 'x' ? pos.getY(j) : pos.getX(j)) * sx,
        0.5 + (pos.getZ(j) - cy) * sy);
      else uv.setXY(j, 0, 0);
    }
  }
}

// Turn one closed cross-section, including a radiused bore and two mould seams.
function annularCasting(R, r, depth) {
  const end = depth / 2;
  const edge = Math.min(2.1, (R - r) * 0.16, depth * 0.06);
  const profile = [];
  const point = (radius, x) => profile.push(new THREE.Vector2(radius, x));
  function quarter(radius, x, angle) {
    for (let i = 0; i <= 6; i++) {
      const t = angle + i * Math.PI / 12;
      point(radius + edge * Math.cos(t), x + edge * Math.sin(t));
    }
  }
  quarter(R - edge, -end + edge, -Math.PI / 2);
  const seam = end - Math.min(5, 0.2 * depth);
  for (const x of [-seam, seam]) {
    point(R, x - 0.55);
    point(R - 0.36, x - 0.17);
    point(R - 0.36, x + 0.17);
    point(R, x + 0.55);
  }
  quarter(R - edge, end - edge, 0);
  quarter(r + edge, end - edge, Math.PI / 2);
  quarter(r + edge, -end + edge, Math.PI);
  profile.push(profile[0].clone());
  const geo = new THREE.LatheGeometry(profile, 144);
  geo.rotateZ(-Math.PI / 2);
  const triangles = geo.toNonIndexed();
  geo.dispose();
  return triangles;
}

// A washer, socket floor and a chamfered hex head with a real cross recess.
// The local fastener axis is +Z. On LC terminals it is transformed to +X.
function fastenerPair(parent, mat, pitch, z, diameter, depth) {
  const head = new THREE.Group();
  const washer = new THREE.Shape();
  washer.absarc(0, 0, diameter / 2 - 0.13, 0, tau);
  hole(washer, 0, 0, diameter * 0.21);
  mesh(head, '垫圈', solid(washer, 0.6, 0.13, 16), mat.washer, 0, 0, 0.3);
  const floor = new THREE.Shape();
  floor.absarc(0, 0, diameter * 0.362, 0, tau);
  mesh(head, '螺钉座', solid(floor, 0.4, 0, 16), mat.recess, 0, 0, 0.8);
  const hex = new THREE.Shape();
  for (let i = 0; i < 6; i++) {
    const a = i * tau / 6;
    const radius = diameter * 0.39;
    hex[i ? 'lineTo' : 'moveTo'](radius * Math.cos(a), radius * Math.sin(a));
  }
  hex.closePath();
  const socket = new THREE.Path();
  const outline = [[-1, -3], [-1, -1], [-3, -1], [-3, 1], [-1, 1], [-1, 3],
    [1, 3], [1, 1], [3, 1], [3, -1], [1, -1], [1, -3]];
  outline.forEach(([a, b], i) => socket[i ? 'lineTo' : 'moveTo'](a * 0.75, b * 0.75));
  socket.closePath();
  hex.holes.push(socket);
  mesh(head, '螺钉', solid(hex, depth - 1, 0.22), mat.steel, 0, 0, (depth + 1) / 2);
  head.position.set(-pitch / 2, 0, z);
  const other = head.clone();
  other.position.x = pitch / 2;
  parent.add(head, other);
}

function terminals(root, mat, p, zc, r, mounted) {
  const radius = mounted ? p.term_rc || r + 12 : p.term_rc0 || r + 16;
  const angle = radians(mounted ? p.term_az : p.term_az0);
  const g = new THREE.Group();
  g.name = mounted ? '端子座' : '端子排';
  g.userData = { terminal: true, side: 1 };
  g.position.set(p.W_ax / 2, radius * Math.cos(angle),
    zc + (mounted ? -1 : p.term_up) * radius * Math.sin(angle));
  g.rotation.x = mounted ? radians(p.term_tilt) : 0;
  root.add(g);
  const face = new THREE.Group();
  face.setRotationFromMatrix(frontLC);
  g.add(face);
  mesh(face, '端子底座', solid(rectangle(29, 15, 2), 6, 0.5), mat.phenolic, 0, 0, 3);
  mesh(face, '隔片', solid(rectangle(1.8, 13.4, 0.7), 3.2, 0.22), mat.phenolic, 0, 0, 7.6);
  fastenerPair(face, mat, mounted ? p.term_stud_sp : 13, 6, 11, 4);
  if (mounted) {
    const mirrored = g.clone();
    mirrored.userData.side = -1;
    mirrored.position.y *= -1;
    mirrored.rotation.x *= -1;
    root.add(mirrored);
  }
}

function pedestal(root, mat, p, R) {
  const { plate_L: length, plate_W: width, plate_t: t, neck_w_bot, neck_t, H_core } = p;
  const bevel = 0.35;
  const plate = rectangle(width - bevel * 2, length - bevel * 2, 1.6);
  for (const sign of [-1, 1]) hole(plate, 0, sign * p.pitch_X / 2, 3.3 + bevel);
  mesh(root, '底板', solid(plate, t, bevel, 24), mat.base, 0, 0, t / 2);

  // Trace only the support below the cylindrical wall, not a second ring.
  const half = neck_w_bot / 2;
  const height = H_core - t;
  const angle = Math.atan2(-height, half) + Math.acos(Math.min(1, R / Math.hypot(half, height)));
  const profile = new THREE.Shape();
  profile.moveTo(-half, t);
  profile.lineTo(half, t);
  profile.lineTo(R * Math.cos(angle), H_core + R * Math.sin(angle));
  profile.absarc(0, H_core, R, angle, -Math.PI - angle, true);
  profile.closePath();
  mesh(root, '颈部', solid(profile, neck_t, 0, 36).applyMatrix4(frontLC), mat.resin);
}

function buildLC(root, mat, id, p) {
  const mounted = id === 'LC6-10';
  const R = p.D_out / 2, r = p.D_in / 2;
  const zc = mounted ? p.H_core : R + p.baseZ;
  const casting = mesh(root, '环体', annularCasting(R, r, p.W_ax), mat.resin, 0, 0, zc);
  const height = Math.min(11, (R - r) * 0.4);
  const labelRadius = (R + r) / 2;
  const chord = 2 * Math.sqrt(Math.max(0, (R - 2) ** 2 - (labelRadius + height / 2) ** 2));
  nameplate(casting, id, p.W_ax / 2, mounted ? labelRadius : -p.term_up * labelRadius,
    Math.min(chord, 3.3 * height), height, 'x');
  if (mounted) pedestal(root, mat, p, R);
  terminals(root, mat, p, zc, r, mounted);
}

function buildBH(root, mat, id, p) {
  const { W, H, THK, WIN_L, WIN_R, WIN_T, WIN_B, P, boxW, boxD, m6cc } = p;
  const hw = W / 2, hh = H / 2;
  const bottom = -hh, radius = 4;
  const housing = new THREE.Shape();
  housing.moveTo(-hw + radius, bottom);
  for (const center of [-0.31 * W, 0.31 * W]) {
    housing.lineTo(center - 6, bottom);
    housing.lineTo(center - 6, bottom + 5);
    housing.lineTo(center + 6, bottom + 5);
    housing.lineTo(center + 6, bottom);
  }
  housing.lineTo(hw - radius, bottom);
  housing.absarc(hw - radius, bottom + radius, radius, -Math.PI / 2, 0);
  // Integrate the overhanging top rim, so it never fills a corner hole.
  housing.lineTo(hw, hh - 5);
  housing.lineTo(hw + 5, hh - 5);
  housing.absarc(hw + 5, hh - 4, 1, -Math.PI / 2, 0);
  housing.lineTo(hw + 6, hh - 1);
  housing.absarc(hw + 5, hh - 1, 1, 0, Math.PI / 2);
  housing.lineTo(-hw - 5, hh);
  housing.absarc(-hw - 5, hh - 1, 1, Math.PI / 2, Math.PI);
  housing.lineTo(-hw - 6, hh - 4);
  housing.absarc(-hw - 5, hh - 4, 1, Math.PI, 1.5 * Math.PI);
  housing.lineTo(-hw, hh - 5);
  housing.lineTo(-hw, bottom + radius);
  housing.absarc(-hw + radius, bottom + radius, radius, Math.PI, 1.5 * Math.PI);
  housing.closePath();
  for (const i of [-1, 1]) {
    for (const j of [-1, 1]) hole(housing, i * (hw - P), j * (hh - P), 4);
  }
  const w = W - WIN_L - WIN_R, h = H - WIN_T - WIN_B;
  housing.holes.push(rectangle(w, h, 3, (WIN_L - WIN_R) / 2, (WIN_B - WIN_T) / 2));
  const body = mesh(root, '壳体', solid(housing, THK, 0, 28).applyMatrix4(frontBH), mat.resin, 0, 0, hh);
  const labelHeight = Math.min(18, WIN_T - 7);
  nameplate(body, id, THK / 2, hh - WIN_T / 2 - 1,
    Math.min(W * 0.48, labelHeight * 3.5), labelHeight, 'y');

  const bevel = 0.32;
  const box = rectangle(boxW - 2 * bevel, boxD - 2 * bevel, 1.6);
  box.holes.push(rectangle(20 + 2 * bevel, 26 + 2 * bevel, 1 + bevel));
  mesh(root, '接线盒', solid(box, 2.6, bevel), mat.trim, 0, 0, H + 1.3);
  fastenerPair(root, mat, m6cc, H + 2.6, 10, 2.4);
}

export function buildModel(id, p, scheme = 'engineering') {
  const root = new THREE.Group();
  const mat = materials(scheme === 'product');
  root.name = id;
  if (id === 'LC6-10' || id === 'LC3-10') buildLC(root, mat, id, p);
  else if (id === 'BH8-0.66/100') buildBH(root, mat, id, p);
  else throw new RangeError('未识别的互感器型号');
  root.updateMatrixWorld(true);
  return root;
}
