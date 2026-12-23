// Kiểm thử đầu-cuối server mạch thật: MQTT (giả lập ESP32 gửi gói) -> server -> SQLite -> REST/SSE/CSV
const assert = require('node:assert');
const net = require('node:net');
const mqtt = require('mqtt');
const { Aedes } = require('aedes');
const { start } = require('./server');

const wait = ms => new Promise(r => setTimeout(r, ms));

async function run() {
  const broker = await Aedes.createBroker();
  const tcp = net.createServer(broker.handle);
  await new Promise(r => tcp.listen(0, '127.0.0.1', r));
  const mqttUrl = `mqtt://127.0.0.1:${tcp.address().port}`;
  const base = 'thu/smart_traffic_ta';

  const device = await mqtt.connectAsync(mqttUrl);
  await device.subscribeAsync(base + '/cmd');

  const sendStatus = (extra = {}, retain = true) => device.publishAsync(
    base + '/status',
    JSON.stringify({
      module: 'SMART_TRAFFIC', state: 'A_GREEN', remaining: 12, dispA: -2, dispB: -2,
      aRed: false, aYellow: false, aGreen: true, bRed: true, bYellow: false, bGreen: false,
      irA1: false, irA2: false, irB: false, queueACm: 0, queueBCm: 0, usDistBCm: 30,
      levelA: 0, levelB: 0, congestionBoth: false, densityBonusSec: 0,
      ...extra,
    }),
    { retain, qos: 1 },
  );

  // Gói retained cũ trước khi server khởi động -> phải trả event snapshot (chưa coi là online)
  await sendStatus({ state: 'B_GREEN', remaining: 5 });

  const app = await start({ port: 0, dbFile: ':memory:', mqttUrl, base });
  const url = `http://127.0.0.1:${app.port}`;
  const get = p => fetch(url + p).then(r => r.json());
  const post = (p, body, type = 'application/json') =>
    fetch(url + p, { method: 'POST', headers: { 'Content-Type': type }, body: JSON.stringify(body) });
  const firstEvent = async () => {
    const reader = (await fetch(url + '/api/stream')).body.getReader();
    let text = '';
    while (!/event: \w+/.test(text)) text += Buffer.from((await reader.read()).value);
    reader.cancel();
    return /event: (\w+)/.exec(text)[1];
  };

  try {
    await wait(400);
    assert.equal(await firstEvent(), 'snapshot', 'retained cũ -> snapshot');
    assert.equal((await get('/api/status')).online, false, 'chưa nhận gói live -> offline');

    // Mạch thật gửi gói live với thông số mới: IR1=1, IR2=0 -> 19cm; IR1=1, IR2=1 -> 26.5cm; B=30cm
    await sendStatus({ irA1: true, queueACm: 19, levelA: 1 });
    await wait(200);
    assert.equal(await firstEvent(), 'status', 'gói live -> status');
    const st1 = await get('/api/status');
    assert.equal(st1.online, true, 'nhận gói live -> online');
    assert.equal(st1.status.queueACm, 19, 'IR1 -> 19cm');

    await sendStatus({ irA1: true, irA2: true, irB: true, queueACm: 26.5, queueBCm: 30, usDistBCm: 1.5, levelA: 2, levelB: 2, congestionBoth: true });
    await wait(200);
    const st2 = await get('/api/status');
    assert.equal(st2.status.queueACm, 26.5, 'IR1+IR2 -> 26.5cm');
    assert.equal(st2.status.queueBCm, 30, 'HC-SR04 -> 30cm');
    assert((await get('/api/history?minutes=5')).series.length >= 1, 'có lịch sử cảm biến');

    await device.publishAsync(base + '/event', JSON.stringify({
      type: 'VIOLATION', detail: 'Vuot den do', plate: '29A-123.45', uid: '11:11:11:11', lane: 'Làn A',
    }));
    await wait(200);
    assert.equal((await get('/api/events?type=VIOLATION')).length, 1, 'lưu sự kiện vi phạm');

    const got = new Promise(r => device.once('message', (_topic, payload) => r(payload.toString())));
    assert.equal((await post('/api/command', { cmd: 'NIGHT' })).status, 200);
    assert.equal(await Promise.race([got, wait(2000)]), 'NIGHT', 'lệnh từ web tới thiết bị');
    assert((await get('/api/events?type=OVERRIDE')).length >= 1, 'sự kiện lệnh được lưu');

    assert.equal((await post('/api/command', { cmd: 'HACK' })).status, 400, 'chặn lệnh lạ');
    assert.equal((await post('/api/command', { cmd: 'AUTO' }, 'text/plain')).status, 400, 'chặn sai content-type');
    assert.equal((await post('/api/sim', { irA1: true })).status, 404, 'không còn API giả lập');
    assert.match(await fetch(url + '/demo.js').then(r => r.text()), /createRunner/, 'web tải được kịch bản');
    assert.match(await fetch(url + '/api/export/events.csv').then(r => r.text()), /"type"/);
    assert.match(await fetch(url + '/api/export/telemetry.csv').then(r => r.text()), /"queue_a"/);
    console.log('TẤT CẢ KIỂM THỬ ĐẠT');
  } finally {
    await app.stop();
    await device.endAsync(true);
    await new Promise(r => broker.close(r));
    tcp.close();
  }
}

run().catch(err => { console.error(err); process.exit(1); });
