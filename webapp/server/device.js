// THIẾT BỊ ẢO: đóng vai ESP32-C3. Đọc "cảm biến" giả, chạy FSM (dashboard/simulator.js)
// và nói chuyện với server CHỈ qua MQTT, giống hệt mạch thật.
const mqtt = require('mqtt');
const { createSimulator } = require('../../dashboard/simulator.js');

// Áp dụng gói /sim: đặt giá trị cảm biến hoặc tạo một lượt quẹt thẻ
function applySim(sim, msg) {
  for (const k of ['irA1', 'irA2', 'irB']) if (typeof msg[k] === 'boolean') sim.input[k] = msg[k];
  if (Number.isFinite(msg.usCm)) sim.input.usCm = Math.min(400, Math.max(2, msg.usCm));
  if (msg.action === 'car') sim.carPass();
  if (msg.action === 'emergencyArrive') sim.emergencyArrive();
  if (msg.action === 'emergencyPass') sim.emergencyPass();
}

function startDevice({ url, base }) {
  const client = mqtt.connect(url, { clientId: 'virtual-esp32-' + Math.random().toString(16).slice(2, 8) });
  let lastSent = '', lastSentAt = 0, auto = true, nextChange = 0, passTimer;

  const sim = createSimulator(
    status => {
      const json = JSON.stringify({ ...status, source: 'virtual', autoTraffic: auto });
      // Gửi khi có thay đổi, hoặc nhịp tim 2 giây
      if (json === lastSent && Date.now() - lastSentAt < 2000) return;
      lastSent = json; lastSentAt = Date.now();
      if (client.connected) client.publish(base + '/status', json, { retain: true });
    },
    event => { if (client.connected) client.publish(base + '/event', JSON.stringify(event)); },
  );

  // Kịch bản giao thông ngẫu nhiên để có dữ liệu cảm biến liên tục
  function randomTraffic() {
    const chance = p => Math.random() < p;
    sim.input.irA1 = chance(0.55);
    sim.input.irA2 = sim.input.irA1 && chance(0.4);
    sim.input.irB = chance(0.6);
    sim.input.usCm = Math.round(sim.input.irB ? 3 + Math.random() * 28 : 36 + Math.random() * 4);
    if (chance(0.35)) sim.carPass();
    if (chance(0.06)) {
      sim.emergencyArrive();
      passTimer = setTimeout(() => sim.emergencyPass(), 7000 + Math.random() * 6000).unref();
    }
  }

  client.on('connect', () => client.subscribe([base + '/cmd', base + '/sim']));
  client.on('message', (topic, payload) => {
    const text = payload.toString();
    if (topic === base + '/cmd') return sim.command(text.trim().toUpperCase());
    let msg;
    try { msg = JSON.parse(text); } catch { return; }
    if (!msg || typeof msg !== 'object') return;
    if (typeof msg.auto === 'boolean') auto = msg.auto;
    if (!auto) clearTimeout(passTimer);   // tắt tự động thì xe 115 cũng chờ thao tác tay
    applySim(sim, msg);
  });

  const timer = setInterval(() => {
    if (auto && Date.now() >= nextChange) {
      nextChange = Date.now() + 4000 + Math.random() * 5000;
      randomTraffic();
    }
    sim.tick();
  }, 200);

  return { stop() { clearInterval(timer); client.end(true); } };
}

module.exports = { startDevice, applySim };
