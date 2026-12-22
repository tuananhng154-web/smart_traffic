// Giao diện web: nhận dữ liệu thời gian thực qua SSE, đọc lịch sử qua REST.
// Nội dung từ thiết bị luôn chèn bằng textContent để tránh chèn mã (XSS).
import { createScene } from './scene3d.js';
import { SCENARIOS, createRunner } from './demo.js';

const $ = id => document.getElementById(id);
const all = q => document.querySelectorAll(q);
const node = (tag, text, attrs = {}) => {
  const n = document.createElement(tag);
  if (text !== undefined) n.textContent = text;
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  return n;
};
const svg = (tag, attrs, text) => {
  const n = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (text !== undefined) n.textContent = text;
  return n;
};
const clock = ts => new Date(ts).toLocaleTimeString('vi-VN');
const getJson = async url => { const r = await fetch(url); if (!r.ok) throw new Error(url); return r.json(); };
const post = (url, body) => fetch(url, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  .then(async r => { if (!r.ok) notify((await r.json()).error, true); })
  .catch(() => notify('Không gửi được tới server', true));

const TYPE = { VIOLATION: 'Vi phạm', EXEMPT: 'Miễn phạt', EMERGENCY: 'Xe ưu tiên', EMERGENCY_PASSED: 'Ưu tiên đã qua',
  DENSITY: 'Cộng giờ xanh', CONGESTION_BOTH: 'Ùn tắc hai làn', OVERRIDE: 'Điều khiển', SYSTEM: 'Hệ thống' };
const PHASE = { A_GREEN: 'Làn A xanh', A_YELLOW: 'Làn A vàng', B_GREEN: 'Làn B xanh', B_YELLOW: 'Làn B vàng',
  NIGHT_BLINK: 'Nháy vàng ban đêm', MANUAL_A_GREEN: 'Giữ xanh làn A', MANUAL_B_GREEN: 'Giữ xanh làn B',
  FORCE_A_WAIT: 'Làn B vàng', FORCE_B_WAIT: 'Làn A vàng', A_GREEN_EMERG_HOLD: 'Giữ xanh cho xe 115' };
const LEVEL = ['Thông thoáng', 'Đông vừa', 'Tắc dài'];
const MODE = { NIGHT_BLINK: 'NIGHT', MANUAL_A_GREEN: 'FORCE_A', FORCE_A_WAIT: 'FORCE_A', MANUAL_B_GREEN: 'FORCE_B', FORCE_B_WAIT: 'FORCE_B' };

let alertTimer, lastSeen = 0, minutes = 15, view, phase = '', phaseMax = 1;

let scene = null;
try { scene = createScene($('scene')); } catch (err) {
  console.error(err);
  $('scene').replaceChildren(node('p', 'Trình duyệt không hỗ trợ 3D (WebGL)', { class: 'nogl' }));
}

function notify(text, red = false) {
  $('alert').textContent = text;
  $('alert').className = 'show' + (red ? ' red' : '');
  clearTimeout(alertTimer);
  alertTimer = setTimeout(() => { $('alert').className = ''; }, 4500);
}

// ---------- Đồng hồ cung tròn ----------
const ARC = 'M24 116A86 86 0 0 1 196 116', ARC_LEN = Math.PI * 86;
for (const id of ['gPhase', 'gLoad']) {
  $(id).append(svg('path', { d: ARC, class: 'track' }),
    svg('path', { d: ARC, class: 'fill', 'stroke-dasharray': ARC_LEN, 'stroke-dashoffset': ARC_LEN, stroke: 'var(--blue)' }));
}
function gauge(id, ratio, color) {
  const f = $(id).lastChild;
  f.style.strokeDashoffset = ARC_LEN * (1 - Math.min(1, Math.max(0, ratio)));
  f.style.stroke = color;
}
all('.ticks').forEach(t => { for (let v = 0; v <= 35; v += 5) { const s = node('span'); s.append(node('b', v, { style: 'font-weight:400' })); t.append(s); } });

// ---------- Trạng thái trực tiếp ----------
const showLink = () => $('connDevice').classList.toggle('off', Date.now() - lastSeen > 6000);
function render(d, stale = false) {
  if (!stale) { lastSeen = Date.now(); showLink(); }
  scene?.update(d);
  const state = String(d.state || ''), rem = Number(d.remaining) || 0;
  const still = d.emergencyHold || state === 'NIGHT_BLINK' || state.startsWith('MANUAL');
  if (state !== phase) { phase = state; phaseMax = 1; }
  phaseMax = Math.max(phaseMax, rem);
  $('phaseSec').textContent = still ? '–' : rem;
  $('phaseUnit').hidden = !!still;
  $('phaseName').textContent = (PHASE[state] || state) + (d.densityBonusSec ? ` (+${d.densityBonusSec} giây)` : '');
  const yellow = d.aYellow || d.bYellow || state === 'NIGHT_BLINK';
  gauge('gPhase', still ? 1 : rem / phaseMax, yellow ? 'var(--yellow)' : 'var(--green)');
  all('#modes button').forEach(b => {
    const on = b.dataset.cmd === (MODE[state] || 'AUTO');
    b.classList.toggle('on', on); b.setAttribute('aria-pressed', on);
  });

  const q = { A: Number(d.queueACm) || 0, B: Number(d.queueBCm) || 0 }, lv = { A: d.levelA, B: d.levelB };
  for (const k of ['A', 'B']) {
    $('q' + k).textContent = Math.round(q[k]);
    $('m' + k).style.left = Math.min(100, q[k] / 35 * 100) + '%';
    $('lv' + k).textContent = LEVEL[lv[k]] || '';
    $('lv' + k).className = 'level l' + (Number(lv[k]) || 0);
    if (d.source === 'virtual') all(`[data-lane=${k}] button`).forEach(b => b.classList.toggle('on', +b.dataset.n === lv[k]));
  }
  const load = Math.round((q.A + q.B) / 70 * 100);
  $('load').textContent = load;
  gauge('gLoad', load / 100, 'var(--blue)');

  $('emgState').textContent = d.emergencyActive ? 'Xe 115 đang đến ngã tư' : 'Không có xe đang đến';
  $('btnEmg').textContent = d.emergencyActive ? 'Xe 115 đã qua' : 'Gọi xe 115';
  $('btnCar').disabled = !d.aRed;
  $('btnCar').title = d.aRed ? '' : 'Chỉ dùng được khi làn A đang đỏ';
  if (d.source === 'virtual') $('simAuto').checked = !!d.autoTraffic;
}

async function refreshToday() {
  const midnight = new Date().setHours(0, 0, 0, 0);
  const [s, last] = await Promise.all([
    getJson('/api/stats?minutes=' + Math.max(1, Math.ceil((Date.now() - midnight) / 60000))), getJson('/api/events?type=VIOLATION&limit=1')]);
  $('viol').textContent = s.counts.VIOLATION || 0;
  $('emg').textContent = s.counts.EMERGENCY_PASSED || 0;
  $('lastPlate').textContent = last[0] ? `Gần nhất: ${last[0].plate}` : 'Chưa có vi phạm';
}

function addFeed(e) {
  const li = node('li', undefined, { title: e.detail });
  li.append(node('time', clock(e.ts)), node('span', e.type === 'VIOLATION' ? `Vi phạm: ${e.plate}` : TYPE[e.type] || e.type));
  $('feed').prepend(li);
  while ($('feed').childElementCount > 4) $('feed').lastChild.remove();
}

// ---------- Lịch sử ----------
function drawChart(h) {
  const host = $('chart'), data = h.series;
  if (!data.length) return host.replaceChildren(node('div', 'Chưa có dữ liệu trong khoảng này', { class: 'empty' }));
  const W = host.clientWidth, H = host.clientHeight, L = 30, R = 6, T = 8, B = 24, end = Date.now();
  const x = t => L + (t - h.since) / (end - h.since) * (W - L - R), y = v => T + (1 - v / 40) * (H - T - B);
  const s = svg('svg', { width: W, height: H });
  for (let v = 0; v <= 40; v += 10) s.append(svg('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), class: 'line' }), svg('text', { x: L - 8, y: y(v) + 4, 'text-anchor': 'end' }, v));
  const steps = W < 600 ? 2 : 4;
  for (let i = 0; i <= steps; i++) { const t = h.since + (end - h.since) * i / steps; s.append(svg('text', { x: x(t), y: H - 4, 'text-anchor': i === 0 ? 'start' : i === steps ? 'end' : 'middle' }, clock(t))); }
  for (const [key, color] of [['queueA', 'var(--a)'], ['queueB', 'var(--b)']]) {
    // Ngắt đường ở chỗ mất dữ liệu
    const d = data.map((p, i) => `${i && p.t - data[i - 1].t <= h.size * 3 + 3000 ? 'L' : 'M'}${x(p.t).toFixed(1)} ${y(p[key]).toFixed(1)}`).join('');
    s.append(svg('path', { d, fill: 'none', stroke: color, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
  }
  const cursor = svg('line', { y1: T, y2: H - B, stroke: '#b4c3e0', visibility: 'hidden' }), tip = $('tooltip');
  const hit = svg('rect', { x: L, y: T, width: W - L - R, height: H - T - B, fill: 'transparent' });
  hit.onpointermove = e => {
    const px = e.clientX - s.getBoundingClientRect().left;
    const p = data.reduce((m, c) => Math.abs(x(c.t) - px) < Math.abs(x(m.t) - px) ? c : m);
    cursor.setAttribute('x1', x(p.t)); cursor.setAttribute('x2', x(p.t)); cursor.setAttribute('visibility', 'visible');
    tip.hidden = false; tip.textContent = `${clock(p.t)}\nLàn A: ${p.queueA} cm\nLàn B: ${p.queueB} cm`;
    tip.style.left = Math.min(e.clientX + 14, innerWidth - tip.offsetWidth - 8) + 'px'; tip.style.top = e.clientY + 14 + 'px';
  };
  hit.onpointerleave = () => { tip.hidden = true; cursor.setAttribute('visibility', 'hidden'); };
  s.append(cursor, hit);
  host.replaceChildren(s);
}
async function loadChart() {
  const h = await getJson('/api/history?minutes=' + minutes);
  drawChart(h);
  return h.series.length;
}
function setRange(min) {
  minutes = min;
  [...$('range').children].forEach(b => b.classList.toggle('on', +b.dataset.min === min));
  return loadChart();
}
async function loadEvents() {
  const list = await getJson('/api/events?' + new URLSearchParams({ type: $('evType').value, q: $('evSearch').value, limit: 200 }));
  $('evTable').replaceChildren(...(list.length ? list : [{ detail: 'Chưa có sự kiện phù hợp' }]).map(e => {
    const tr = node('tr');
    tr.append(node('td', e.ts ? new Date(e.ts).toLocaleString('vi-VN') : ''), node('td', TYPE[e.type] || e.type || ''), node('td', e.plate || ''), node('td', e.detail));
    return tr;
  }));
  return list.length;
}

// ---------- Demo ----------
const RESULT = { run: 'Đang chạy', ok: 'Đạt', skip: 'Bỏ qua', fail: 'Chưa đạt' };
const SOURCE = { virtual: 'Thiết bị giả lập: web tự tạo xe và quẹt thẻ.', wokwi: 'Mạch Wokwi: làm theo dòng hướng dẫn màu vàng.', real: 'Mạch thật: làm theo dòng hướng dẫn màu vàng.' };
const WHERE = { wokwi: 'Trên Wokwi: ', real: 'Trên sa bàn: ' };
let runner, mode;

$('scenarios').append(...SCENARIOS.map((s, i) => {
  const li = node('li'), b = node('button', undefined, { 'data-id': s.id, disabled: '' });
  const name = node('span', s.name);
  name.append(node('small', s.goal));
  b.append(node('i', i + 1), name, node('em'));
  b.onclick = () => runner.start([s.id]);
  li.append(b);
  return li;
}));
$('demoAll').onclick = () => runner.start();
$('demoPause').onclick = () => runner.pause();
$('demoNext').onclick = () => runner.next();
$('demoStop').onclick = () => runner.stop();

function drawDemo(v) {
  $('demoName').textContent = !v.running ? 'Demo' : v.total > 1 ? `Kịch bản ${v.number}/${v.total}: ${v.name}` : v.name;
  $('demoText').textContent = v.text || 'Bấm "Chạy tất cả" (khoảng 2 phút) hoặc chọn một kịch bản để chạy riêng.';
  $('demoHint').textContent = v.hint ? (v.hint.kind === 'todo' ? WHERE[mode] : '') + v.hint.text : '';
  $('demoHint').className = v.hint?.kind || '';
  $('demoCtl').hidden = !v.running;
  $('demoPause').textContent = v.paused ? 'Chạy tiếp' : 'Tạm dừng';
  all('#scenarios button').forEach(b => {
    b.className = v.results[b.dataset.id] || '';
    b.lastChild.textContent = RESULT[b.className] || '';
  });
  placeBar();
}
// Thanh thuyết minh nằm dưới hình 3D; khi kịch bản chuyển sang Lịch sử thì đi theo
function placeBar() {
  const bar = $('demoBar'), shown = view === 'demo' || !!runner?.running, home = $(view === 'history' ? 'view-history' : 'sceneCard');
  bar.hidden = !shown;
  $('sceneCard').classList.toggle('captioned', shown && view !== 'history');
  if (bar.parentElement === home) return;
  const focused = bar.contains(document.activeElement) && document.activeElement;
  if (view === 'history') home.prepend(bar); else home.append(bar);
  if (focused) focused.focus({ preventScroll: true });
}
// Kịch bản cuối tự mở phần Lịch sử; trả về số dòng đọc được để làm bằng chứng
async function openScreen(name) {
  if (name === 'demo' && view !== 'history') return;      // người xem đã tự chuyển màn hình
  // Đặt bộ lọc trước khi mở để mọi lần tải đều cùng một điều kiện
  if (name === 'history') minutes = 5;
  if (name === 'violations') { $('evType').value = 'VIOLATION'; $('evSearch').value = ''; }
  location.hash = name === 'demo' ? '#demo' : '#history';
  show();
  if (name === 'history') return setRange(5);
  if (name === 'violations') {
    const n = await loadEvents();
    $('evCard').scrollIntoView({ behavior: 'smooth' });
    return n;
  }
}

function show() {
  const before = view, hash = location.hash.slice(1);
  view = ['demo', 'history'].includes(hash) ? hash : 'live';
  $('view-live').hidden = view === 'history'; $('view-history').hidden = view !== 'history';
  $('view-live').classList.toggle('demo', view === 'demo');
  if (view !== before) { placeBar(); scrollTo(0, 0); }
  all('nav a').forEach(a => a.classList.toggle('on', a.dataset.view === view));
  if (view === 'history') { loadChart(); loadEvents(); }
}

// ---------- Thao tác ----------
all('[data-cmd]').forEach(b => { b.onclick = () => post('/api/command', { cmd: b.dataset.cmd }); });
// Đặt mức xe bằng tay = đặt giá trị cảm biến và tắt chế độ tự sinh
const PRESET = {
  A: [{ irA1: false, irA2: false }, { irA1: true, irA2: false }, { irA1: true, irA2: true }],
  B: [{ irB: false, usCm: 40 }, { irB: true, usCm: 19 }, { irB: true, usCm: 3 }],
};
all('[data-lane] button').forEach(b => { b.onclick = () => post('/api/sim', { auto: false, ...PRESET[b.parentElement.dataset.lane][b.dataset.n] }); });
$('btnCar').onclick = () => post('/api/sim', { action: 'car' });
$('simAuto').onchange = e => post('/api/sim', { auto: e.target.checked });
$('range').onclick = e => {
  if (e.target.dataset.min) setRange(+e.target.dataset.min);
};
$('evType').onchange = loadEvents;
$('evSearch').oninput = loadEvents;
addEventListener('hashchange', show);
addEventListener('resize', () => { if (view === 'history') loadChart(); });

// ---------- Khởi động ----------
show();
drawDemo({ results: {} });
getJson('/api/status').then(s => {
  $('simCard').hidden = !s.virtual;
  mode = s.virtual ? 'virtual' : /wokwi/i.test(s.topic) ? 'wokwi' : 'real';
  $('demoSource').textContent = SOURCE[mode];
  runner = createRunner({ mode, ui: openScreen, change: drawDemo, sim: body => post('/api/sim', body), command: cmd => post('/api/command', { cmd }) });
  all('.plan button').forEach(b => { b.disabled = false; });
  setInterval(runner.tick, 250);
});
addEventListener('pagehide', () => runner?.stop());   // đóng trang giữa chừng thì trả thiết bị về tự động
getJson('/api/events?limit=4').then(list => list.reverse().forEach(addFeed));
refreshToday();

const stream = new EventSource('/api/stream');
stream.onopen = () => $('connServer').classList.remove('off');
stream.onerror = () => $('connServer').classList.add('off');
stream.addEventListener('snapshot', e => render(JSON.parse(e.data), true));   // dữ liệu cũ, thiết bị đang tắt
stream.addEventListener('status', e => { const d = JSON.parse(e.data); render(d); runner?.status(d); });
stream.addEventListener('log', e => {
  const ev = JSON.parse(e.data);
  addFeed(ev);
  runner?.event(ev);
  if (ev.type === 'VIOLATION') { scene?.violation(ev.plate); notify(`Xe ${ev.plate} vượt đèn đỏ làn A`, true); }
  else if (ev.type === 'EMERGENCY' && ev.plate) notify('Xe 115 đang đến, ưu tiên làn A');
  else if (ev.type === 'EMERGENCY_PASSED') notify('Xe 115 đã qua ngã tư');
  else if (ev.type === 'CONGESTION_BOTH') notify('Cả hai làn đang ùn tắc', true);
  if (ev.type === 'VIOLATION' || ev.type === 'EMERGENCY_PASSED') refreshToday();
  if (view === 'history') loadEvents();
});
setInterval(showLink, 1000);
setInterval(() => { if (view === 'history') loadChart(); }, 5000);
