// แบบจำลองอาคารและการหาตำแหน่ง หน่วยเป็นเมตร ไม่ยุ่งกับหน้าจอ
// เทคนิคทุกอย่างเห็นเฉพาะค่าที่ "วัดได้" (มีสัญญาณรบกวน) ไม่เห็นตำแหน่งจริง
const Sim = (() => {
  const W = 20, H = 12;

  const ROOMS = [
    { name: "ห้องเรียน 1", box: [0, 0, 7, 5] },
    { name: "ห้องเรียน 2", box: [7, 0, 13, 5] },
    { name: "ห้องแล็บ", box: [13, 0, 20, 5] },
    { name: "โถงทางเดิน", box: [0, 5, 20, 7] },
    { name: "ห้องสมุด", box: [0, 7, 8, 12] },
    { name: "ห้องประชุม", box: [8, 7, 13, 12] },
    { name: "สำนักงาน", box: [13, 7, 20, 12] },
  ];
  // ผนังภายใน เว้นช่องประตูไว้
  const WALLS = [
    [0, 5, 3, 5], [4.2, 5, 9.5, 5], [10.7, 5, 16, 5], [17.2, 5, 20, 5],
    [0, 7, 4, 7], [5.2, 7, 10, 7], [11.2, 7, 16, 7], [17.2, 7, 20, 7],
    [7, 0, 7, 5], [13, 0, 13, 5], [8, 7, 8, 12], [13, 7, 13, 12],
  ];
  // ตู้เหล็กที่ยกมาตั้งหลังทำแผนที่สัญญาณเสร็จแล้ว
  const CABINETS = [[1, 3.4, 6, 3.4], [14.5, 3.4, 19, 3.4], [2, 8.6, 7, 8.6]];

  const APS = [{ x: 2, y: 1 }, { x: 18, y: 1.5 }, { x: 3, y: 11 }, { x: 17, y: 10.5 }];
  const BEACONS = ROOMS.map((r) => ({ x: (r.box[0] + r.box[2]) / 2, y: (r.box[1] + r.box[3]) / 2, room: r.name }));
  const ANCHORS = [{ x: 0.5, y: 0.5 }, { x: 19.5, y: 0.5 }, { x: 0.5, y: 11.5 }, { x: 19.5, y: 11.5 }];
  const ARRAYS = [{ x: 0.6, y: 0.6 }, { x: 19.4, y: 0.6 }];

  // ความคลาดเคลื่อนของการวัดที่ระดับ "ปานกลาง"
  const SIGMA = { gps: 12, rssi: 4, range: 0.1, angle: (5 * Math.PI) / 180 };
  const PATH_LOSS = 2.2, WALL_DB = 4, CABINET_DB = 14;

  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const inside = (p) => ({ x: clamp(p.x, 0, W), y: clamp(p.y, 0, H) });
  const roomAt = (p) => ROOMS.find(({ box: [x1, y1, x2, y2] }) => p.x >= x1 && p.x <= x2 && p.y >= y1 && p.y <= y2)?.name ?? "";
  const turn = (a) => Math.atan2(Math.sin(a), Math.cos(a));

  // สุ่มแบบตั้งต้นได้ เพื่อให้ผลเปรียบเทียบเหมือนเดิมทุกครั้งที่เปิด
  function random(seed) {
    let s = seed >>> 0;
    return () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const gauss = (rnd, sigma) => (sigma ? sigma * Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd()) : 0);

  function crossings(a, b, walls) {
    const side = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
    return walls.filter(([x1, y1, x2, y2]) => {
      const c = { x: x1, y: y1 }, d = { x: x2, y: y2 };
      return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
    }).length;
  }

  // ความแรงสัญญาณ (dBm) อ่อนลงตามระยะแบบลอการิทึม และหายไปอีกเมื่อผ่านผนัง
  function rssi(from, to, { cabinets = false } = {}) {
    const loss = 10 * PATH_LOSS * Math.log10(Math.max(dist(from, to), 0.5));
    return -40 - loss - WALL_DB * crossings(from, to, WALLS) - (cabinets ? CABINET_DB * crossings(from, to, CABINETS) : 0);
  }

  // ---------- วัด ----------
  const measureGps = (p, rnd, noise = 1) => ({ x: p.x + gauss(rnd, SIGMA.gps * noise), y: p.y + gauss(rnd, SIGMA.gps * noise) });
  const measureRssi = (p, sources, rnd, noise = 1, options) => sources.map((s) => rssi(s, p, options) + gauss(rnd, SIGMA.rssi * noise));
  const measureRanges = (p, rnd, noise = 1) => ANCHORS.map((a) => Math.max(0, dist(a, p) + gauss(rnd, SIGMA.range * noise)));
  const measureAngles = (p, rnd, noise = 1) => ARRAYS.map((a) => turn(Math.atan2(p.y - a.y, p.x - a.x) + gauss(rnd, SIGMA.angle * noise)));

  // ---------- คำนวณตำแหน่งจากค่าที่วัด ----------
  // แผนที่สัญญาณ: เดินเก็บค่าจากทุกเครื่องส่งไว้ที่ทุกจุด ห่างกัน 2 เมตร
  const MAP = [];
  for (let y = 1; y < H; y += 2) for (let x = 1; x < W; x += 2) MAP.push({ x, y, signal: APS.map((a) => rssi(a, { x, y })) });

  function fingerprint(measured) {
    const ranked = MAP.map((m, i) => ({ i, m, gap: Math.hypot(...m.signal.map((s, k) => s - measured[k])) })).sort((a, b) => a.gap - b.gap);
    const best = ranked.slice(0, 3);
    let sum = 0, x = 0, y = 0;
    for (const { m, gap } of best) {
      const w = 1 / (gap + 0.5);
      sum += w; x += w * m.x; y += w * m.y;
    }
    return { x: x / sum, y: y / sum, best, ranked };
  }

  const proximity = (measured) => BEACONS[measured.indexOf(Math.max(...measured))];

  // หาจุดที่ขัดกับค่าที่วัดน้อยที่สุด เริ่มจากกวาดหยาบทั้งอาคารแล้วซอยละเอียด
  function solve(cost) {
    let best = { x: 0, y: 0 }, low = Infinity;
    const look = (x, y) => {
      const p = inside({ x, y }), c = cost(p);
      if (c < low) { low = c; best = p; return true; }
      return false;
    };
    for (let y = 0; y <= H; y += 1) for (let x = 0; x <= W; x += 1) look(x, y);
    for (let step = 0.5; step > 0.004; step /= 2) {
      let moved = true;
      while (moved) {
        moved = false;
        const { x, y } = best;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) moved = look(x + dx * step, y + dy * step) || moved;
      }
    }
    return best;
  }
  const square = (v) => v * v;
  const tof = (ranges) => solve((p) => ANCHORS.reduce((s, a, i) => s + square(dist(a, p) - ranges[i]), 0));
  // TDoA รู้แค่ว่าถึงเสาแต่ละต้นช้ากว่าเสาแรกเท่าไร ไม่รู้ระยะจริง
  const differences = (ranges) => ranges.slice(1).map((r) => r - ranges[0]);
  const tdoa = (diffs) => solve((p) => diffs.reduce((s, d, i) => s + square(dist(ANCHORS[i + 1], p) - dist(ANCHORS[0], p) - d), 0));
  function aoa(angles) {
    const [a, b] = ARRAYS;
    const [u, v] = angles.map((t) => ({ x: Math.cos(t), y: Math.sin(t) }));
    const cross = u.x * v.y - u.y * v.x;
    const along = ((b.x - a.x) * v.y - (b.y - a.y) * v.x) / cross;
    const other = ((b.x - a.x) * u.y - (b.y - a.y) * u.x) / cross;
    if (along >= 0 && other >= 0 && Number.isFinite(along)) return inside({ x: a.x + along * u.x, y: a.y + along * u.y });
    // เส้นสองเส้นไม่ตัดกัน (แท็กอยู่เกือบแนวเดียวกับตัวรับ) ใช้จุดที่มุมใกล้เคียงที่สุดแทน
    return solve((p) => ARRAYS.reduce((s, r, i) => s + square(turn(Math.atan2(p.y - r.y, p.x - r.x) - angles[i])), 0));
  }

  // จุดบนไฮเพอร์โบลา: ทุกจุดที่ระยะถึง b ลบระยะถึง a เท่ากับ d
  function hyperbola(a, b, d, count = 60) {
    const f = dist(a, b) / 2;
    const u = clamp(-d / 2, -f * 0.999, f * 0.999);
    const v = Math.sqrt(f * f - u * u);
    const c = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const ex = (b.x - a.x) / (2 * f), ey = (b.y - a.y) / (2 * f);
    return Array.from({ length: count + 1 }, (_, i) => {
      const t = -3.5 + (7 * i) / count;
      const along = u * Math.cosh(t), across = v * Math.sinh(t);
      return { x: c.x + along * ex - across * ey, y: c.y + along * ey + across * ex };
    });
  }

  // ---------- เปรียบเทียบ: เดินทั่วอาคาร วัดทุกเทคนิค ----------
  function compare(noise = 1, seed = 7) {
    const rnd = random(seed);
    const errors = { gps: [], fingerprint: [], proximity: [], aoa: [], uwb: [] };
    for (let y = 0.75; y < H; y += 1.05) for (let x = 0.75; x < W; x += 1.05) {
      const p = { x, y };
      errors.gps.push(dist(p, measureGps(p, rnd, noise)));
      errors.fingerprint.push(dist(p, fingerprint(measureRssi(p, APS, rnd, noise))));
      errors.proximity.push(dist(p, proximity(measureRssi(p, BEACONS, rnd, noise))));
      errors.aoa.push(dist(p, aoa(measureAngles(p, rnd, noise))));
      errors.uwb.push(dist(p, tof(measureRanges(p, rnd, noise))));
    }
    return Object.fromEntries(Object.entries(errors).map(([k, list]) => {
      list.sort((a, b) => a - b);
      return [k, { median: list[Math.floor(list.length * 0.5)], p90: list[Math.floor(list.length * 0.9)] }];
    }));
  }

  return { W, H, ROOMS, WALLS, CABINETS, APS, BEACONS, ANCHORS, ARRAYS, MAP, SIGMA, dist, inside, roomAt, random, gauss, crossings, rssi, measureGps, measureRssi, measureRanges, measureAngles, fingerprint, proximity, tof, differences, tdoa, aoa, hyperbola, compare };
})();
if (typeof module !== "undefined") module.exports = Sim;
