// Kiểm thử đầu-cuối: thiết bị ảo -> MQTT -> server -> SQLite -> REST
const assert = require('node:assert');
const net = require('node:net');
const mqtt = require('mqtt');
const { Aedes } = require('aedes');
const { start } = require('./server');
const { testDemo } = require('./test-demo');
const { createSimulator } = require('../../dashboard/simulator.js');

// Lệnh AUTO phải qua đủ 3 giây đèn vàng trước khi đổi làn
function testAutoYellow() {
  let t = 0, st;
  const sim = createSimulator(s => { st = s; }, () => {}, () => t);
  const run = sec => { for (let i = 0; i < sec * 10; i++) { t += 100; sim.tick(); } };
  const autoFrom = (setup, yellow, next) => {
    setup();
    sim.command('AUTO');
    assert.equal(st.state, yellow);
    run(2.9); assert.equal(st.state, yellow, 'vàng đủ 3s');
    run(0.2); assert.equal(st.state, next);
  };
  autoFrom(() => run(16), 'B_YELLOW', 'A_GREEN');                                          // đang xanh B
  autoFrom(() => { sim.command('FORCE_B'); run(3); }, 'B_YELLOW', 'A_GREEN');              // đang ép xanh B
  autoFrom(() => { sim.command('FORCE_B'); run(3); sim.command('FORCE_A'); }, 'B_YELLOW', 'A_GREEN');
  autoFrom(() => sim.command('FORCE_B'), 'A_YELLOW', 'B_GREEN');                           // đang đệm vàng A
  sim.command('NIGHT'); sim.command('AUTO'); assert.equal(st.state, 'A_GREEN');
}

const wait = ms => new Promise(r => setTimeout(r, ms));

// Broker ngoài như khi nối Wokwi: gói cũ do broker giữ lại không được tính là thiết bị đang hoạt động
async function testExternalBroker() {
  const broker = await Aedes.createBroker(), tcp = net.createServer(broker.handle);
  await new Promise(r => tcp.listen(0, '127.0.0.1', r));
  const mqttUrl = `mqtt://127.0.0.1:${tcp.address().port}`, base = 'thu/smart_traffic_wokwi';
  const device = await mqtt.connectAsync(mqttUrl);
  await device.subscribeAsync(base + '/cmd');
  const say = remaining => device.publishAsync(base + '/status', JSON.stringify({ state: 'B_GREEN', remaining }), { retain: true, qos: 1 });
  await say(5);
  const app = await start({ port: 0, dbFile: ':memory:', mqttUrl, base, virtual: false });
  const url = `http://127.0.0.1:${app.port}`;
  const firstEvent = async () => {
    const reader = (await fetch(url + '/api/stream')).body.getReader();
    let text = '';
    while (!/event: \w+/.test(text)) text += Buffer.from((await reader.read()).value);
    reader.cancel();
    return /event: (\w+)/.exec(text)[1];
  };
  try {
    await wait(500);
    assert.equal(await firstEvent(), 'snapshot');
    await say(4); await wait(200);
    assert.equal(await firstEvent(), 'status');
    const got = new Promise(r => device.once('message', (topic, payload) => r(payload.toString())));
    await fetch(url + '/api/command', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"cmd":"NIGHT"}' });
    assert.equal(await Promise.race([got, wait(2000)]), 'NIGHT', 'lệnh từ web tới thiết bị');
  } finally {
    await app.stop();
    await device.endAsync(true);
    await new Promise(r => broker.close(r));
    tcp.close();
  }
}

(async () => {
  testAutoYellow();
  await testDemo();
  await testExternalBroker();
  const app = await start({ port: 0, mqttPort: 0, dbFile: ':memory:', mqttUrl: '', virtual: true });
  const url = `http://127.0.0.1:${app.port}`;
  const get = p => fetch(url + p).then(r => r.json());
  const post = (p, body, type = 'application/json') =>
    fetch(url + p, { method: 'POST', headers: { 'Content-Type': type }, body: JSON.stringify(body) });
  try {
    await wait(1500);
    assert((await get('/api/status')).online, 'thiết bị ảo online');
    assert((await get('/api/history?minutes=5')).series.length, 'có lịch sử cảm biến');

    assert.equal((await post('/api/sim', { auto: false, irA1: true, irA2: false })).status, 200);
    await wait(800);
    assert.equal((await get('/api/status')).status.queueACm, 22, 'IR1 -> 22cm');

    await post('/api/command', { cmd: 'NIGHT' });
    await wait(800);
    assert.equal((await get('/api/status')).status.state, 'NIGHT_BLINK');
    assert((await get('/api/events?type=OVERRIDE')).length >= 1, 'sự kiện được lưu');

    assert.match(await fetch(url + '/demo.js').then(r => r.text()), /createRunner/, 'web tải được kịch bản');
    assert.equal((await post('/api/command', { cmd: 'HACK' })).status, 400, 'chặn lệnh lạ');
    assert.equal((await post('/api/command', { cmd: 'AUTO' }, 'text/plain')).status, 400, 'chặn sai content-type');
    assert.match(await fetch(url + '/api/export/events.csv').then(r => r.text()), /"type"/);
    console.log('TẤT CẢ KIỂM THỬ ĐẠT');
  } finally {
    await app.stop();
  }
})().catch(err => { console.error(err); process.exit(1); });
