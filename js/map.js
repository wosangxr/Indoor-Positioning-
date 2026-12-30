// วาดแผนผัง แปลงเมตรเป็นพิกเซล จอแคบจะหมุนแผนผังเป็นแนวตั้ง ตัวหนังสือจึงไม่เล็กลงตามจอ
function svg(tag, attrs, ...children) {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(attrs ?? {})) if (v !== undefined && v !== null && v !== false) el.setAttribute(k, v);
  el.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false && c !== ""));
  return el;
}

function createMap(box, { onMove }) {
  const MARGIN = 0.5; // เมตร
  let scale = 40, portrait = false;
  const px = (p) => (portrait ? { x: (p.y + MARGIN) * scale, y: (p.x + MARGIN) * scale } : { x: (p.x + MARGIN) * scale, y: (p.y + MARGIN) * scale });
  const meters = (x, y) => Sim.inside(portrait ? { x: y / scale - MARGIN, y: x / scale - MARGIN } : { x: x / scale - MARGIN, y: y / scale - MARGIN });
  const at = (p) => { const q = px(p); return `translate(${q.x.toFixed(1)} ${q.y.toFixed(1)})`; };
  const line = (a, b, cls) => { const p = px(a), q = px(b); return svg("line", { x1: p.x, y1: p.y, x2: q.x, y2: q.y, class: cls }); };
  const area = ([x1, y1, x2, y2], attrs) => { const p = px({ x: x1, y: y1 }), q = px({ x: x2, y: y2 }); return svg("rect", { x: p.x, y: p.y, width: q.x - p.x, height: q.y - p.y, ...attrs }); };

  const floor = svg("g"), signal = svg("g", { "clip-path": "url(#inside)" }), devices = svg("g"), guesses = svg("g");
  const clip = svg("clipPath", { id: "inside" });
  const label = svg("g", { class: "here" }, svg("rect", { rx: 4 }), svg("text", { "text-anchor": "middle" }, "คุณอยู่ที่นี่"));
  const person = svg("g", { class: "person", tabindex: 0, role: "application", "aria-label": "คนในแผนผัง ใช้ปุ่มลูกศรเลื่อนทีละครึ่งเมตร" },
    svg("circle", { r: 26, class: "grip" }), label,
    svg("path", { d: "M0 0C-8-11-12-16-12-22a12 12 0 0 1 24 0c0 6-4 11-12 22z" }), svg("circle", { cy: -22, r: 4.5, class: "eye" }));
  const root = svg("svg", { role: "group", "aria-label": "แผนผังชั้นเรียน 7 ห้อง" }, svg("defs", {}, clip), floor, signal, devices, guesses, person);
  box.append(root);

  // ลากคน หรือแตะจุดอื่นในแผนผังเพื่อย้ายไปตรงนั้น
  const point = (e) => { const r = root.getBoundingClientRect(); return meters(e.clientX - r.left, e.clientY - r.top); };
  let grab = null;
  person.addEventListener("pointerdown", (e) => {
    if (e.button) return;
    e.preventDefault();
    person.focus({ preventScroll: true });
    person.setPointerCapture(e.pointerId);
    const q = point(e);
    grab = { dx: here.x - q.x, dy: here.y - q.y };
  });
  person.addEventListener("pointermove", (e) => {
    if (!grab) return;
    const q = point(e);
    onMove(Sim.inside({ x: q.x + grab.dx, y: q.y + grab.dy }));
  });
  for (const end of ["pointerup", "pointercancel"]) person.addEventListener(end, () => { grab = null; });
  root.addEventListener("click", (e) => { if (!person.contains(e.target)) onMove(point(e)); });
  person.addEventListener("keydown", (e) => {
    const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!move) return;
    e.preventDefault();
    const [dx, dy] = portrait ? [move[1], move[0]] : move;
    onMove(Sim.inside({ x: here.x + dx / 2, y: here.y + dy / 2 }), true);
  });

  let here = { x: 0, y: 0 };

  function resize() {
    const width = box.clientWidth;
    if (!width) return false;
    portrait = width < 560;
    scale = width / ((portrait ? Sim.H : Sim.W) + MARGIN * 2);
    const height = ((portrait ? Sim.W : Sim.H) + MARGIN * 2) * scale;
    root.setAttribute("viewBox", `0 0 ${width} ${height}`);
    root.setAttribute("width", width);
    root.setAttribute("height", height);
    clip.replaceChildren(area([0, 0, Sim.W, Sim.H]));
    return true;
  }

  function drawFloor({ cabinets, chosen }) {
    floor.replaceChildren(
      area([0, 0, Sim.W, Sim.H], { class: "floor" }),
      ...Sim.ROOMS.filter((r) => r.name === chosen).map((r) => area(r.box, { class: "chosen" })),
      ...Sim.WALLS.map(([x1, y1, x2, y2]) => line({ x: x1, y: y1 }, { x: x2, y: y2 }, "wall")),
      area([0, 0, Sim.W, Sim.H], { class: "wall" }),
      ...(cabinets ? Sim.CABINETS.map(([x1, y1, x2, y2]) => line({ x: x1, y: y1 }, { x: x2, y: y2 }, "cabinet")) : []),
      ...Sim.ROOMS.map((r) => {
        const q = px({ x: r.box[0], y: r.box[1] }), end = px({ x: r.box[2], y: r.box[3] });
        const hall = portrait && r.box[3] - r.box[1] <= 2;
        return hall ? svg("text", { class: "room", transform: `translate(${q.x + scale + 5} ${q.y + scale * 6.5}) rotate(-90)` }, r.name) : svg("text", { class: "room", "text-anchor": "middle", x: (q.x + end.x) / 2, y: q.y + 22 }, r.name);
      }),
    );
  }

  const device = (p, name, on) => svg("g", { class: on ? "device on" : "device", transform: at(p) }, svg("rect", { x: -12, y: -12, width: 24, height: 24, rx: 4 }), svg("text", { "text-anchor": "middle", y: 5 }, name));
  const ring = (p, r, cls) => { const q = px(p); return svg("circle", { cx: q.x, cy: q.y, r: Math.max(0, r * scale), class: cls }); };
  const path = (points, cls) => svg("path", { class: cls, d: points.map((p, i) => { const q = px(p); return `${i ? "L" : "M"}${q.x.toFixed(1)} ${q.y.toFixed(1)}`; }).join("") });

  const LAYERS = {
    gps: ({ last }) => [[ring(last.at, last.spread, "spread")], []],
    fingerprint({ last }) {
      const near = new Set(last.best.map((b) => b.i));
      const low = last.ranked[0].gap;
      return [[
        ...last.best.map((b) => line(b.m, last.at, "link")),
        ...last.ranked.map(({ i, m, gap }) => { const q = px(m); return svg("circle", { cx: q.x, cy: q.y, r: near.has(i) ? 11 : 8, class: near.has(i) ? "dot near" : "dot", "fill-opacity": near.has(i) ? 1 : Math.max(0.08, 0.6 * Math.exp(-(gap - low) / 12)).toFixed(2) }); }),
      ], Sim.APS.map((a, i) => device(a, i + 1))];
    },
    proximity: ({ last }) => [[], Sim.BEACONS.map((b) => device(b, "B", b.room === last.room))],
    uwb({ last, options }) {
      const lines = options.uwb === "tof"
        ? Sim.ANCHORS.map((a, i) => ring(a, last.ranges[i], "wave"))
        : last.diffs.map((d, i) => path(Sim.hyperbola(Sim.ANCHORS[0], Sim.ANCHORS[i + 1], d), "wave"));
      return [lines, Sim.ANCHORS.map((a, i) => device(a, i + 1))];
    },
    aoa({ last, options }) {
      const used = Sim.ARRAYS.slice(0, options.arrays);
      const far = (a, t) => ({ x: a.x + 30 * Math.cos(t), y: a.y + 30 * Math.sin(t) });
      return [used.flatMap((a, i) => {
        const t = last.angles[i], s = last.sigma;
        return [path([a, far(a, t - s), far(a, t + s)], "wedge"), line(a, far(a, t), "wave")];
      }), used.map((a, i) => device(a, i + 1))];
    },
  };

  function draw(state) {
    here = state.here;
    const last = state.readings.at(-1);
    drawFloor({ cabinets: state.id === "fingerprint" && state.options.cabinets, chosen: state.id === "proximity" ? last.room : null });
    const [waves, boxes] = LAYERS[state.id](Object.assign({ last }, state));
    signal.replaceChildren(...waves);
    devices.replaceChildren(...boxes);
    const points = state.readings.filter((r) => r.at && !r.room);
    guesses.replaceChildren(...points.map((r, i) => {
      const edge = Sim.inside(r.at), out = Sim.dist(edge, r.at) > 0.01, q = px(edge);
      const newest = i === points.length - 1;
      return svg("circle", { cx: q.x, cy: q.y, r: newest ? 8 : 5, class: `guess${newest ? " newest" : ""}${out ? " out" : ""}` });
    }));
    const q = px(here);
    person.setAttribute("transform", at(here));
    // ป้ายไม่ล้นขอบแผนผัง และอยู่ใต้หมุดเมื่อชิดขอบบน
    const wide = 104, width = root.viewBox.baseVal.width;
    const shift = Math.min(0, width - q.x - wide / 2 - 2) + Math.max(0, wide / 2 + 2 - q.x);
    const top = q.y > 74 ? -66 : 8;
    const [plate, words] = label.children;
    for (const [k, v] of Object.entries({ x: shift - wide / 2, y: top, width: wide, height: 26 })) plate.setAttribute(k, v);
    words.setAttribute("x", shift);
    words.setAttribute("y", top + 18);
  }

  return { resize, draw };
}
