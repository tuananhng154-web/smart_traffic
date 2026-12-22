// Kiểm thử kịch bản demo (public/demo.js) trên bộ mô phỏng với đồng hồ giả: vài phút demo chạy trong vài mili giây
const assert = require('node:assert');
const { applySim } = require('./device');
const { createSimulator } = require('../../dashboard/simulator.js');

// Điều mỗi câu thuyết minh khẳng định phải đúng với trạng thái đèn ngay lúc câu đó hiện ra
const TRUTH = [
  [/^Làn A xanh 12 giây/, d => d.state === 'A_GREEN' && !d.densityBonusSec],
  [/^Còn 8 giây/, d => d.state === 'A_GREEN' && d.dispA > 0 && d.dispA <= 8],
  [/^Đèn vàng/, d => d.aYellow],
  [/^Đến lượt làn B/, d => d.bGreen && d.aRed],
  [/^IR1 và IR2/, d => d.irA1 && d.irA2 && !d.irB],
  [/^Làn A xanh (\d+) giây thay vì 12/, (d, sec) => d.aGreen && sec > 12 && +sec === 12 + d.densityBonusSec],
  [/^Xe đã thoát hết/, d => !d.queueACm],
  [/báo ùn tắc/, d => d.congestionBoth],
  [/không cộng giờ/, d => d.congestionBoth && !d.densityBonusSec],
  [/nhận ra xe 115/, d => d.emergencyActive],
  [/^Làn A xanh: các xe/, d => d.aGreen && d.emergencyActive],
  [/dừng đếm/, d => d.emergencyHold],
  [/xác nhận xe 115 đã qua|^Quá 25 giây/, d => !d.emergencyActive],
  [/nháy vàng/, d => d.state === 'NIGHT_BLINK'],
  [/FORCE_B/, d => d.state === 'MANUAL_B_GREEN'],
  [/đủ 3 giây vàng/, d => d.bYellow],
  [/trở lại chu kỳ/, d => d.state === 'A_GREEN'],
];

// before(sim): chuẩn bị · human(hint, status, sim): người thao tác khi web hướng dẫn
// each(runner, status): bấm nút giữa chừng · deaf: thiết bị không nhận gói /sim · off: [từ, đến] giây thiết bị mất kết nối
// sleep: giây máy tính bắt đầu ngủ, dậy sau 60 giây
async function play({ mode = 'virtual', ids, lead = 0, before, human, each, deaf, off = [Infinity], sleep }) {
  const { createRunner } = await import('../public/demo.js');
  let t = 1e6, began = Infinity, warned = false, view, d, id = 0;
  const inbox = [], said = [];
  const sim = createSimulator(s => inbox.push(['status', s]), e => inbox.push(['event', { id: ++id, ...e }]), () => t);
  const runner = createRunner({
    mode, clock: () => t, ui: () => 5, sim: m => deaf || applySim(sim, m), command: c => sim.command(c),
    change(v) {
      view = { ...v, results: { ...v.results } };
      warned ||= v.hint?.kind === 'warn';
      if (v.text === said.at(-1)?.text) return;
      for (const [re, ok] of TRUTH) { const m = re.exec(v.text); if (m) assert(ok(d, m[1]), `Nói sai: "${v.text}" lúc ${d.state} còn ${d.remaining}s, cộng ${d.densityBonusSec}s`); }
      if (said.length && !each) assert(t - said.at(-1).t >= 2400, `Đổi câu quá nhanh: "${said.at(-1).text}"`);
      said.push({ text: v.text, t });
    },
  });
  const beat = async () => {
    t += 100;
    const sec = (t - began) / 1000;
    if (sec >= sleep) { sleep = Infinity; t += 60000; }
    if (sec < off[0] || sec > off[1]) sim.tick();
    for (const [k, x] of inbox.splice(0)) { if (k === 'status') d = x; runner[k](x); }
    runner.tick();
    await null;                                   // để kết quả của ui kịp về
  };
  before?.(sim);
  for (let i = 0; i < lead * 10; i++) await beat();
  began = t;
  runner.start(ids);
  while (runner.running && t - began < 300000) {
    await beat();
    if (view.hint?.kind === 'todo') human?.(view.hint, d, sim);
    each?.(runner, d);
  }
  const sec = (t - began) / 1000;
  await beat();
  return { results: view.results, warned, text: said.map(s => s.text).join('\n'), sec, state: d.state };
}

async function testDemo() {
  const { SCENARIOS, ACTIONS, createRunner } = await import('../public/demo.js');
  const passed = (r, note) => assert(Object.values(r.results).every(x => x === 'ok'), `${note}: ${JSON.stringify(r.results)}`);

  // Thiết bị giả lập: từng kịch bản phải đạt dù bắt đầu ở pha nào, chế độ nào
  const starts = [() => {}, s => { s.input.irA1 = s.input.irA2 = true; }, s => { s.input.irB = true; s.input.usCm = 3; },
    s => s.command('NIGHT'), s => s.command('FORCE_B'), s => s.emergencyArrive()];
  for (const { id } of SCENARIOS) for (const before of starts) for (let lead = 0; lead < 33; lead += 3) {
    passed(await play({ ids: [id], lead, before }), `${id} sau ${lead}s`);
  }

  // Chạy tất cả: đủ 7 kịch bản trong khoảng 2 phút, có đủ các ý chính
  const all = await play({ lead: 7 });
  passed(all, 'chạy tất cả');
  assert.equal(Object.keys(all.results).length, SCENARIOS.length);
  assert(all.sec < 130, `mất ${all.sec}s`);
  for (const re of [/xanh 18 giây thay vì 12/, /không cộng giờ/, /đèn đỏ làn A rút từ \d+ giây còn 8 giây/, /dừng đếm/, /Xe 29A-123\.45 vượt đèn đỏ/, /7\/7 kịch bản đạt/]) assert.match(all.text, re);

  // Wokwi: người làm theo hướng dẫn, nhanh hay chậm, ở pha nào cũng đạt
  const person = delay => {
    let act, since = 0, n = 0;
    return (hint, d, sim) => {
      if (act !== hint.act) { act = hint.act; since = n; }
      const waited = n++ - since;
      if (waited < delay * 10 || (waited - delay * 10) % 20) return;
      if ((act === 'arrive' && d.state !== 'B_GREEN') || (act === 'violate' && !d.aRed)) return;
      applySim(sim, ACTIONS[act].sim);
    };
  };
  for (const delay of [0, 2, 4, 9]) for (let lead = 0; lead < 30; lead += 5) passed(await play({ mode: 'wokwi', lead, human: person(delay) }), `người thao tác sau ${delay}s`);

  // Xe 115 đến lúc bất kỳ và qua ngay trước khi đèn kịp giữ xanh
  for (let lead = 0; lead < 30; lead += 3) {
    passed(await play({ mode: 'wokwi', ids: ['ambulance'], lead, human: (h, d, sim) => sim.emergencyArrive(), each: () => {},
      before: sim => { const tick = sim.tick; let n = 0; sim.tick = () => { tick(); if (++n % 25 === 0) sim.emergencyPass(); }; } }), `xe 115 qua sớm, sau ${lead}s`);
  }
  // Không ai cho xe 115 qua: phải nói đúng là hết 25 giây
  const forgot = await play({ mode: 'wokwi', ids: ['ambulance'], human: (h, d, sim) => { if (h.act === 'arrive' && !d.emergencyActive) sim.emergencyArrive(); } });
  assert.match(forgot.text, /Quá 25 giây/);
  assert.doesNotMatch(forgot.text, /RFID #2 xác nhận/);

  // Bỏ qua thao tác: ghi "Bỏ qua" và không thuyết minh điều chưa xảy ra
  const skipped = await play({ mode: 'wokwi', ids: ['ambulance', 'violation'], each: runner => runner.next() });
  assert.deepEqual(skipped.results, { ambulance: 'skip', violation: 'skip' });
  assert.doesNotMatch(skipped.text, /RFID #[12] (nhận ra|xác nhận)|vượt đèn đỏ\. Server/);

  // Thiết bị không phản hồi: báo "Chưa đạt" rồi chạy tiếp, không kẹt lại
  const deaf = await play({ ids: ['density', 'remote'], deaf: true });
  assert.deepEqual(deaf.results, { density: 'fail', remote: 'ok' });
  assert.match((await play({ ids: ['density'], deaf: true })).text, /chưa đạt/);

  // Mất kết nối 60 giây giữa chừng: báo cho người xem, có lại thì chạy tiếp và vẫn đạt
  const lost = await play({ ids: ['density'], off: [1, 61] });
  assert.deepEqual([lost.results, lost.warned, all.warned], [{ density: 'ok' }, true, false]);

  // Máy tính ngủ giữa chừng: khi dậy chạy tiếp, không ghi "Chưa đạt" oan
  for (let sleep = 1; sleep < 30; sleep += 2) passed(await play({ ids: ['density'], sleep }), `máy ngủ ở giây ${sleep}`);
  // Chưa bấm chạy mà thiết bị đã mất kết nối: vẫn báo cho người xem
  let now = 0, idle;
  const waiting = createRunner({ mode: 'wokwi', clock: () => now, change: v => { idle = v; } });
  waiting.tick(); assert.equal(idle.hint, null);
  now = 7000; waiting.tick(); assert.deepEqual([idle.running, idle.hint.kind], [false, 'warn']);

  // Đang chạy mà chọn kịch bản khác: chỉ kịch bản mới được ghi kết quả
  let moved = false;
  const switched = await play({ ids: ['cycle'], each: runner => { if (!moved) { moved = true; runner.start(['remote']); } } });
  assert.deepEqual(switched.results, { remote: 'ok' });

  // Dừng giữa chừng khi đèn đang nháy đêm: đèn phải về tự động
  const stopped = await play({ ids: ['remote'], each: (runner, d) => { if (d.state === 'NIGHT_BLINK') runner.stop(); } });
  assert.deepEqual([stopped.results, stopped.state], [{}, 'A_GREEN']);
}

module.exports = { testDemo };
