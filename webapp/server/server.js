// SERVER: MQTT (nhận dữ liệu) -> SQLite (lưu lịch sử) -> REST + SSE (đẩy lên web)
const http = require('node:http');
const net = require('node:net');
const fs = require('node:fs');
const path = require('node:path');
const mqtt = require('mqtt');
const { openDb } = require('./db');
const { startDevice } = require('./device');

const COMMANDS = ['AUTO', 'FORCE_A', 'FORCE_B', 'NIGHT', 'EMERGENCY', 'RESET_STATS'];
const THREE_DIR = 'node_modules/three/';
const STATIC = {
  '/': ['public/index.html', 'text/html'],
  '/style.css': ['public/style.css', 'text/css'],
  '/app.js': ['public/app.js', 'text/javascript'],
  '/scene3d.js': ['public/scene3d.js', 'text/javascript'],
  '/demo.js': ['public/demo.js', 'text/javascript'],
  // Thư viện 3D phục vụ tại chỗ để chạy được khi không có mạng
  '/vendor/three.module.js': [THREE_DIR + 'build/three.module.js', 'text/javascript'],
  '/vendor/three.core.js': [THREE_DIR + 'build/three.core.js', 'text/javascript'],
  '/vendor/OrbitControls.js': [THREE_DIR + 'examples/jsm/controls/OrbitControls.js', 'text/javascript'],
  '/vendor/RoundedBoxGeometry.js': [THREE_DIR + 'examples/jsm/geometries/RoundedBoxGeometry.js', 'text/javascript'],
};

async function start(opts = {}) {
  const env = process.env;
  const cfg = {
    host: env.HOST || '127.0.0.1',
    port: Number(env.PORT ?? 3000),
    mqttUrl: env.MQTT_URL || '',                       // để trống = dùng broker nội bộ
    mqttPort: Number(env.MQTT_PORT ?? 1883),
    base: env.MQTT_BASE_TOPIC || 'nhom02/smart_traffic_ta',
    virtual: env.VIRTUAL_DEVICE ? env.VIRTUAL_DEVICE === '1' : !env.MQTT_URL,
    dbFile: env.DB_FILE || path.join(__dirname, '..', 'data', 'traffic.db'),
    ...opts,
  };

  if (cfg.dbFile !== ':memory:') fs.mkdirSync(path.dirname(cfg.dbFile), { recursive: true });
  const db = openDb(cfg.dbFile);
  db.purge();
  const purgeTimer = setInterval(() => db.purge(), 3600000);

  // Broker nội bộ
  let broker, brokerServer;
  if (!cfg.mqttUrl) {
    const { Aedes } = require('aedes');
    broker = await Aedes.createBroker();
    brokerServer = net.createServer(broker.handle);
    await new Promise((ok, fail) => brokerServer.once('error', fail).listen(cfg.mqttPort, cfg.host, ok));
    cfg.mqttUrl = `mqtt://127.0.0.1:${brokerServer.address().port}`;
  }

  // ----- Thu thập dữ liệu -----
  let latest = null, latestAt = 0, lastSaved = 0, lastKey = '';
  const online = () => Date.now() - latestAt < 6000;
  const clients = new Set();
  const push = (name, data) => {
    const frame = `event: ${name}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const res of clients) res.write(frame);
  };

  const bus = mqtt.connect(cfg.mqttUrl);
  bus.on('connect', () => bus.subscribe([cfg.base + '/status', cfg.base + '/event']));
  bus.on('error', err => console.error('[MQTT]', err.message));
  bus.on('message', (topic, payload, packet) => {
    if (payload.length > 4096) return;
    let data;
    try { data = JSON.parse(payload.toString()); } catch { return; }
    if (!data || typeof data !== 'object') return;
    if (topic.endsWith('/event')) return push('log', db.addEvent(data));

    latest = data;
    if (!packet.retain) latestAt = Date.now();
    // Lưu khi cảm biến/pha đổi, hoặc tối thiểu 1 mẫu mỗi 2 giây; không lưu gói retained cũ
    const key = [data.state, data.irA1, data.irA2, data.irB, data.queueACm, data.queueBCm].join('|');
    if (!packet.retain && (key !== lastKey || Date.now() - lastSaved >= 2000)) {
      lastKey = key; lastSaved = Date.now();
      db.addTelemetry(data);
    }
    push(packet.retain ? 'snapshot' : 'status', data);
  });

  // ----- HTTP API -----
  const send = (res, code, body, type = 'application/json', extra = {}) => {
    res.writeHead(code, { 'Content-Type': type + '; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...extra });
    res.end(type === 'application/json' ? JSON.stringify(body) : body);
  };
  const clamp = (v, def, max) => Math.min(max, Math.max(1, parseInt(v, 10) || def));
  // Chặn CSV formula injection khi mở bằng Excel
  const cell = v => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };
  const csv = (res, name, rows) => {
    const head = rows.length ? Object.keys(rows[0]) : [];
    const lines = [head, ...rows.map(r => head.map(k => (k === 'ts' ? new Date(r[k]).toLocaleString('vi-VN') : r[k])))];
    send(res, 200, '\uFEFF' + lines.map(l => l.map(cell).join(',')).join('\r\n'), 'text/csv',
      { 'Content-Disposition': `attachment; filename="${name}.csv"` });
  };

  const readJson = req => new Promise((ok, fail) => {
    // Bắt buộc application/json để trang web lạ không gửi lệnh chéo nguồn được
    if (!String(req.headers['content-type']).startsWith('application/json')) return fail(new Error('content-type'));
    let body = '';
    req.on('data', c => { body += c; if (body.length > 2048) req.destroy(); });
    req.on('end', () => { try { ok(JSON.parse(body) || {}); } catch (e) { fail(e); } });
  });

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    const q = url.searchParams;
    try {
      if (req.method === 'GET' && STATIC[url.pathname]) {
        const [file, type] = STATIC[url.pathname];
        return send(res, 200, fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), type);
      }
      if (req.method === 'GET') {
        switch (url.pathname) {
          case '/api/status':
            return send(res, 200, { status: latest, online: online(), virtual: cfg.virtual, topic: cfg.base });
          case '/api/history': return send(res, 200, db.history(clamp(q.get('minutes'), 15, 10080)));
          case '/api/stats': return send(res, 200, db.stats(clamp(q.get('minutes'), 15, 10080)));
          case '/api/events':
            return send(res, 200, db.events({ type: q.get('type'), q: (q.get('q') || '').slice(0, 50), limit: clamp(q.get('limit'), 100, 1000) }));
          case '/api/export/events.csv': return csv(res, 'su_kien', db.events({ limit: 5000 }));
          case '/api/export/telemetry.csv': return csv(res, 'du_lieu_cam_bien', db.telemetryRows());
          case '/api/stream':
            res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
            res.write(': ok\n\n');
            // snapshot = trạng thái cuối cùng đã biết, thiết bị có thể đã tắt
            if (latest) res.write(`event: ${online() ? 'status' : 'snapshot'}\ndata: ${JSON.stringify(latest)}\n\n`);
            clients.add(res);
            return req.on('close', () => clients.delete(res));
        }
      }
      if (req.method === 'POST') {
        if (url.pathname === '/api/command') {
          const { cmd } = await readJson(req);
          if (!COMMANDS.includes(cmd)) return send(res, 400, { error: 'Lệnh không hợp lệ' });
          if (!bus.connected) return send(res, 503, { error: 'Chưa kết nối MQTT' });
          bus.publish(cfg.base + '/cmd', cmd);
          push('log', db.addEvent({ type: 'OVERRIDE', detail: 'Web gửi lệnh: ' + cmd }));
          return send(res, 200, { ok: true });
        }
        if (url.pathname === '/api/sim') {
          if (!cfg.virtual) return send(res, 409, { error: 'Không chạy thiết bị ảo' });
          bus.publish(cfg.base + '/sim', JSON.stringify(await readJson(req)));
          return send(res, 200, { ok: true });
        }
      }
      send(res, 404, { error: 'Không tìm thấy' });
    } catch (err) {
      console.error('[HTTP]', err.message);
      if (!res.headersSent) send(res, 400, { error: 'Yêu cầu không hợp lệ' });
    }
  });
  await new Promise((ok, fail) => server.once('error', fail).listen(cfg.port, cfg.host, ok));

  const device = cfg.virtual ? startDevice({ url: cfg.mqttUrl, base: cfg.base }) : null;

  return {
    cfg, port: server.address().port,
    async stop() {
      device?.stop();
      clearInterval(purgeTimer);
      bus.end(true);
      for (const res of clients) res.end();
      server.closeAllConnections();
      server.close();
      if (broker) { await new Promise(r => broker.close(r)); brokerServer.close(); }
      db.close();
    },
  };
}

module.exports = { start };

if (require.main === module) {
  start().then(({ cfg, port }) => {
    // In đúng địa chỉ đang nghe: "localhost" có thể dẫn tới ứng dụng khác dùng cùng cổng qua IPv6
    console.log(`Dashboard : http://${cfg.host === '0.0.0.0' ? 'localhost' : cfg.host}:${port}`);
    console.log(`MQTT      : ${cfg.mqttUrl}  topic ${cfg.base}/*`);
    console.log(`Thiết bị  : ${cfg.virtual ? 'ESP32 ảo (giả lập)' : 'chờ ESP32 thật / Wokwi'}`);
  }).catch(err => { console.error(err.message); process.exit(1); });
}
