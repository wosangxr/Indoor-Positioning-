(() => {
  const $ = (id) => document.getElementById(id);
  function h(tag, attrs, ...children) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs ?? {})) {
      if (v === undefined || v === null || v === false) continue;
      if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else if (k === "checked") el.checked = v;
      else el.setAttribute(k, v === true ? "" : v);
    }
    el.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false && c !== ""));
    return el;
  }

  const BURST = 12;          // วัดกี่ครั้งต่อตำแหน่ง
  const STEP_SECONDS = 14;   // เวลาต่อหัวข้อตอนเล่นอัตโนมัติ
  const NANO = 0.299792458;  // เมตรต่อนาโนวินาที
  const NOISE = [[0.5, "น้อย"], [1, "ปานกลาง"], [2, "มาก"]];
  // เส้นทางเดินอัตโนมัติ ผ่านประตูทุกห้อง
  const ROUTE = [[1.5, 6], [3.6, 6], [3.6, 2.4], [3.6, 6], [4.6, 6], [4.6, 9.8], [4.6, 6], [10.1, 6], [10.1, 2.4], [10.1, 6], [10.6, 6], [10.6, 9.8], [10.6, 6], [16.6, 6], [16.6, 2.4], [16.6, 9.8], [16.6, 6], [1.5, 6]].map(([x, y]) => ({ x, y }));

  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const rnd = Sim.random(Date.now());
  const options = { cabinets: false, uwb: "tof", arrays: 2 };
  let step = 0, noise = 1, here = { x: 5.2, y: 10.3 }, readings = [], timer = 0;
  let playing = false, frame = 0, clock = 0, leg = 0, lastMeasure = 0, stepClock = 0;
  const lesson = () => LESSONS[step];

  // ---------- วัดหนึ่งครั้ง ----------
  const MEASURE = {
    gps: () => ({ at: Sim.measureGps(here, rnd, noise), spread: Sim.SIGMA.gps * noise }),
    fingerprint() {
      const signal = Sim.measureRssi(here, Sim.APS, rnd, noise, { cabinets: options.cabinets });
      const f = Sim.fingerprint(signal);
      return { at: { x: f.x, y: f.y }, signal, best: f.best, ranked: f.ranked };
    },
    proximity() {
      const signal = Sim.measureRssi(here, Sim.BEACONS, rnd, noise);
      return { room: Sim.proximity(signal).room, signal };
    },
    uwb() {
      const ranges = Sim.measureRanges(here, rnd, noise);
      const diffs = Sim.differences(ranges);
      return { at: options.uwb === "tof" ? Sim.tof(ranges) : Sim.tdoa(diffs), ranges, diffs };
    },
    aoa() {
      const angles = Sim.measureAngles(here, rnd, noise);
      return { at: options.arrays === 2 ? Sim.aoa(angles) : null, angles, sigma: Sim.SIGMA.angle * noise };
    },
  };

  // วัดซ้ำที่จุดเดิมจนครบชุดแล้วหยุด จะเห็นว่าคำตอบกระจายแค่ไหน
  function measure() {
    clearInterval(timer);
    if (lesson().id === "compare") return;
    readings = [MEASURE[lesson().id]()];
    if (calm.matches) while (readings.length < BURST) readings.push(MEASURE[lesson().id]());
    else timer = setInterval(() => {
      readings.push(MEASURE[lesson().id]());
      if (readings.length >= BURST) clearInterval(timer);
      paint();
    }, 180);
    paint();
  }

  // ---------- ผลลัพธ์ ----------
  const cm = (m) => (m < 1 ? `${Math.round(m * 100)} ซม.` : `${m.toFixed(1)} ม.`);
  function answer() {
    const last = readings.at(-1), truth = Sim.roomAt(here);
    if (lesson().id === "proximity") {
      const right = readings.filter((r) => r.room === truth).length;
      return { said: `ใกล้ Beacon ${last.room}`, label: "ตอบถูกห้อง", value: `${right} จาก ${readings.length} ครั้ง`, bad: last.room !== truth };
    }
    if (!last.at) return { said: `อยู่ทางมุม ${degrees(last.angles[0])} จากตัวรับ`, label: "คลาดเคลื่อน", value: "บอกไม่ได้" };
    const error = readings.reduce((s, r) => s + Sim.dist(r.at, here), 0) / readings.length;
    const outside = Sim.dist(Sim.inside(last.at), last.at) > 0.01;
    const room = outside ? "นอกอาคาร" : Sim.roomAt(last.at);
    return { said: room, label: `คลาดเคลื่อนเฉลี่ย ${readings.length} ครั้ง`, value: cm(error), bad: room !== truth };
  }
  const degrees = (a) => `${Math.round((a * 180) / Math.PI)}°`;

  function drawReadout() {
    const a = answer();
    $("readout").replaceChildren(h("dl", {},
      h("div", {}, h("dt", {}, h("i", { class: "key real" }), "อยู่จริง"), h("dd", {}, Sim.roomAt(here))),
      h("div", { class: a.bad ? "bad" : "" }, h("dt", {}, h("i", { class: "key guess" }), "ระบบตอบว่า"), h("dd", {}, a.said)),
      h("div", { class: "main" }, h("dt", {}, a.label), h("dd", {}, a.value))));
  }

  // ค่าดิบที่ระบบเห็น เพื่อให้รู้ว่าคำตอบมาจากอะไร
  const table = (caption, head, rows) => h("table", {}, h("caption", {}, caption), h("thead", {}, h("tr", {}, head.map((t) => h("th", { scope: "col" }, t)))), h("tbody", {}, rows.map(([first, ...rest]) => h("tr", {}, h("th", { scope: "row" }, first), rest.map((t) => h("td", {}, t))))));
  const DATA = {
    fingerprint: (r) => table("ค่าที่มือถือวัดได้ เทียบกับจุดที่คล้ายที่สุด (dBm)", ["เครื่องส่ง", "วัดได้", "ในแผนที่"], r.signal.map((s, i) => [i + 1, Math.round(s), Math.round(r.best[0].m.signal[i])])),
    proximity: (r) => table("Beacon ที่แรงที่สุด 3 อันดับ", ["ห้อง", "dBm"], r.signal.map((s, i) => [Sim.BEACONS[i].room, Math.round(s)]).sort((a, b) => b[1] - a[1]).slice(0, 3)),
    uwb: (r) => (options.uwb === "tof"
      ? table("เวลาที่วัดได้ คิดเป็นระยะ", ["เสา", "เวลาเที่ยวเดียว", "ระยะ"], r.ranges.map((d, i) => [i + 1, `${(d / NANO).toFixed(1)} ns`, `${d.toFixed(2)} ม.`]))
      : table("ถึงช้าหรือเร็วกว่าเสา 1", ["เสา", "ส่วนต่างเวลา", "ส่วนต่างระยะ"], r.diffs.map((d, i) => [i + 2, `${(d / NANO).toFixed(1)} ns`, `${d.toFixed(2)} ม.`]))),
    aoa: (r) => table("มุมที่วัดได้ นับจากแนวผนังที่ติดตัวรับ", ["ตัวรับ", "มุม"], r.angles.slice(0, options.arrays).map((a, i) => [i + 1, degrees(i ? Math.PI - a : a)])),
  };

  function paint() {
    map.draw({ id: lesson().id, here, readings, options });
    drawReadout();
    if (DATA[lesson().id]) $("raw").replaceChildren(DATA[lesson().id](readings.at(-1)));
  }

  // ---------- ส่วนที่เปลี่ยนตามหัวข้อ ----------
  function segments(label, name, list, value, pick) {
    return h("fieldset", {}, h("legend", {}, label), h("div", { class: "segments" }, list.map(([v, text]) =>
      h("label", {}, h("input", { type: "radio", name, checked: v === value, onchange: () => pick(v) }), h("span", {}, text)))));
  }

  function drawText() {
    const l = lesson();
    const text = Array.isArray(l.text) ? l.text : l.text[options[l.choice.key]];
    return text.map((t) => h("p", {}, t));
  }
  function drawLesson() {
    const l = lesson(), words = h("div", { class: "words" }, drawText());
    $("lesson").replaceChildren(...[
      h("h2", { tabindex: -1 }, l.title),
      words,
      l.choice && segments(l.choice.label, l.choice.key, l.choice.options, options[l.choice.key], (v) => { options[l.choice.key] = v; words.replaceChildren(...drawText()); measure(); }),
      l.option && h("label", { class: "check" }, h("input", { type: "checkbox", checked: options[l.option.key], onchange: (e) => { options[l.option.key] = e.target.checked; measure(); } }), l.option.label),
      l.id === "gps" && h("p", { class: "source" }, "ที่มา: ", h("a", { href: SOURCES.gps }, "GPS.gov")),
    ].filter(Boolean));
  }

  function drawCompare() {
    const result = Sim.compare(noise);
    const top = Math.max(...COMPARE.map((c) => result[c.id].p90));
    $("compare").replaceChildren(
      h("h3", {}, "คลาดเคลื่อนแค่ไหนในแผนผังนี้"),
      h("p", {}, `จำลองการยืนทั่วอาคาร ${Math.ceil((Sim.H - 0.75) / 1.05) * Math.ceil((Sim.W - 0.75) / 1.05)} จุด GPS คลาดราว ${result.gps.median.toFixed(0)} เมตร จึงไม่ใส่ในกราฟ`),
      h("ul", { class: "bars" }, COMPARE.map((c) => {
        const r = result[c.id];
        return h("li", {}, h("b", {}, c.name, h("small", {}, c.tech)),
          h("div", { class: "bar", "aria-hidden": "true" }, h("i", { class: "p90", style: `width:${(r.p90 / top) * 100}%` }), h("i", { class: "mid", style: `width:${(r.median / top) * 100}%` })),
          h("span", {}, `ครึ่งหนึ่งไม่เกิน ${cm(r.median)}`, h("small", {}, `90% ไม่เกิน ${cm(r.p90)}`)));
      })),
      h("h3", {}, "ข้อมูลจากเอกสารอ้างอิง"),
      h("div", { class: "scroll", tabindex: 0, role: "region", "aria-label": "ตารางเปรียบเทียบ" },
        h("table", {}, h("thead", {}, h("tr", {}, ["วิธี", "ความแม่นยำ", "ต้องเตรียม", "เหมาะกับ"].map((t) => h("th", { scope: "col" }, t)))),
          h("tbody", {}, COMPARE.map((c) => h("tr", {}, h("th", { scope: "row" }, c.name, h("small", {}, c.tech)), h("td", { "data-label": "ความแม่นยำ" }, c.accuracy, " ", h("a", { href: c.source, "aria-label": `ที่มาของ ${c.name}` }, "ที่มา")), h("td", { "data-label": "ต้องเตรียม" }, c.needs), h("td", { "data-label": "เหมาะกับ" }, c.fits)))))),
      h("p", { class: "source" }, "อีกทางเลือกคือ Wi-Fi RTT ซึ่งจับเวลาเหมือน UWB แต่ใช้ Wi-Fi ที่ช่องกว้าง 80 MHz วัดระยะคลาดไม่เกินราว 2 เมตรใน 90% ของครั้ง ", h("a", { href: SOURCES.rtt }, "ที่มา")));
  }

  function drawControls() {
    const compare = lesson().id === "compare";
    $("controls").replaceChildren(...[
      h("div", { class: "buttons" },
        h("button", { type: "button", class: "btn strong", id: "play", onclick: () => (playing ? stop() : play()) }, playing ? "หยุด" : "เล่นอัตโนมัติ"),
        h("button", { type: "button", class: "btn", id: "again", hidden: compare || playing, onclick: measure }, "วัดอีกครั้ง"),
        h("button", { type: "button", class: "btn", hidden: step === 0, onclick: () => go(step - 1) }, "ก่อนหน้า"),
        h("button", { type: "button", class: "btn", hidden: step === LESSONS.length - 1, onclick: () => go(step + 1) }, "ถัดไป")),
      segments("สัญญาณรบกวน", "noise", NOISE, noise, (v) => { noise = v; compare ? drawCompare() : measure(); }),
    ]);
  }

  const steps = LESSONS.map((l, i) => h("button", { type: "button", onclick: () => go(i) }, h("b", {}, String(i + 1)), h("span", {}, l.nav, l.tech && h("small", {}, l.tech))));
  $("steps").append(...steps);

  function go(next, { auto = false } = {}) {
    const focused = $("controls").contains(document.activeElement);
    step = (next + LESSONS.length) % LESSONS.length;
    stepClock = 0;
    const compare = lesson().id === "compare";
    steps.forEach((b, i) => (i === step ? b.setAttribute("aria-current", "step") : b.removeAttribute("aria-current")));
    if (!auto) steps[step].scrollIntoView({ block: "nearest", inline: "nearest" });
    $("map").hidden = compare;
    $("raw").hidden = !DATA[lesson().id];
    $("readout").hidden = compare;
    $("compare").hidden = !compare;
    drawLesson();
    drawControls();
    // ปุ่มถัดไปถูกสร้างใหม่ ย้ายโฟกัสไปหัวข้อ จะได้ไม่หลุดไปต้นหน้า
    if (focused && !auto) $("lesson").querySelector("h2").focus({ preventScroll: true });
    history.replaceState(null, "", `#${lesson().id}`);
    if (compare) { clearInterval(timer); drawCompare(); } else { map.resize(); measure(); }
  }

  // ---------- เดินอัตโนมัติ ----------
  function play() {
    playing = true;
    clearInterval(timer);
    leg = ROUTE.reduce((best, p, i) => (Sim.dist(p, here) < Sim.dist(ROUTE[best], here) ? i : best), 0);
    clock = performance.now();
    stepClock = 0;
    drawControls();
    $("play").focus({ preventScroll: true });
    frame = requestAnimationFrame(tick);
  }
  function stop() {
    if (!playing) return;
    playing = false;
    cancelAnimationFrame(frame);
    const focused = document.activeElement?.id === "play";
    drawControls();
    if (focused) $("play").focus({ preventScroll: true });
    measure();
  }
  function tick(now) {
    const dt = Math.min(0.1, (now - clock) / 1000);
    clock = now;
    stepClock += dt;
    if (stepClock > STEP_SECONDS) {
      const focused = document.activeElement?.id === "play";
      go(step + 1, { auto: true });
      clearInterval(timer);
      if (focused) $("play").focus({ preventScroll: true });
    }
    if (lesson().id !== "compare") {
      let left = dt * 2; // เมตรต่อวินาที
      while (left > 0) {
        const to = ROUTE[leg], d = Sim.dist(here, to);
        if (d <= left) { here = to; left -= d; leg = (leg + 1) % ROUTE.length; if (d === 0 && left === dt * 2) break; }
        else { here = { x: here.x + ((to.x - here.x) / d) * left, y: here.y + ((to.y - here.y) / d) * left }; left = 0; }
      }
      if (now - lastMeasure > 300) { lastMeasure = now; readings = [MEASURE[lesson().id]()]; }
      paint();
    }
    frame = requestAnimationFrame(tick);
  }

  const map = createMap($("map"), {
    onMove(p, byKey) {
      here = p;
      stop();
      measure();
      if (byKey) { const a = answer(); $("say").textContent = `อยู่จริง ${Sim.roomAt(here)} ระบบตอบว่า ${a.said} ${a.label} ${a.value}`; }
    },
  });

  const drawTheme = () => { $("theme").textContent = document.documentElement.dataset.theme === "dark" ? "โหมดสว่าง" : "โหมดมืด"; };
  $("theme").addEventListener("click", () => {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("ipsTheme", next); } catch { /* จำธีมไม่ได้ก็ไม่เป็นไร */ }
    drawTheme();
  });
  drawTheme();

  const fromHash = () => LESSONS.findIndex((l) => `#${l.id}` === location.hash);
  addEventListener("hashchange", () => { const i = fromHash(); if (i >= 0 && i !== step) go(i); });
  let width = 0;
  new ResizeObserver(([e]) => {
    if (Math.abs(e.contentRect.width - width) < 1 || !e.contentRect.width) return;
    width = e.contentRect.width;
    if (map.resize() && readings.length) paint();
  }).observe($("map"));
  go(Math.max(0, fromHash()));
})();
