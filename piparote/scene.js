// Cena 3D: mesa, campo, balizas, bonecos e bola. Só desenha; não conhece regras nem rede.
import * as T from './three.module.min.js';
import { W, H, R, BR, GOAL, ZONE, AREA_W, AREA_D, teamOf, isKeeper } from './engine.js';

const M = 8;                             // margem do pano à volta do campo
const FOV = 35, TAN = Math.tan(FOV * Math.PI / 360);
const X = x => x - W / 2, Z = y => y - H / 2;
const KITS = [
  { shirt: '#d62828', sleeve: '#f7f7f2', shorts: '#f7f7f2', socks: '#d62828', gk: '#ffc21a', num: '#ffffff' },
  { shirt: '#1d4fb0', sleeve: '#8fd0ff', shorts: '#14316e', socks: '#8fd0ff', gk: '#a6e021', num: '#ffffff' },
];
const SKIN = ['#f0c39b', '#d99c6c', '#8d5a3a', '#e6b088', '#5e3a26'];
const HAIR = ['#2a1a10', '#5a3a1e', '#111111', '#a8752f', '#1d120b'];

function canvasTex(w, h, paint) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  paint(c.getContext('2d'));
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

/* ---------- Campo ---------- */

function paintPitch(c) {
  const k = 1024 / (W + 2 * M);
  c.scale(k, k); c.translate(M, M);
  c.fillStyle = '#1b6d43'; c.fillRect(-M, -M, W + 2 * M, H + 2 * M);
  for (let i = 0; i < 10; i++) { c.fillStyle = i % 2 ? '#1f7a4b' : '#25874f'; c.fillRect(0, i * H / 10, W, H / 10); }
  c.fillStyle = '#ffffff10'; c.fillRect(0, 0, W, ZONE); c.fillRect(0, H - ZONE, W, ZONE);
  for (let i = 0; i < 26000; i++) {      // trama do pano
    c.fillStyle = i % 2 ? '#ffffff0b' : '#0000000d';
    c.fillRect(-M + Math.random() * (W + 2 * M), -M + Math.random() * (H + 2 * M), 0.5, 0.16);
  }
  c.strokeStyle = c.fillStyle = '#f6f4e8e6'; c.lineWidth = 0.5;
  const line = (a, b, d, e) => { c.beginPath(); c.moveTo(a, b); c.lineTo(d, e); c.stroke(); };
  const arc = (x, y, r, a = 0, b = Math.PI * 2) => { c.beginPath(); c.arc(x, y, r, a, b); };
  c.strokeRect(0, 0, W, H);
  line(0, H / 2, W, H / 2); line(0, ZONE, W, ZONE); line(0, H - ZONE, W, H - ZONE);
  arc(W / 2, H / 2, 12); c.stroke(); arc(W / 2, H / 2, 0.8); c.fill();
  for (const [y, d] of [[0, 1], [H, -1]]) {
    c.strokeRect(W / 2 - AREA_W, y, 2 * AREA_W, AREA_D * d); c.strokeRect(W / 2 - 16, y, 32, 8 * d);
    arc(W / 2, y + 15 * d, 0.7); c.fill();
    arc(0, y, 3, d > 0 ? 0 : -Math.PI / 2, d > 0 ? Math.PI / 2 : 0); c.stroke();
    arc(W, y, 3, d > 0 ? Math.PI / 2 : Math.PI, d > 0 ? Math.PI : Math.PI * 1.5); c.stroke();
  }
}
function paintWood(c) {
  c.fillStyle = '#7a4a28'; c.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 900; i++) {
    c.fillStyle = i % 2 ? '#00000014' : '#ffd9a010';
    c.fillRect(0, Math.random() * 512, 512, 0.6 + Math.random() * 3);
  }
  c.fillStyle = '#0000004d'; for (let y = 0; y < 512; y += 128) c.fillRect(0, y, 512, 2);
}

function buildTable(scene) {
  const plane = (w, h, y, mat) => {
    const m = new T.Mesh(new T.PlaneGeometry(w, h), mat);
    m.rotation.x = -Math.PI / 2; m.position.y = y; m.receiveShadow = true; scene.add(m);
  };
  const wood = canvasTex(512, 512, paintWood); wood.wrapS = wood.wrapT = T.RepeatWrapping; wood.repeat.set(3, 4);
  plane(280, 340, -0.6, new T.MeshStandardMaterial({ map: wood, roughness: 0.6 }));
  const tw = W + 2 * M, th = H + 2 * M;
  plane(tw, th, 0, new T.MeshStandardMaterial({ map: canvasTex(1024, Math.round(1024 * th / tw), paintPitch), roughness: 1 }));
  const rail = new T.MeshStandardMaterial({ color: '#f1ead6', roughness: 0.55 });
  for (const [w, d, x, z] of [[tw + 3, 1.5, 0, -th / 2 - 0.75], [tw + 3, 1.5, 0, th / 2 + 0.75], [1.5, th, -tw / 2 - 0.75, 0], [1.5, th, tw / 2 + 0.75, 0]]) {
    const m = new T.Mesh(new T.BoxGeometry(w, 2.8, d), rail);
    m.position.set(x, 0.8, z); m.castShadow = m.receiveShadow = true; scene.add(m);
  }
}

function buildGoal(scene, side) {
  const g = new T.Group(), h = 10.5, back = 5.5, top = 2.5;
  const white = new T.MeshStandardMaterial({ color: '#ffffff', roughness: 0.35 });
  const bar = (a, b, r) => {
    const v = new T.Vector3().subVectors(b, a), m = new T.Mesh(new T.CylinderGeometry(r, r, v.length(), 12), white);
    m.position.copy(a).addScaledVector(v, 0.5); m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), v.normalize());
    m.castShadow = true; g.add(m);
  };
  const V = (x, y, z) => new T.Vector3(x, y, z);
  for (const s of [-GOAL, GOAL]) { bar(V(s, 0, 0), V(s, h, 0), 0.55); bar(V(s, 0.2, 0), V(s, 0.2, back), 0.22); bar(V(s, h, 0), V(s, h, top), 0.22); bar(V(s, h, top), V(s, 0.2, back), 0.22); }
  bar(V(-GOAL, h, 0), V(GOAL, h, 0), 0.55); bar(V(-GOAL, 0.2, back), V(GOAL, 0.2, back), 0.22);
  const p = [], seg = (...n) => p.push(...n), depth = y => back + (top - back) * y / h;
  for (let x = -GOAL; x <= GOAL; x += 1.5) { seg(x, 0, back, x, h, top); seg(x, h, 0, x, h, top); }
  for (let y = 0; y <= h; y += 1.5) { seg(-GOAL, y, depth(y), GOAL, y, depth(y)); for (const s of [-GOAL, GOAL]) seg(s, y, 0, s, y, depth(y)); }
  for (let z = 0; z <= back; z += 1.4) for (const s of [-GOAL, GOAL]) seg(s, 0, z, s, z <= top ? h : h * (back - z) / (back - top), z);
  for (let z = 0; z <= top; z += 1.25) seg(-GOAL, h, z, GOAL, h, z);
  const net = new T.BufferGeometry(); net.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.add(new T.LineSegments(net, new T.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.5 })));
  g.position.z = side === 0 ? H / 2 : -H / 2;
  if (side === 1) g.rotation.y = Math.PI;
  scene.add(g);
}

/* ---------- Bonecos ---------- */

// Junta várias peças coloridas numa só geometria, para cada boneco custar um único desenho.
function merge(parts) {
  const pos = [], nor = [], col = [], c = new T.Color(), m = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler();
  for (const { g, color, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1] } of parts) {
    const n = g.toNonIndexed();
    n.applyMatrix4(m.compose(new T.Vector3(...p), q.setFromEuler(e.set(...r)), new T.Vector3(...s)));
    pos.push(...n.attributes.position.array); nor.push(...n.attributes.normal.array);
    c.set(color); for (let i = 0; i < n.attributes.position.count; i++) col.push(c.r, c.g, c.b);
  }
  const out = new T.BufferGeometry();
  out.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  return out;
}

function figureGeometry(i) {
  const k = KITS[teamOf(i)], gk = isKeeper(i), skin = SKIN[(i * 7) % 5], hair = HAIR[(i * 3) % 5];
  const shirt = gk ? k.gk : k.shirt, sleeve = gk ? k.gk : k.sleeve, shorts = gk ? '#222222' : k.shorts, socks = gk ? k.gk : k.socks;
  const cyl = (a, b, h) => new T.CylinderGeometry(a, b, h, 14), ball = r => new T.SphereGeometry(r, 16, 12);
  const lathe = pts => new T.LatheGeometry(pts.map(([x, y]) => new T.Vector2(x, y)), 36);
  const parts = [
    { g: lathe([[0, 0.02], [2, 0.02], [2.75, 0.5], [R, 1], [R, 1.35], [2.6, 1.6]]), color: '#f6f3e8' },
    { g: lathe([[2.6, 1.58], [2.2, 1.85], [1.4, 2.05], [0, 2.1]]), color: gk ? k.gk : k.shirt },
    { g: ball(1), color: shorts, p: [0, 5.55, 0], s: [1.12, 0.62, 0.74] },
    { g: cyl(1.22, 0.96, 2.3), color: shirt, p: [0, 6.8, 0], s: [1, 1, 0.64] },
    { g: ball(1), color: shirt, p: [0, 7.9, 0], s: [1.3, 0.5, 0.78] },
    { g: cyl(0.36, 0.42, 0.7), color: skin, p: [0, 8.45, 0] },
    { g: ball(0.76), color: skin, p: [0, 9.3, -0.05], s: [0.92, 1.12, 1] },
    { g: new T.SphereGeometry(0.83, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52), color: hair, p: [0, 9.42, 0.08], r: [0.42, 0, 0] },
    { g: ball(0.14), color: skin, p: [0, 9.25, -0.8] },
  ];
  for (const s of [-1, 1]) {
    const z = gk ? 0 : s * 0.42, x = s * (gk ? 0.8 : 0.56);          // um pé à frente, como em corrida
    parts.push(
      { g: ball(1), color: '#17171a', p: [x, 2.35, z - 0.25], s: [0.4, 0.33, 0.78] },
      { g: cyl(0.4, 0.3, 1.5), color: socks, p: [x, 3.2, z] },
      { g: cyl(0.44, 0.38, 0.9), color: skin, p: [x * 0.98, 4.2, z * 0.8] },
      { g: cyl(0.6, 0.66, 1.2), color: shorts, p: [x * 0.95, 5.05, z * 0.5] },
    );
    if (gk) parts.push(
      { g: cyl(0.34, 0.4, 1.5), color: sleeve, p: [s * 1.75, 8.25, -0.1], r: [0, 0, -s * 1.0] },
      { g: cyl(0.28, 0.33, 1.6), color: sleeve, p: [s * 2.65, 9.25, -0.25], r: [0, 0, -s * 0.45] },
      { g: ball(0.5), color: '#ffffff', p: [s * 3.05, 10.2, -0.3], s: [0.9, 1.15, 0.7] },
    ); else parts.push(
      { g: cyl(0.36, 0.42, 1.2), color: sleeve, p: [s * 1.5, 7.4, 0], r: [0, 0, s * 0.42] },
      { g: cyl(0.24, 0.29, 1.4), color: skin, p: [s * 1.9, 6.3, s * 0.3], r: [s * 0.55, 0, s * 0.18] },
      { g: ball(0.3), color: skin, p: [s * 2.02, 5.6, s * 0.72] },
    );
  }
  return merge(parts);
}

function buildFigures(scene) {
  const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.38 });
  const figs = [];
  for (let i = 0; i < 22; i++) {
    const lean = new T.Group(), body = new T.Mesh(figureGeometry(i), mat);
    body.castShadow = body.receiveShadow = true;
    const n = (i % 11) + 1;
    const tex = canvasTex(64, 64, c => { c.font = '900 50px system-ui,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = isKeeper(i) ? '#1a1a1a' : KITS[teamOf(i)].num; c.fillText(n, 32, 35); });
    const num = new T.Mesh(new T.PlaneGeometry(1.7, 1.7), new T.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.6 }));
    num.position.set(0, 7, 0.81); num.rotation.x = -0.09; body.add(num);
    if (teamOf(i) === 1) body.rotation.y = Math.PI;
    if (isKeeper(i)) {
      const rod = new T.Mesh(new T.CylinderGeometry(0.28, 0.28, 17, 10), new T.MeshStandardMaterial({ color: '#33363b', metalness: 0.5, roughness: 0.4 }));
      rod.rotation.x = Math.PI / 2; rod.position.set(0, 0.75, 10); rod.castShadow = true; body.add(rod);
    }
    lean.add(body); scene.add(lean);
    figs.push({ o: lean, x: null, y: null, lx: 0, lz: 0, vx: 0, vz: 0 });
  }
  return figs;
}

function ballTexture() {                 // pentágonos e hexágonos calculados na esfera
  const f = (1 + Math.sqrt(5)) / 2, pent = [], hex = [], unit = v => { const l = Math.hypot(...v); return v.map(n => n / l); };
  for (const a of [-1, 1]) for (const b of [-1, 1]) {
    pent.push(unit([0, a, b * f]), unit([a, b * f, 0]), unit([b * f, 0, a]));
    hex.push(unit([0, a / f, b * f]), unit([a / f, b * f, 0]), unit([b * f, 0, a / f]));
    for (const c of [-1, 1]) hex.push(unit([a, b, c]));
  }
  return canvasTex(512, 256, c => {
    const im = c.createImageData(512, 256);
    for (let j = 0; j < 256; j++) for (let i = 0; i < 512; i++) {
      const th = (j + 0.5) / 256 * Math.PI, ph = (i + 0.5) / 512 * Math.PI * 2;
      const d = [-Math.cos(ph) * Math.sin(th), Math.cos(th), Math.sin(ph) * Math.sin(th)];
      let a = 9, b = 9, black = false;
      const see = (v, off, p) => { const g = Math.acos(Math.min(1, v[0] * d[0] + v[1] * d[1] + v[2] * d[2])) + off; if (g < a) { b = a; a = g; black = p; } else if (g < b) b = g; };
      for (const v of pent) see(v, 0.05, true); for (const v of hex) see(v, 0, false);
      const shade = black ? 28 : b - a < 0.035 ? 120 : 250, o = (j * 512 + i) * 4;
      im.data[o] = im.data[o + 1] = im.data[o + 2] = shade; im.data[o + 3] = 255;
    }
    c.putImageData(im, 0, 0);
  });
}

/* ---------- Cena ---------- */

export function createScene(canvas) {
  const gl = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene(); scene.background = new T.Color('#1c1613');
  scene.fog = new T.Fog('#1c1613', 420, 900);
  const camera = new T.PerspectiveCamera(FOV, 1, 4, 1600);
  scene.add(new T.HemisphereLight('#fff6e6', '#4a5a48', 1.7));
  const sun = new T.DirectionalLight('#fff3dc', 2.3);
  sun.position.set(-55, 120, 35); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -95, right: 95, top: 95, bottom: -95, near: 20, far: 260 });
  sun.shadow.normalBias = 0.12; scene.add(sun);

  buildTable(scene); buildGoal(scene, 0); buildGoal(scene, 1);
  const figs = buildFigures(scene);
  const ball = new T.Mesh(new T.SphereGeometry(BR, 32, 20), new T.MeshStandardMaterial({ map: ballTexture(), roughness: 0.35 }));
  ball.castShadow = true; scene.add(ball);
  let bx = null, by = null;

  const flat = (geo, n, color) => {
    geo.rotateX(-Math.PI / 2);
    const m = new T.InstancedMesh(geo, new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false }), n);
    m.frustumCulled = false; m.count = 0; scene.add(m); return m;
  };
  const rings = flat(new T.RingGeometry(R + 0.15, R + 0.85, 40), 22, '#ffc93c');
  const dots = flat(new T.CircleGeometry(0.6, 16), 60, '#ffffff');
  const power = flat(new T.RingGeometry(R + 1.1, R + 2, 48, 1, Math.PI / 2, -Math.PI * 2), 1, '#ffffff');
  power.material.side = T.DoubleSide;
  const mt = new T.Matrix4(), axis = new T.Vector3(), v3 = new T.Vector3();
  let w = 1, h = 1;

  const place = c => {
    const g = c.dist * Math.cos(c.pitch);
    camera.position.set(c.x + g * Math.sin(c.yaw), c.dist * Math.sin(c.pitch), c.z + g * Math.cos(c.yaw));
    camera.lookAt(c.x, 0, c.z); camera.updateMatrixWorld();
  };
  const screen = (x, y, z) => { v3.set(x, y, z).project(camera); return [(v3.x + 1) * w / 2, (1 - v3.y) * h / 2]; };

  return {
    resize(nw, nh) { w = nw; h = nh; gl.setPixelRatio(Math.min(2, devicePixelRatio || 1)); gl.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); },
    place,
    screen: (x, y, up) => screen(X(x), up, Z(y)),
    unitsPerPixel: dist => 2 * dist * TAN / h,
    nearDist: () => Math.max(54 / (2 * TAN * w / h), 60 / (2 * TAN)),
    // Distância e centro que fazem caber a mesa toda, para a rotação atual.
    fit(yaw, pitch) {
      const tx = TAN * w / h * 0.97, ty = TAN * 0.95, sp = Math.sin(pitch), cp = Math.cos(pitch), sy = Math.sin(yaw), cy = Math.cos(yaw);
      const pts = [];
      for (const x of [-W / 2 - 4, W / 2 + 4]) for (const z of [-H / 2 - 7, H / 2 + 7]) for (const y of [0, 9]) pts.push([x * cy - z * sy, -x * sy - z * cy, y]);
      let best = null;
      for (let s = -50; s <= 50; s += 1) {
        let d = 0;
        for (const [r, f0, y] of pts) {
          const f = f0 - s, up = f * sp + y * cp, dep = f * cp - y * sp;  // profundidade = d + dep
          d = Math.max(d, Math.abs(r) / tx - dep, Math.abs(up) / ty - dep);
        }
        let hi = -9, lo = 9;               // centra na vertical
        for (const [, f0, y] of pts) { const f = f0 - s, v = (f * sp + y * cp) / (d + f * cp - y * sp); hi = Math.max(hi, v); lo = Math.min(lo, v); }
        const off = Math.abs(hi + lo);
        if (!best || off < best.off) best = { off, dist: d, x: -sy * s, z: -cy * s };
      }
      return best;
    },
    // r: posições; playable(i): figura que se pode jogar; aim: { i, path, power } ou null
    update(r, dt, playable, aim) {
      let n = 0;
      for (let i = 0; i < 22; i++) {
        const f = figs[i], x = r[2 * i], y = r[2 * i + 1];
        const jump = f.x === null || Math.hypot(x - f.x, y - f.y) > 6;
        const sx = jump || !dt ? 0 : (x - f.x) / dt, sz = jump || !dt ? 0 : (y - f.y) / dt;
        f.x = x; f.y = y;
        // inclina com a velocidade e balança ao parar, como um sempre-em-pé
        const st = Math.min(dt, 0.03), lim = a => Math.max(-0.32, Math.min(0.32, a));
        if (!isKeeper(i)) {
          f.vx += ((lim(sx * 0.006) - f.lx) * 160 - f.vx * 7) * st; f.vz += ((lim(sz * 0.006) - f.lz) * 160 - f.vz * 7) * st;
          f.lx = lim(f.lx + f.vx * st); f.lz = lim(f.lz + f.vz * st);
        }
        f.o.position.set(X(x), 0, Z(y)); f.o.rotation.set(-f.lz, 0, f.lx);
        if (playable(i) && !(aim && aim.i === i)) rings.setMatrixAt(n++, mt.makeTranslation(X(x), 0.07, Z(y)));
      }
      rings.count = aim ? 0 : n; rings.instanceMatrix.needsUpdate = true;

      const x = r[44], y = r[45];
      if (bx !== null) { const dx = x - bx, dz = y - by, d = Math.hypot(dx, dz); if (d > 1e-4 && d < 6) ball.rotateOnWorldAxis(axis.set(dz / d, 0, -dx / d), d / BR); }
      bx = x; by = y; ball.position.set(X(x), BR, Z(y));

      dots.count = power.count = 0;
      if (aim) {
        const color = aim.power > 0.8 ? '#ff6a45' : '#ffe07a';
        aim.path.slice(0, 60).forEach(([px, py], k) => dots.setMatrixAt(k, mt.makeTranslation(X(px), 0.1, Z(py))));
        dots.count = Math.min(60, aim.path.length); dots.instanceMatrix.needsUpdate = true; dots.material.color.set(color);
        power.setMatrixAt(0, mt.makeTranslation(X(r[2 * aim.i]), 0.09, Z(r[2 * aim.i + 1])));
        power.instanceMatrix.needsUpdate = true; power.material.color.set(color);
        power.geometry.setDrawRange(0, 6 * Math.max(1, Math.round(48 * aim.power))); power.count = 1;
      }
    },
    render(c) { place(c); gl.render(scene, camera); },
    info: () => gl.info.render,
  };
}
