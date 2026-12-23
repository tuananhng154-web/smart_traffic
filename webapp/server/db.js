// Lưu trữ lịch sử bằng SQLite có sẵn trong Node (node:sqlite)
const { DatabaseSync } = require('node:sqlite');

const KEEP_MS = 7 * 24 * 3600 * 1000;

function openDb(file) {
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS telemetry (
      ts INTEGER NOT NULL, state TEXT, remaining INTEGER,
      queue_a REAL, queue_b REAL, us_b REAL,
      ir_a1 INTEGER, ir_a2 INTEGER, ir_b INTEGER,
      bonus INTEGER, congestion INTEGER, emergency INTEGER);
    CREATE INDEX IF NOT EXISTS idx_telemetry_ts ON telemetry(ts);
    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER NOT NULL,
      type TEXT NOT NULL, detail TEXT, plate TEXT, uid TEXT, lane TEXT);
    CREATE INDEX IF NOT EXISTS idx_events_ts ON events(ts);
  `);

  const insTel = db.prepare(`INSERT INTO telemetry VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`);
  const insEv = db.prepare(`INSERT INTO events (ts,type,detail,plate,uid,lane) VALUES (?,?,?,?,?,?)`);
  const num = v => (Number.isFinite(Number(v)) ? Number(v) : 0);
  const str = (v, max = 300) => String(v ?? '').slice(0, max);

  return {
    addTelemetry(d, ts = Date.now()) {
      insTel.run(ts, str(d.state, 40), num(d.remaining), num(d.queueACm), num(d.queueBCm), num(d.usDistBCm),
        +!!d.irA1, +!!d.irA2, +!!d.irB, num(d.densityBonusSec), +!!d.congestionBoth, +!!d.emergencyActive);
    },
    addEvent(e, ts = Date.now()) {
      const row = { ts, type: str(e.type || 'EVENT', 30), detail: str(e.detail), plate: str(e.plate, 40), uid: str(e.uid, 40), lane: str(e.lane, 20) };
      const r = insEv.run(row.ts, row.type, row.detail, row.plate, row.uid, row.lane);
      return { id: Number(r.lastInsertRowid), ...row };
    },
    // Gộp mẫu theo khoảng thời gian để biểu đồ luôn ~120 điểm
    history(minutes, points = 120) {
      const since = Date.now() - minutes * 60000;
      const size = Math.max(1000, Math.floor((minutes * 60000) / points));
      const series = db.prepare(`
        SELECT (ts / ${size}) * ${size} AS t, ROUND(AVG(queue_a),1) AS queueA, ROUND(AVG(queue_b),1) AS queueB
        FROM telemetry WHERE ts >= ? GROUP BY t ORDER BY t`).all(since);
      const bucket = Math.max(60000, Math.floor((minutes * 60000) / 20));
      const violations = db.prepare(`
        SELECT (ts / ${bucket}) * ${bucket} AS t, COUNT(*) AS n
        FROM events WHERE ts >= ? AND type = 'VIOLATION' GROUP BY t ORDER BY t`).all(since);
      return { since, size, bucket, series, violations };
    },
    stats(minutes) {
      const since = Date.now() - minutes * 60000;
      const t = db.prepare(`SELECT COUNT(*) AS samples, ROUND(AVG(queue_a),1) AS avgA, ROUND(AVG(queue_b),1) AS avgB
                            FROM telemetry WHERE ts >= ?`).get(since);
      const counts = {};
      for (const r of db.prepare(`SELECT type, COUNT(*) AS n FROM events WHERE ts >= ? GROUP BY type`).all(since)) counts[r.type] = r.n;
      const topPlates = db.prepare(`SELECT plate, COUNT(*) AS n FROM events WHERE ts >= ? AND type = 'VIOLATION'
                                    GROUP BY plate ORDER BY n DESC LIMIT 5`).all(since);
      return { ...t, counts, topPlates };
    },
    events({ type, q, limit = 100 }) {
      const where = [], args = [];
      if (type) { where.push('type = ?'); args.push(type); }
      if (q) { where.push('(plate LIKE ? OR uid LIKE ? OR detail LIKE ?)'); args.push(`%${q}%`, `%${q}%`, `%${q}%`); }
      return db.prepare(`SELECT * FROM events ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
                         ORDER BY id DESC LIMIT ?`).all(...args, limit);
    },
    telemetryRows: (limit = 5000) => db.prepare(`SELECT * FROM telemetry ORDER BY ts DESC LIMIT ?`).all(limit),
    purge() {
      const before = Date.now() - KEEP_MS;
      db.prepare('DELETE FROM telemetry WHERE ts < ?').run(before);
      db.prepare('DELETE FROM events WHERE ts < ?').run(before);
    },
    close: () => db.close(),
  };
}

module.exports = { openDb };
