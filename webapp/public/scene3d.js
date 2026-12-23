// NGÃ TƯ 3D: dựng sa bàn và di chuyển xe theo dữ liệu cảm biến.
// Tỉ lệ: 1 cm sa bàn = 0.5 đơn vị (làn đo 35 cm = 17.5 đơn vị).
import * as THREE from 'three';
import { OrbitControls } from '/vendor/OrbitControls.js';
import { RoundedBoxGeometry } from '/vendor/RoundedBoxGeometry.js';

const HALF = 3.75;            // nửa bề rộng đường
const LINE = HALF + 1;        // vạch dừng cách tâm ngã tư
const EDGE = 27;              // mép sa bàn
const CAR_LEN = 3, SLOT = 4.2, FIRST = 0.5, SPAWN = EDGE - LINE - CAR_LEN;
const BEHIND = 8;             // xe 115 chờ sau hàng xe khi đèn đỏ
const COLORS = { A: [0x3987e5, 0x6aabf1, 0x2370cd], B: [0xe76624, 0xf4925c, 0xc9531a] };
const LAMP = { red: 0xff3b40, yellow: 0xffb81f, green: 0x1fdc4a };

const box = (w, h, d, r = 0.1) => new RoundedBoxGeometry(w, h, d, 3, r);
const mat = (color, extra) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...extra });
function mesh(geo, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  return m;
}

// Nhãn chữ luôn quay về phía người xem; labelScale phóng to nhãn khi khung hình nhỏ để vẫn đọc được
let labelScale = 1;
function label(text, { bg = 'rgba(8,20,46,.88)', fg = '#ffffff', height = 1.1 } = {}) {
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
  const font = '600 44px "Segoe UI", system-ui, sans-serif';
  ctx.font = font;
  canvas.width = Math.ceil(ctx.measureText(text).width) + 48; canvas.height = 72;
  ctx.font = font; ctx.fillStyle = bg;
  ctx.beginPath(); ctx.roundRect(0, 0, canvas.width, 72, 18); ctx.fill();
  ctx.fillStyle = fg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, canvas.width / 2, 38);
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false }));
  s.scale.set(height * labelScale * canvas.width / 72, height * labelScale, 1);
  s.renderOrder = 5;
  return s;
}
const dropLabel = s => { s.material.map.dispose(); s.material.dispose(); s.removeFromParent(); };

// ---------- Mô hình xe (đầu xe hướng +z) ----------
const G = {
  body: box(1.5, 0.62, CAR_LEN, 0.22), cabin: box(1.26, 0.55, 1.55, 0.2),
  wheel: new THREE.CylinderGeometry(0.3, 0.3, 0.22, 18).rotateZ(Math.PI / 2),
  lamp: new THREE.SphereGeometry(0.12, 10, 8), van: box(1.6, 1.25, 2.2, 0.16), vanNose: box(1.5, 0.75, 1, 0.18),
  crossA: new THREE.BoxGeometry(0.85, 0.05, 0.26), crossB: new THREE.BoxGeometry(0.26, 0.05, 0.85),
  siren: box(0.5, 0.2, 0.3, 0.06),
};
const M = {
  glass: mat(0x0d1a33, { roughness: 0.15, metalness: 0.4 }), tire: mat(0x10141f), white: mat(0xf3f6fc),
  redCross: mat(0xe5383b), head: mat(0xffffff, { emissive: 0xfff2c4, emissiveIntensity: 1.4 }),
  tail: mat(0x8a1111, { emissive: 0xff2020, emissiveIntensity: 0.8 }), violator: mat(0xff2f3a, { emissive: 0xff1020, emissiveIntensity: 0.55 }),
};
const paint = { A: COLORS.A.map(c => mat(c, { roughness: 0.35 })), B: COLORS.B.map(c => mat(c, { roughness: 0.35 })) };

function chassis(group) {
  for (const x of [-0.7, 0.7]) for (const z of [-0.95, 0.95]) group.add(mesh(G.wheel, M.tire, x, 0.3, z));
  for (const x of [-0.5, 0.5]) group.add(mesh(G.lamp, M.head, x, 0.6, 1.46), mesh(G.lamp, M.tail, x, 0.6, -1.46));
}
function makeCar(lane) {
  const g = new THREE.Group();
  g.userData.body = mesh(G.body, paint[lane][Math.floor(Math.random() * 3)], 0, 0.62, 0);
  g.add(g.userData.body, mesh(G.cabin, M.glass, 0, 1.12, -0.15));
  chassis(g);
  return g;
}
function makeAmbulance() {
  const g = new THREE.Group();
  g.add(mesh(G.van, M.white, 0, 1.05, -0.4), mesh(G.vanNose, M.white, 0, 0.75, 1),
    mesh(G.crossA, M.redCross, 0, 1.7, -0.7), mesh(G.crossB, M.redCross, 0, 1.7, -0.7));
  chassis(g);
  const l = mesh(G.siren, mat(0xff2030, { emissive: 0xff2030 }), -0.35, 1.8, 0.45);
  const r = mesh(G.siren, mat(0x2b7bff, { emissive: 0x2b7bff }), 0.35, 1.8, 0.45);
  const tag = label('XE 115', { bg: '#d92d3a' }); tag.position.y = 3.2;
  g.add(l, r, tag);
  g.userData = { sirens: [l.material, r.material], tag };
  return g;
}

export function createScene(host) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  host.append(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 1, 250);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(-3.5, 0, -3);
  controls.enableDamping = true;
  controls.enableZoom = controls.enablePan = false;     // không cản cuộn trang
  controls.minPolarAngle = 0.35; controls.maxPolarAngle = 1.25;

  scene.add(new THREE.HemisphereLight(0xbcd4ff, 0x14264d, 1.7));
  const sun = new THREE.DirectionalLight(0xffffff, 2.3);
  sun.position.set(18, 34, 14);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -36, right: 36, top: 36, bottom: -36, far: 90 });
  sun.shadow.bias = -0.0006;
  scene.add(sun);

  // ---------- Mặt đường ----------
  const asphalt = mat(0x33415f, { roughness: 0.95 }), white = mat(0xe9eef9, { roughness: 0.9 });
  const flat = (w, d, material, x, z, y) => {
    const m = mesh(new THREE.BoxGeometry(w, 0.04, d), material, x, y, z); m.castShadow = false; scene.add(m); return m;
  };
  scene.add(mesh(box(EDGE * 2, 1.4, EDGE * 2, 0.5), mat(0x1d3158), 0, -0.72, 0));
  flat(HALF * 2, EDGE * 2, asphalt, 0, 0, 0);
  flat(EDGE * 2, HALF * 2, asphalt, 0, 0, 0.005);
  for (let i = LINE + 1.4; i < EDGE - 1; i += 2.6) {
    for (const s of [-1, 1]) { flat(0.14, 1.4, white, 0, s * i, 0.03); flat(1.4, 0.14, white, s * i, 0, 0.03); }
  }
  flat(HALF - 0.2, 0.4, white, -HALF / 2, -LINE, 0.03);
  flat(0.4, HALF - 0.2, white, -LINE, HALF / 2, 0.03);

  // Bốn góc: vỉa hè, nhà, cây
  const curb = mat(0x2b4577), trunk = mat(0x5b4636), leaf = mat(0x2f9e6b), size = EDGE - HALF - 0.5;
  const houses = [mat(0x3d5f9e), mat(0x4a70b5), mat(0x34548e)];
  const lit = mat(0xffdf9a, { emissive: 0xffcf70, emissiveIntensity: 0.7 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const c = HALF + 0.5 + size / 2;
    scene.add(mesh(box(size, 0.3, size, 0.12), curb, sx * c, 0.1, sz * c));
    // Góc gần người xem chỉ trồng cây để không che đường
    const near = sx === 1 && sz === 1;
    const spots = near ? [] : [[13, 13, 5], [20.5, 13.5, 3.4], [14, 20.5, 4]];
    spots.forEach(([x, z, h], i) => {
      scene.add(mesh(box(4.4, h, 4.4, 0.15), houses[i], sx * x, h / 2 + 0.2, sz * z));
      for (let y = 1.2; y < h - 0.3; y += 1.2) for (const o of [-1.2, 0, 1.2]) {
        scene.add(mesh(new THREE.BoxGeometry(0.6, 0.55, 0.06), lit, sx * x + o, y + 0.2, sz * z + 2.21));
      }
    });
    for (const [x, z] of near ? [[8, 8], [13, 9], [9, 14], [16, 16], [21, 10], [10, 21]] : [[8.2, 8.2], [9, 17], [17, 8.6]]) {
      scene.add(mesh(new THREE.CylinderGeometry(0.16, 0.2, 1, 8), trunk, sx * x, 0.7, sz * z),
        mesh(new THREE.IcosahedronGeometry(1.05, 1), leaf, sx * x, 1.9, sz * z));
    }
  }

  // ---------- Đèn giao thông ----------
  function trafficLight(x, z, name) {
    const g = new THREE.Group(); g.position.set(x, 0.2, z);
    g.add(mesh(new THREE.CylinderGeometry(0.13, 0.16, 3, 12), mat(0x8fa3c9), 0, 1.5, 0), mesh(box(1.1, 3, 0.7, 0.2), mat(0x0a1226), 0, 4.3, 0));
    const bulbs = {};
    ['red', 'yellow', 'green'].forEach((c, i) => {
      const m = mat(0x1c2740, { emissive: LAMP[c], emissiveIntensity: 0 });
      g.add(mesh(new THREE.SphereGeometry(0.39, 20, 14), m, 0, 5.2 - i * 0.9, 0.16));
      bulbs[c] = m;
    });
    scene.add(g);
    let text = null, sprite = null;
    return (red, yellow, green, digit) => {
      Object.entries({ red, yellow, green }).forEach(([c, on]) => { bulbs[c].emissiveIntensity = on ? 1.7 : 0; bulbs[c].color.set(on ? LAMP[c] : 0x1c2740); });
      const next = digit >= 0 ? `${name}  ${digit}` : name;
      if (next === text) return;
      if (sprite) dropLabel(sprite);
      text = next; sprite = label(next, { height: 1.5 }); sprite.position.y = 7; g.add(sprite);
    };
  }
  const setLightA = trafficLight(-HALF - 1.2, -LINE - 0.4, 'Làn A');
  const setLightB = trafficLight(-HALF - 0.6, HALF + 1.3, 'Làn B');

  // ---------- Cảm biến: trụ + tia, sáng vàng khi phát hiện ----------
  function sensor(lane, dist, name) {
    const g = new THREE.Group(), head = mat(0x3b5b98, { emissive: 0xffc22e, emissiveIntensity: 0 });
    const ray = new THREE.MeshBasicMaterial({ color: 0x5f8fe0, transparent: true, opacity: 0.35 });
    const beam = new THREE.Mesh(new THREE.BoxGeometry(HALF, 0.07, 0.12), ray); beam.position.set(HALF / 2 + 0.4, 0.75, 0);
    const tag = label(name, { height: 0.95 }); tag.position.set(lane === 'A' ? HALF + 2 : -2, 0.9, 0);
    g.add(mesh(box(0.55, 1.1, 0.55, 0.1), head, 0, 0.7, 0), beam, tag);
    if (lane === 'A') g.position.set(-HALF - 0.4, 0, -LINE - dist);
    else { g.position.set(-LINE - dist, 0, HALF + 0.4); g.rotation.y = Math.PI / 2; }
    scene.add(g);
    return on => { head.emissiveIntensity = on ? 1.3 : 0; ray.color.set(on ? 0xffc22e : 0x5f8fe0); ray.opacity = on ? 0.95 : 0.35; };
  }
  const sensors = {
    irA1: sensor('A', 7.5, 'IR1'), irA2: sensor('A', 14.5, 'IR2'),
    irB: sensor('B', 3.3, 'IR3'), us: sensor('B', 17.5, 'Siêu âm'),
  };

  // ---------- Xe ----------
  // s = khoảng cách từ đầu xe tới vạch dừng (âm = đã vượt vạch)
  const lanes = { A: { queue: [], want: 0, open: false, cool: 0 }, B: { queue: [], want: 0, open: false, cool: 0 } };
  const moving = [], fading = [];
  let ambulance = null, ambulanceWanted = false, night = false, blink = null;

  function place(v) {
    const p = LINE + v.s + CAR_LEN / 2;
    if (v.lane === 'A') v.obj.position.set(-v.side, 0, -p);
    else { v.obj.position.set(-p, 0, v.side); v.obj.rotation.y = Math.PI / 2; }
  }
  function spawn(lane, s, obj = makeCar(lane), side = 2.75) {
    const v = { lane, s, side, obj, speed: 7, grow: 0 };
    obj.scale.setScalar(0.01); place(v); scene.add(obj);
    return v;
  }
  const leave = v => { v.speed = Math.max(2, v.speed * 0.3); moving.push(v); };
  const approach = (v, target, dt) => {
    const gap = v.s - target;
    v.speed = Math.min(12, Math.max(0, gap) * 2.6 + 0.4);
    v.s = gap > 0 ? Math.max(target, v.s - v.speed * dt) : v.s;
  };

  function stepLane(name, dt) {
    const L = lanes[name];
    L.cool -= dt;
    const front = L.queue[0];
    // Đèn xanh: xe đầu hàng lần lượt đi qua ngã tư
    // Nhường khi còn xe của làn kia trong ngã tư (vượt đèn đỏ, xe 115)
    const blocked = moving.some(v => v.lane !== name && v.s < 1 && v.s > -(HALF * 2 + CAR_LEN));
    if (L.open && !blocked && front && front.s < FIRST + 0.6 && L.cool <= 0) { leave(L.queue.shift()); L.cool = 0.95; }
    // Cảm biến báo vơi xe khi đèn chưa xanh: xe cuối hàng rời khỏi hình
    if (!L.open && L.queue.length > L.want) fading.push(L.queue.pop());
    const last = L.queue.at(-1);
    if (L.queue.length < L.want && (!last || last.s < SPAWN - SLOT)) L.queue.push(spawn(name, SPAWN));
    L.queue.forEach((v, i) => approach(v, FIRST + i * SLOT, dt));
  }

  function step(dt, now) {
    stepLane('A', dt); stepLane('B', dt);

    if (ambulanceWanted && !ambulance) ambulance = spawn('A', SPAWN, makeAmbulance(), 0.95);
    if (ambulance) {
      if (ambulanceWanted) {
        // Chạy nhanh tới sau hàng xe; đèn xanh thì nhích dần tới vạch, đợi RFID #2 báo đã qua mới chạy hẳn
        const fast = Math.min(12, (ambulance.s - BEHIND) * 2.6), creep = lanes.A.open && ambulance.s > FIRST ? 1 : 0;
        ambulance.s -= Math.max(fast, creep) * dt;
      } else { ambulance.speed = 7; moving.push(ambulance); ambulance = null; }
    }
    for (const v of [...lanes.A.queue, ...lanes.B.queue, ...moving, ...(ambulance ? [ambulance] : [])]) {
      if (v.grow < 1) { v.grow = Math.min(1, v.grow + dt * 4); v.obj.scale.setScalar(v.grow); }
      const sirens = v.obj.userData.sirens;
      if (sirens) { const on = Math.floor(now / 180) % 2; sirens[0].emissiveIntensity = on ? 3 : 0.1; sirens[1].emissiveIntensity = on ? 0.1 : 3; }
    }
    for (let i = moving.length - 1; i >= 0; i--) {
      const v = moving[i];
      v.speed = Math.min(12, v.speed + 9 * dt);
      v.s -= v.speed * dt;
      if (v.s < -(LINE + EDGE - 1)) { moving.splice(i, 1); fading.push(v); }
    }
    for (let i = fading.length - 1; i >= 0; i--) {
      const v = fading[i], k = v.obj.scale.x - dt * 4;
      if (k > 0.02) { v.obj.scale.setScalar(k); continue; }
      if (v.obj.userData.tag) dropLabel(v.obj.userData.tag);
      v.obj.userData.sirens?.forEach(m => m.dispose());
      v.obj.removeFromParent(); fading.splice(i, 1);
    }
    for (const v of [...lanes.A.queue, ...lanes.B.queue, ...moving, ...(ambulance ? [ambulance] : [])]) place(v);
  }

  function resize() {
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    // Khung hẹp thì lùi camera để vẫn thấy cả hai làn, khung rộng thì tiến lại gần
    const far = 62 * Math.max(0.86, 1.35 / camera.aspect);
    const dir = new THREE.Vector3(0.42, 0.78, 0.88).normalize();
    camera.position.copy(controls.target).addScaledVector(dir, far);
    camera.updateProjectionMatrix();
    const px = h / (2 * far * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));   // số điểm ảnh trên 1 đơn vị
    const next = Math.min(1.8, Math.max(1, 20 / px));
    scene.traverse(o => { if (o.isSprite) o.scale.multiplyScalar(next / labelScale); });
    labelScale = next;
  }
  new ResizeObserver(resize).observe(host);
  resize();

  let last = performance.now();
  renderer.setAnimationLoop(now => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!host.clientWidth) return;       // đang ở màn hình khác
    step(dt, now);
    // Thiết bị báo trạng thái thưa hơn nhịp nháy nên web tự nháy đều
    if (night && blink !== (blink = now % 1200 < 600)) { setLightA(false, blink, false, -2); setLightB(false, blink, false, -2); }
    controls.update();
    renderer.render(scene, camera);
  });

  return {
    update(d) {
      const cars = cm => Math.min(4, Math.round((Number(cm) || 0) / 8));
      const a = cars(d.queueACm), b = cars(d.queueBCm);
      lanes.A.want = a || (d.irA2 ? 1 : 0);                                  // IR2 sáng một mình = 1 xe lẻ
      lanes.B.want = b || (d.irB ? 1 : 0);
      lanes.A.open = !!d.aGreen; lanes.B.open = !!d.bGreen;
      ambulanceWanted = !!d.emergencyActive;
      night = d.state === 'NIGHT_BLINK';
      if (!night) {
        blink = null;
        setLightA(d.aRed, d.aYellow, d.aGreen, d.dispA ?? -2);
        setLightB(d.bRed, d.bYellow, d.bGreen, d.dispB ?? -2);
      }
      sensors.irA1(d.irA1); sensors.irA2(d.irA2); sensors.irB(d.irB);
      sensors.us(Number(d.usDistBCm) <= 35);
    },
    // Xe vượt đèn đỏ: tô đỏ, gắn biển số, chạy thẳng qua ngã tư
    violation(plate) {
      const L = lanes.A;
      const v = L.queue[0]?.s < 3 ? L.queue.shift() : spawn('A', 5);
      v.obj.userData.body.material = M.violator;
      const tag = label(plate || 'Không rõ', { bg: '#d92d3a', height: 1.3 });
      tag.position.y = 2.9; v.obj.add(tag); v.obj.userData.tag = tag;
      leave(v);
    },
  };
}
