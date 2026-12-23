// KỊCH BẢN DEMO: nội dung 7 kịch bản và bộ chạy. Không đụng tới giao diện nên kiểm thử được bằng Node.
// Nguyên tắc: câu thuyết minh chỉ hiện sau khi dữ liệu thiết bị gửi về chứng minh điều đó đã xảy ra.

const GREEN = 12;                         // giây xanh chuẩn, giống firmware
const cm = v => `${Math.round(v)} cm`;
const inCycle = d => /^[AB]_(GREEN|YELLOW)$/.test(d.state) && !d.emergencyActive;

// Thao tác ngoài mặt đường. Thiết bị giả lập: web tự làm (sim). Wokwi, mạch thật: web hướng dẫn người làm.
export const ACTIONS = {
  clear: { sim: { irA1: false, irA2: false, irB: false, usCm: 40 },
    wokwi: 'gạt cả 3 công tắc IR sang phải', real: 'lấy hết xe ra khỏi hai làn' },
  jamA: { sim: { irA1: true, irA2: true, irB: false, usCm: 40 },
    wokwi: 'gạt IR1 và IR2 sang trái, IR3 sang phải', real: 'xếp xe che cả IR1 và IR2 ở làn A, để trống làn B' },
  clearA: { sim: { irA1: false, irA2: false },
    wokwi: 'gạt IR1 và IR2 về bên phải', real: 'cho xe làn A chạy hết' },
  jamBoth: { sim: { irA1: true, irA2: true, irB: true, usCm: 3 },
    wokwi: 'gạt cả 3 công tắc IR sang trái, bấm vào cảm biến siêu âm rồi kéo về 3 cm', real: 'xếp xe che cả 3 cảm biến IR và sát cảm biến siêu âm' },
  calm: { sim: { irA1: true, irA2: false, irB: true, usCm: 15 },
    wokwi: 'gạt cả 3 công tắc IR sang phải', real: 'lấy hết xe ra khỏi hai làn' },
  arrive: { sim: { action: 'emergencyArrive' },
    wokwi: 'ngay khi làn B vừa xanh, bấm nút xanh dương "115 den"', real: 'ngay khi làn B vừa xanh, cho xe 115 qua RFID #1 ở đầu làn A' },
  pass: { sim: { action: 'emergencyPass' },
    wokwi: 'bấm nút xanh lá "115 qua"', real: 'cho xe 115 qua RFID #2 ở vạch dừng' },
  violate: { sim: { action: 'car' },
    wokwi: 'khi làn A đang đỏ, bấm nút đỏ "Xe thuong"', real: 'khi làn A đang đỏ, đẩy xe thường qua RFID #2' },
};

// Mỗi bước:  act | cmd | ui = việc cần làm (không có = chỉ quan sát)    ready = điều kiện để làm
//            when = bằng chứng bước đã xảy ra    skip = bước không còn phù hợp    wait = câu hiện khi chờ
//            say = câu thuyết minh (không có = làm lặng lẽ)
// Tham số:   d = trạng thái mới nhất    c.saw(loại) = sự kiện mới nhất trong kịch bản này
//            c.was.x = trường x từng khác 0 trong kịch bản này    c.result = kết quả của ui
export const SCENARIOS = [
  { id: 'cycle', name: 'Chu kỳ đèn khi đường vắng', goal: 'Đường vắng: hai làn thay nhau đi theo chu kỳ cố định.',
    steps: [
      { act: 'clear', when: d => !d.irA1 && !d.irA2 && !d.irB },
      { cmd: 'AUTO', wait: 'Đợi làn A chuyển xanh', when: d => d.state === 'A_GREEN' && d.remaining > 8 && !d.densityBonusSec,
        say: `Làn A xanh ${GREEN} giây, làn B đỏ.` },
      { when: d => d.state === 'A_GREEN' && d.remaining <= 8, say: 'Còn 8 giây, bảng số trên trụ đèn mới sáng và đếm ngược.' },
      { when: d => d.state === 'A_YELLOW', say: 'Đèn vàng 3 giây để xe kịp dừng.' },
      { when: d => d.state === 'B_GREEN', say: `Đến lượt làn B xanh ${GREEN} giây. Trọn một chu kỳ là 30 giây.` },
    ] },

  { id: 'density', name: 'Làn A đông, thêm giờ xanh', goal: 'Làn nào đông hơn thì được thêm giờ xanh.', fresh: true,
    steps: [
      { act: 'jamA', when: d => d.levelA === 2 && !d.queueBCm,
        say: d => `IR1 và IR2 cùng báo có xe: hàng xe làn A dài ${cm(d.queueACm)}, làn B trống.` },
      { wait: 'Đợi lượt xanh tiếp theo của làn A', when: d => d.state === 'A_GREEN' && d.densityBonusSec > 0,
        say: d => `Làn A xanh ${GREEN + d.densityBonusSec} giây thay vì ${GREEN}: cứ dài hơn làn B 5 cm thì thêm 1 giây, tối đa 6 giây.` },
      { act: 'clearA', skip: (d, c) => !c.was.queueACm, when: d => !d.queueACm,
        say: `Xe đã thoát hết, lượt sau làn A trở lại ${GREEN} giây.` },
    ] },

  { id: 'congestion', name: 'Cả hai làn cùng tắc', goal: 'Cả hai làn cùng đông thì không ưu tiên làn nào.',
    steps: [
      { act: 'jamBoth', when: d => d.congestionBoth,
        say: d => `Làn A ${cm(d.queueACm)}, làn B ${cm(d.queueBCm)}: hệ thống báo ùn tắc cả hai làn.` },
      // Còn > 8 giây mà chưa cộng nghĩa là luật đã xét và không cộng
      { wait: 'Đợi lượt xanh tiếp theo', hold: 3000,
        when: d => d.congestionBoth && /^[AB]_GREEN$/.test(d.state) && d.remaining > 8 && !d.densityBonusSec,
        say: `Hai hàng xe dài gần bằng nhau nên không cộng giờ: mỗi làn vẫn xanh ${GREEN} giây.` },
    ] },

  { id: 'ambulance', name: 'Nhường đường xe 115', goal: 'Xe cứu thương tới làn A phải được đi sớm nhất có thể.',
    steps: [
      // Làn A không được cộng giờ, để xe 115 kịp qua trước giới hạn 25 giây
      { act: 'calm', when: d => !d.congestionBoth && d.queueACm - d.queueBCm < 5 },
      { act: 'arrive', ready: d => d.state === 'B_GREEN' && d.remaining >= 6, wait: 'Đợi làn B xanh để xe 115 gặp đèn đỏ',
        when: d => d.emergencyActive,
        say: (d, c) => {
          // Số giây đỏ lúc xe tới lấy từ nội dung sự kiện, ví dụ "Lan A dang Do 11s (>8s) -> Rut ve 8s"
          const detail = c.saw('EMERGENCY')?.detail || '', red = /(\d+)s/.exec(detail)?.[1];
          return 'RFID #1 nhận ra xe 115, còi bật, ' + (detail.includes('>8s') ? `đèn đỏ làn A rút từ ${red} giây còn 8 giây.`
            : d.aGreen || !red ? 'làn A được giữ xanh.' : `đèn đỏ làn A chỉ còn ${red} giây nên đếm tiếp.`);
        } },
      { skip: d => !d.emergencyActive, wait: 'Đợi hết đèn đỏ', when: d => d.aGreen, say: 'Làn A xanh: các xe phía trước chạy trước để mở đường.' },
      { skip: d => !d.emergencyActive, when: d => d.emergencyHold, say: 'Xe 115 chưa qua nên đèn xanh được giữ, đồng hồ dừng đếm.' },
      { act: 'pass', skip: (d, c) => !c.was.emergencyActive, when: d => !d.emergencyActive,
        say: (d, c) => /25s/.test(c.saw('EMERGENCY_PASSED')?.detail) ? 'Quá 25 giây không thấy xe 115 đi qua, hệ thống tự kết thúc ưu tiên.'
          : `RFID #2 xác nhận xe 115 đã qua: tắt còi${c.was.emergencyHold ? ', làn A đếm lại từ 3 giây' : ''}.` },
    ] },

  { id: 'violation', name: 'Xe vượt đèn đỏ', goal: 'Làn A đỏ mà xe vẫn qua vạch dừng thì bị ghi biển số.',
    steps: [
      // Firmware bỏ qua 0,5 giây đầu đèn đỏ
      { act: 'violate', ready: d => d.aRed && (d.state === 'B_GREEN' || d.remaining >= 2), settle: 700, wait: 'Đợi lượt đỏ tiếp theo của làn A',
        when: (d, c) => c.saw('VIOLATION'),
        say: (d, c) => `Xe ${c.saw('VIOLATION').plate} vượt đèn đỏ. Server đã lưu biển số và thời điểm vào bản ghi số ${c.saw('VIOLATION').id}.` },
    ] },

  { id: 'remote', name: 'Điều khiển từ xa', goal: 'Đổi chế độ đèn từ web, lệnh tới thiết bị qua MQTT.',
    steps: [
      { cmd: 'NIGHT', when: d => d.state === 'NIGHT_BLINK', say: 'Web gửi lệnh NIGHT: cả hai làn nháy vàng như ban đêm.' },
      { cmd: 'FORCE_B', when: d => d.state === 'MANUAL_B_GREEN', say: 'Lệnh FORCE_B: giữ xanh làn B cho tới khi có lệnh mới.' },
      { cmd: 'AUTO', when: d => d.state === 'B_YELLOW', say: 'Lệnh AUTO: làn B qua đủ 3 giây vàng rồi mới đổi làn.' },
      { when: d => d.state === 'A_GREEN', say: 'Làn A xanh, đèn trở lại chu kỳ tự động.' },
    ] },

  { id: 'history', name: 'Xem lại lịch sử', goal: 'Số đo và sự kiện đều được lưu để xem lại.',
    steps: [
      { ui: 'history', when: (d, c) => c.result > 0, say: 'Độ dài hàng xe của hai làn trong 5 phút qua, đọc từ cơ sở dữ liệu.' },
      { ui: 'violations', when: (d, c) => c.result >= 0,
        say: (d, c) => c.result ? 'Nhật ký vi phạm có biển số và thời điểm, tải được thành file CSV.' : 'Nhật ký vi phạm: chưa có xe nào vượt đèn đỏ.' },
    ] },
];

// Kịch bản có fresh, khi chạy riêng: dọn đường rồi bắt đầu từ đầu pha xanh làn A cho đỡ chờ
const FRESH = [
  { act: 'clear', when: d => !d.irA1 && !d.irA2 && !d.irB },
  { cmd: 'AUTO', when: d => d.state === 'A_GREEN' && d.remaining > 9 && !d.densityBonusSec },
];
const LOST = {
  virtual: 'Thiết bị giả lập không gửi dữ liệu. Kiểm tra server còn đang chạy.',
  wokwi: 'Không nhận được dữ liệu từ Wokwi. Bấm nút Play trên Wokwi và để cửa sổ đó luôn hiện.',
  real: 'Không nhận được dữ liệu từ mạch. Kiểm tra nguồn và WiFi.',
};

/* mode: 'virtual' | 'wokwi' | 'real'
   sim(gói), command(lệnh), ui(màn hình) → việc bộ chạy nhờ bên ngoài làm; change(v) → báo giao diện vẽ lại */
export function createRunner({ mode, sim, command, ui, change, clock = Date.now }) {
  const RETRY = 4000, FAIL = 45000, OFFLINE = 6000;
  const auto = mode === 'virtual', results = {};
  let plan = [], p = 0, steps = [], n = 0, skipped = false;
  let cap = { text: '', at: 0, hold: 0 }, since = 0, readyAt = 0, actedAt = 0, pausedAt = 0;
  let last = null, lastAt = clock(), seen = [], was = {}, result, moved = false, shown = '';
  const ctx = { saw: type => seen.findLast(e => e.type === type), get was() { return was; }, get result() { return result; } };

  // hold = thời gian đủ để đọc câu; goal = câu mở đầu, không bắt thao tác đầu tiên phải chờ
  const speak = (text, hold, goal) => { cap = { text, goal, at: clock(), hold: hold ?? Math.max(2500, text.split(' ').length * 300) }; };
  const reading = () => clock() < cap.at + cap.hold;
  const due = () => cap.goal || !reading();
  const offline = () => clock() - lastAt > OFFLINE;
  const advance = () => { n++; since = clock(); readyAt = actedAt = 0; result = undefined; };

  function open() {
    const sc = plan[p];
    // Bước 0 luôn đưa đèn về chu kỳ tự động
    steps = [{ cmd: 'AUTO', when: inCycle }, ...(auto && p === 0 && sc.fresh ? FRESH : []), ...sc.steps];
    n = -1; advance();
    skipped = false; seen = []; was = {};
    results[sc.id] = 'run';
    speak(sc.goal, 2500, true);
  }
  function close(res) {
    results[plan[p].id] = res;
    if (++p < plan.length) return open();
    speak(plan.length > 1 ? `Đã chạy xong, ${plan.filter(s => results[s.id] === 'ok').length}/${plan.length} kịch bản đạt.`
      : `Kịch bản "${plan[0].name}" ${{ ok: 'đã chạy xong.', skip: 'đã chạy xong, có bước bị bỏ qua.', fail: 'chưa đạt: thiết bị không phản ứng như mong đợi.' }[res]}`);
    finish();
  }
  function finish() {
    plan = []; steps = []; pausedAt = 0;
    if (auto) sim({ auto: true });
    if (last && !inCycle(last)) command('AUTO');
    if (moved) ui('demo');
    moved = false;
  }

  function perform(step) {
    const now = clock();
    // Có người đổi chế độ giữa chừng: đưa đèn về tự động rồi mới làm tiếp
    const astray = !step.cmd && /^(NIGHT|MANUAL|FORCE)/.test(last.state);
    if (step.ready && !astray && !step.ready(last, ctx)) { readyAt = 0; return; }
    readyAt ||= now;
    if (now - readyAt < (step.settle || 0) || (actedAt && now - actedAt < RETRY)) return;
    actedAt = now;
    if (astray) return command('AUTO');
    if (step.act && auto) sim(ACTIONS[step.act].sim);
    if (step.cmd) command(step.cmd);
    if (step.ui) {
      const at = [p, n].join();
      moved = true;
      Promise.resolve(ui(step.ui)).then(v => { if (at === [p, n].join()) result = v; }, () => {});
    }
  }

  function tick() {
    while (plan.length && !pausedAt) {
      const step = steps[n];
      if (!step) { if (reading()) break; close(skipped ? 'skip' : 'ok'); continue; }
      if (!last || offline()) break;
      if (step.skip?.(last, ctx)) { advance(); continue; }
      if (step.when(last, ctx)) {
        if (step.say && reading()) break;
        if (step.say) speak(typeof step.say === 'function' ? step.say(last, ctx) : step.say, step.hold);
        advance(); continue;
      }
      if (auto && clock() - since > FAIL) { close('fail'); continue; }
      if (due()) perform(step);
      break;
    }
    draw();
  }

  function hint() {
    const step = steps[n];
    if (offline()) return { kind: 'warn', text: LOST[mode] };
    if (!step || !last || step.when(last, ctx)) return null;
    if (step.act && !auto) return { kind: 'todo', act: step.act, text: ACTIONS[step.act][mode] };
    if (step.wait && due() && !(step.ready && readyAt)) return { kind: 'wait', text: step.wait };
    if (step.cmd && actedAt && clock() - actedAt > 1500) return { kind: 'wait', text: `Đã gửi lệnh ${step.cmd}, chờ thiết bị thực hiện` };
    return null;
  }
  function draw() {
    const sc = plan[p];
    const v = { running: !!sc, paused: !!pausedAt, id: sc?.id, name: sc?.name, number: p + 1, total: plan.length,
      text: cap.text, hint: hint(), results };
    const key = JSON.stringify(v);
    if (key !== shown) { shown = key; change(v); }
  }

  return {
    get running() { return !!plan.length; },
    start(ids = SCENARIOS.map(s => s.id)) {
      if (plan.length) delete results[plan[p].id];
      plan = SCENARIOS.filter(s => ids.includes(s.id));
      p = pausedAt = 0;
      for (const s of plan) delete results[s.id];
      if (auto) sim({ auto: false });
      open(); tick();
    },
    stop() {
      if (!plan.length) return;
      delete results[plan[p].id];
      speak(''); finish(); draw();
    },
    pause() {
      if (!plan.length) return;
      const gap = clock() - pausedAt;
      if (pausedAt) { cap.at += gap; since += gap; actedAt &&= actedAt + gap; pausedAt = 0; }
      else pausedAt = clock();
      tick();
    },
    // Đang đọc: sang bước sau ngay. Đang chờ: bỏ qua bước này.
    next() {
      if (!plan.length) return;
      if (pausedAt) this.pause();
      const step = steps[n], proven = last && step?.when(last, ctx);
      if (step && !proven && (due() || (step.act && !auto))) { skipped = true; advance(); }
      cap.hold = 0;
      tick();
    },
    status(d) {
      if (offline()) since = clock();              // lúc mất dữ liệu (đứt mạng, máy ngủ) không tính là thời gian chờ
      last = d; lastAt = clock();
      if (n > 0) for (const k in d) if (d[k]) was[k] = true;
      tick();
    },
    event(e) { if (plan.length && n > 0) seen.push(e); },
    tick,
  };
}
