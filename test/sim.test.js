const test = require("node:test");
const assert = require("node:assert/strict");
const S = require("../js/sim.js");

const places = [];
for (let y = 0.7; y < S.H; y += 1.3) for (let x = 0.7; x < S.W; x += 1.3) places.push({ x, y });
const still = () => S.random(1);
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;

test("ไม่มีสัญญาณรบกวน ToF TDoA และ AoA ต้องได้ตำแหน่งจริงทุกจุดในอาคาร", () => {
  for (const p of places) {
    const r = S.measureRanges(p, still(), 0);
    for (const [name, got] of [["tof", S.tof(r)], ["tdoa", S.tdoa(S.differences(r))], ["aoa", S.aoa(S.measureAngles(p, still(), 0))]])
      assert.ok(S.dist(p, got) < 0.1, `${name} ที่ ${p.x.toFixed(1)},${p.y.toFixed(1)} คลาด ${S.dist(p, got).toFixed(2)}`);
  }
});

test("TDoA ไม่เปลี่ยนเมื่อนาฬิกาของแท็กเพี้ยน เพราะใช้แค่ส่วนต่าง", () => {
  const r = S.measureRanges({ x: 6, y: 8 }, still(), 0);
  assert.ok(S.dist(S.tdoa(S.differences(r.map((x) => x + 5))), { x: 6, y: 8 }) < 0.1);
});

test("เส้นไฮเพอร์โบลาผ่านตำแหน่งจริง และทุกจุดบนเส้นมีส่วนต่างเท่ากัน", () => {
  for (const p of places.filter((_, i) => i % 7 === 0))
    for (const b of S.ANCHORS.slice(1)) {
      const a = S.ANCHORS[0], d = S.dist(b, p) - S.dist(a, p);
      const line = S.hyperbola(a, b, d, 4000);
      assert.ok(Math.min(...line.map((q) => S.dist(p, q))) < 0.1);
      for (const q of line.filter((_, i) => i % 200 === 0)) assert.ok(Math.abs(S.dist(b, q) - S.dist(a, q) - d) < 0.05);
    }
});

test("ความแรงสัญญาณอ่อนลงตามระยะและเมื่อผ่านผนัง", () => {
  const ap = { x: 2, y: 1 };
  assert.ok(S.rssi(ap, { x: 3, y: 1 }) > S.rssi(ap, { x: 6, y: 1 }));
  assert.equal(S.crossings(ap, { x: 6, y: 1 }, S.WALLS), 0);
  assert.equal(S.crossings(ap, { x: 8, y: 1 }, S.WALLS), 1);
  assert.equal(S.crossings({ x: 3.6, y: 4 }, { x: 3.6, y: 6 }, S.WALLS), 0, "ผ่านประตูไม่นับ");
});

test("ค่าจากเครื่องส่งเครื่องเดียวชี้ตำแหน่งไม่ได้ แต่ทั้งชุดชี้ได้", () => {
  const spot = S.MAP[23];
  assert.ok(S.MAP.filter((m) => Math.abs(m.signal[0] - spot.signal[0]) < 2).length > 1);
  assert.equal(S.fingerprint(spot.signal).best[0].i, 23);
  assert.ok(S.dist(S.fingerprint(spot.signal), spot) < 1);
});

test("ย้ายตู้เหล็กโดยไม่ทำแผนที่ใหม่ ความคลาดเคลื่อนต้องเพิ่ม", () => {
  const run = (cabinets) => { const rnd = S.random(3); return mean(places.map((p) => S.dist(p, S.fingerprint(S.measureRssi(p, S.APS, rnd, 1, { cabinets }))))); };
  assert.ok(run(true) > run(false) * 1.15, `${run(false)} -> ${run(true)}`);
});

test("Proximity ตอบห้องถูกเมื่อยืนใต้ Beacon", () => {
  for (const b of S.BEACONS) assert.equal(S.proximity(S.measureRssi(b, S.BEACONS, still(), 0)).room, S.roomAt(b));
});

test("ผลเปรียบเทียบเหมือนเดิมทุกครั้ง และลำดับสมเหตุผล", () => {
  const a = S.compare();
  console.log(a);
  assert.deepEqual(a, S.compare());
  assert.ok(a.uwb.median < a.aoa.median && a.aoa.median < a.fingerprint.median && a.fingerprint.median < a.gps.median);
  for (const r of Object.values(a)) assert.ok(r.median < r.p90);
  assert.ok(S.compare(2).fingerprint.median > S.compare(0.5).fingerprint.median);
});

// บทเรียนชวนให้ผู้อ่านลองสามอย่างนี้ ถ้าแก้แบบจำลองแล้วไม่เกิดขึ้น ต้องแก้ข้อความด้วย
test("สิ่งที่บทเรียนชวนให้ลอง เกิดขึ้นจริงในแบบจำลอง", () => {
  const rnd = S.random(5);
  const times = (f) => mean(Array.from({ length: 300 }, f));
  const rightRoom = (p) => times(() => Number(S.proximity(S.measureRssi(p, S.BEACONS, rnd)).room === S.roomAt(p)));
  assert.ok(rightRoom({ x: 4, y: 9.5 }) > 0.95 && rightRoom({ x: 1, y: 6 }) < 0.5, "ปลายโถงตอบผิดบ่อย");
  const angle = (p) => times(() => S.dist(p, S.aoa(S.measureAngles(p, rnd))));
  assert.ok(angle({ x: 10, y: 1 }) > 2 * angle({ x: 10, y: 8 }), "ชิดผนังตัวรับแล้วคลาดมาก");
});
