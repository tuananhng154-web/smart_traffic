// =========================================================================
// ESP32 GIẢ LẬP — chạy ngay trong trình duyệt, không cần mạch và không cần mạng.
// Logic mô phỏng lại firmware/smart_traffic_esp32c3.cpp và phát ra đúng định dạng
// gói /status, /event. Sửa luật trong firmware thì phải sửa cả file này.
// =========================================================================
(function (root) {
  const GREEN = 12, YELLOW = 3, FORCE_WAIT = 2, SHOW_MAX = 8;
  const PLATES = { "00:00:00:00": "CUU-THUONG-115", "11:11:11:11": "29A-123.45",
                   "22:22:22:22": "30G-678.90", "33:33:33:33": "30K-999.99" };
  const EMERG_UID = "00:00:00:00";

  function createSimulator(onStatus, onEvent, clock = () => Date.now()) {
    const input = { irA1: false, irA2: false, irB: false, usCm: 20 };
    let state, start, duration, bonus = 0, lastRem = -1;
    let emergency = false, hold = false, emergStart = 0;
    let redSince = 0, wasRed = false;
    let violations = 0, emergencies = 0, lastViolPlate = "", lastViolUid = "", lastViolAt = 0, lastRfid = "";
    let nextCar = 0, congestion = false, lastCongestionAt = 0;
    let blink = false, lastBlink = 0;

    const aIsRed = s => ["B_GREEN", "B_YELLOW", "MANUAL_B_GREEN", "FORCE_A_WAIT"].includes(s);
    const isStatic = () => hold || state === "NIGHT_BLINK" || state.startsWith("MANUAL");
    const remaining = () => isStatic() ? 0 : Math.max(0, duration - Math.floor((clock() - start) / 1000));

    function queues() {
      const qA = input.irA1 ? (input.irA2 ? 32 : 22) : 0;
      let qB = 0;
      if (input.irB) {
        const d = input.usCm;
        qB = d < 2 ? 35 : d <= 35 ? Math.max(6, 35 - d) : 6;
      }
      return { qA, qB, levelA: input.irA1 ? (input.irA2 ? 2 : 1) : 0, levelB: input.irB ? (qB >= 29 ? 2 : 1) : 0 };
    }
    const bonusFor = (self, other) => self - other < 5 ? 0 : Math.min(6, Math.floor((self - other) / 5));

    function lights() {
      const [a, b] = {
        A_GREEN: ["g", "r"], A_YELLOW: ["y", "r"], B_GREEN: ["r", "g"], B_YELLOW: ["r", "y"],
        MANUAL_A_GREEN: ["g", "r"], MANUAL_B_GREEN: ["r", "g"], FORCE_A_WAIT: ["r", "y"], FORCE_B_WAIT: ["y", "r"],
        NIGHT_BLINK: blink ? ["y", "y"] : ["", ""],
      }[state];
      return { aRed: a === "r", aYellow: a === "y", aGreen: a === "g", bRed: b === "r", bYellow: b === "y", bGreen: b === "g" };
    }

    function displays(rem) {
      if (hold || state === "NIGHT_BLINK") return [-2, -2];
      if (state.startsWith("MANUAL")) return [-1, -1];
      const a = state === "B_GREEN" ? rem + YELLOW : rem;
      const b = state === "A_GREEN" ? rem + YELLOW : rem;
      return [a, b].map(v => v > SHOW_MAX ? -2 : v);
    }

    function publish() {
      const q = queues(), rem = remaining(), [dispA, dispB] = displays(rem);
      const name = hold ? state + "_EMERG_HOLD" : state;
      onStatus({
        module: "SMART_TRAFFIC", state: name, remaining: rem, dispA, dispB, ...lights(),
        buzzer: emergency, emergencyActive: emergency, emergencyHold: hold,
        irA1: input.irA1, irA2: input.irA2, irB: input.irB,
        queueACm: q.qA, queueBCm: q.qB, usDistBCm: input.usCm, levelA: q.levelA, levelB: q.levelB,
        congestionBoth: congestion, densityBonusSec: bonus,
        violations, lastViolPlate, lastViolUid, emergencies, lastRfidUid: lastRfid,
      });
    }

    function event(type, detail, plate = "", uid = "") {
      onEvent({ type, detail, plate, uid, lane: "Làn A", violations, emergencies });
    }

    function enter(next, dur, extra = 0) {
      if (aIsRed(next) && !wasRed) redSince = clock();
      wasRed = aIsRed(next);
      state = next; start = clock(); duration = dur; bonus = extra; lastRem = -1;
      if (next === "NIGHT_BLINK") { blink = true; lastBlink = clock(); }
      publish();
    }

    function holdGreen() {
      if (hold) return;
      hold = true;
      event("EMERGENCY", "Đèn Xanh < 8s → dừng đếm giây, giữ luồng xanh cho xe 115 đi qua!");
      publish();
    }

    function finishEmergency(reason) {
      if (!emergency) return;
      emergency = false;
      event("EMERGENCY_PASSED", reason + " → tắt còi!", "CUU-THUONG-115", EMERG_UID);
      if (hold) { hold = false; start = clock(); duration = 3; lastRem = -1; }
      publish();
    }

    function approach(source) {
      if (emergency) return;
      emergency = true; hold = false; emergStart = clock(); emergencies++;
      const elapsed = Math.floor((clock() - start) / 1000);
      const rem = Math.max(0, duration - elapsed);
      const say = msg => event("EMERGENCY", `Xe 115 đang đến (${source}) | ${msg}`, "CUU-THUONG-115", EMERG_UID);

      if (state === "B_GREEN") {
        if (rem + YELLOW > 8) {
          say(`Làn A đang Đỏ ${rem + YELLOW}s (>8s) → rút về 8s`);
          duration = elapsed + 5; lastRem = -1;
        } else say(`Làn A đang Đỏ ${rem + YELLOW}s (≤8s) → tiếp tục đếm ngược`);
        publish();
      } else if (state === "B_YELLOW") {
        say(`Làn A sắp Xanh (${rem}s)`); publish();
      } else if (state === "A_GREEN") {
        say(`Làn A đang Xanh (${rem}s)`);
        if (rem < 8) holdGreen(); else publish();
      } else if (state === "MANUAL_B_GREEN" || state === "FORCE_B_WAIT") {
        say("rút Làn B về 5s Xanh");
        enter("B_GREEN", 5);
      } else {
        say("mở luồng xanh Làn A");
        enter("A_GREEN", GREEN);
        holdGreen();
      }
    }

    function swipeViolation(uid) {
      const plate = PLATES[uid], red = aIsRed(state), now = clock();
      if (uid === EMERG_UID) {
        finishEmergency("RFID #2 xác nhận xe 115 đã qua ngã tư");
        if (red) event("EXEMPT", "Xe ưu tiên 115 đi qua vạch đỏ → MIỄN PHẠT!", plate, uid);
        return;
      }
      if (!red || now - redSince < 500) return;
      if (uid === lastViolUid && now - lastViolAt < 1000) return;
      lastViolAt = now; violations++; lastViolPlate = plate; lastViolUid = uid;
      event("VIOLATION", `Phạt nguội: Biển số [${plate}] vượt đèn đỏ Làn A! (Tổng: ${violations})`, plate, uid);
      publish();
    }

    function command(cmd) {
      if (["AUTO", "FORCE_A", "FORCE_B", "NIGHT"].includes(cmd)) {
        emergency = false; hold = false;
        event("OVERRIDE", "ESP32 giả lập nhận lệnh " + cmd);
      }
      if (cmd === "AUTO") {
        // Không cắt ngang đèn Xanh/Vàng: phải qua đủ pha Vàng rồi mới đổi làn
        if (["B_GREEN", "MANUAL_B_GREEN", "FORCE_A_WAIT"].includes(state)) enter("B_YELLOW", YELLOW);
        else if (state === "FORCE_B_WAIT") enter("A_YELLOW", YELLOW);
        else if (state !== "A_YELLOW" && state !== "B_YELLOW") enter("A_GREEN", GREEN);
      } else if (cmd === "FORCE_A") {
        if (state === "B_GREEN" || state === "MANUAL_B_GREEN") enter("FORCE_A_WAIT", FORCE_WAIT);
        else enter("MANUAL_A_GREEN", 0);
      } else if (cmd === "FORCE_B") {
        if (state === "A_GREEN" || state === "MANUAL_A_GREEN") enter("FORCE_B_WAIT", FORCE_WAIT);
        else enter("MANUAL_B_GREEN", 0);
      } else if (cmd === "NIGHT") enter("NIGHT_BLINK", 0);
      else if (cmd === "EMERGENCY") {
        if (emergency) finishEmergency("Web Dashboard xác nhận xe 115 đã qua ngã tư");
        else approach("Web Dashboard");
      } else if (cmd === "RESET_STATS") {
        violations = emergencies = 0; lastViolPlate = lastViolUid = "";
        event("SYSTEM", "Đã reset bộ đếm vi phạm & ưu tiên");
        publish();
      }
    }

    // Gọi mỗi ~100ms
    function tick() {
      const now = clock();
      if (emergency && now - emergStart >= 25000) finishEmergency("Hết 25s không thấy xe qua RFID #2");

      const q = queues();
      const both = q.levelA === 2 && q.levelB === 2;
      if (both && (!congestion || now - lastCongestionAt >= 15000)) {
        lastCongestionAt = now;
        event("CONGESTION_BOTH", `Cả 2 làn cùng ùn tắc nặng (A=${q.qA}cm, B=${q.qB}cm) → chạy cân bằng 12s/12s`);
      }
      congestion = both;

      if (hold) return publish();
      if (state === "NIGHT_BLINK") {
        if (now - lastBlink >= 600) { lastBlink = now; blink = !blink; }
        return publish();
      }
      if (state.startsWith("MANUAL")) return publish();

      let rem = remaining();
      if (emergency && state === "A_GREEN" && rem < 8) return holdGreen();

      // Cộng bù mật độ khi còn > 8s
      if (rem > SHOW_MAX && (state === "A_GREEN" || (state === "B_GREEN" && !emergency))) {
        const lane = state[0];
        const target = lane === "A" ? bonusFor(q.qA, q.qB) : bonusFor(q.qB, q.qA);
        if (target > bonus) {
          const add = target - bonus;
          bonus = target; duration += add; rem += add;
          event("DENSITY", `Cộng bù Xanh ${lane}: +${add}s (tổng +${bonus}s | A=${q.qA}cm, B=${q.qB}cm)`);
        }
      }

      if (rem <= 0) {
        if (state === "A_GREEN") enter("A_YELLOW", YELLOW);
        else if (state === "B_GREEN") enter("B_YELLOW", YELLOW);
        else if (state === "FORCE_A_WAIT") enter("MANUAL_A_GREEN", 0);
        else if (state === "FORCE_B_WAIT") enter("MANUAL_B_GREEN", 0);
        else {
          const lane = state === "A_YELLOW" ? "B" : "A";
          const extra = lane === "B" ? (emergency ? 0 : bonusFor(q.qB, q.qA)) : bonusFor(q.qA, q.qB);
          enter(lane + "_GREEN", GREEN + extra, extra);
          if (extra) event("DENSITY", `Chốt đầu pha Xanh ${lane}: +${extra}s (A=${q.qA}cm, B=${q.qB}cm)`);
        }
        return;
      }
      // Gửi đều mỗi nhịp để dashboard cập nhật ngay khi đổi cảm biến
      lastRem = rem;
      publish();
    }

    enter("A_GREEN", GREEN);
    return {
      input, tick, command,
      emergencyArrive() { lastRfid = EMERG_UID; approach("RFID #1"); },
      emergencyPass()   { swipeViolation(EMERG_UID); },
      carPass()         { swipeViolation(["11:11:11:11", "22:22:22:22", "33:33:33:33"][nextCar++ % 3]); },
    };
  }

  root.createSimulator = createSimulator;
  if (typeof module !== "undefined") module.exports = { createSimulator };
})(typeof window !== "undefined" ? window : globalThis);
