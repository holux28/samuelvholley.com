// Draws and runs the gate controller simulator. The control logic itself lives in gate-sim.js.
(() => {
  const root = document.getElementById("relay");
  if (!root || !window.GateSim) return;
  const $ = (id) => document.getElementById(id);
  const sim = GateSim.create(), G = sim.GEO;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const NS = "http://www.w3.org/2000/svg";
  const el = (tag, attrs, parent, text) => {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (text !== undefined) n.textContent = text;
    if (parent) parent.appendChild(n);
    return n;
  };
  const cls = (n, c, v) => n.classList.toggle(c, !!v);

  const INFO = {
    LD1: ["Arming loop detector", "Closes when the buried loop in front of the gate senses a vehicle. Without it, a ticket does nothing, so nobody on foot can open the gate."],
    VEND: ["Vend pulse", "A short contact closure from the kiosk when a ticket or card is accepted."],
    LD2: ["Closing loop detector", "Closes while a vehicle is past the arm. It holds the gate up and tells the controller the car went through."],
    PE: ["Photo eye relay", "Held in while the beam is made. A blocked beam, a dead eye or a cut wire all drop it out, so it fails safe."],
    ES: ["Safety edge", "A pressure strip on the bottom of the arm. Any contact stops the arm and sends it back up."],
    LS1: ["Up limit switch", "Opens the raise circuit when the arm reaches the top."],
    LS2: ["Down limit switch", "Opens the lower circuit when the arm is fully down."],
    CR1: ["Open latch relay", "The main open command. Its own contact seals it in after the short vend pulse ends."],
    CR2: ["Safety relay", "Pulls in whenever something is under the arm: closing loop, photo eye or safety edge."],
    CR3: ["Vehicle passed relay", "Remembers that the car reached the closing loop, so a tailgater can't hold the gate open."],
    TR1: ["Close delay timer", "Once the path is clear it counts 2 seconds, then opens its contact and drops CR1."],
    MR: ["Motor raise contactor", "Runs the motor up. Its contact in the lower rung keeps both directions from running at once."],
    ML: ["Motor lower contactor", "Runs the motor down. Interlocked with MR."],
    seal: ["Seal-in contact", "Keeps CR1 energized after the vend pulse ends. If it fails, the gate starts up and drops right back."],
  };

  /* ================= lane scene (oblique projection) ================= */
  const scene = $("gs-scene");
  const px = (x, y) => x + 0.5 * y, py = (y, z) => 300 - 0.5 * y - z;
  const pts = (a) => a.map(([x, y, z]) => px(x, y).toFixed(1) + "," + py(y, z).toFixed(1)).join(" ");
  const poly = (a, attrs, p) => el("polygon", { points: pts(a), ...attrs }, p);
  const box = (p, x0, x1, y0, y1, z0, z1, near, top, side) => {
    poly([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], { fill: side }, p);
    poly([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], { fill: top }, p);
    poly([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], { fill: near }, p);
  };
  const R = {};

  (function buildScene() {
    const defs = el("defs", {}, scene);
    const grad = (id, stops, o = {}) => { const g = el("linearGradient", { id, x1: 0, y1: 0, x2: 0, y2: 1, ...o }, defs); stops.forEach(([a, c, op]) => el("stop", { offset: a, "stop-color": c, "stop-opacity": op ?? 1 }, g)); };
    grad("gs-sky", [[0, "#071730"], [1, "#16386f"]]);
    grad("gs-road", [[0, "#26334b"], [1, "#35445f"]]);
    grad("gs-beam", [[0, "#fff3c4", 0.5], [1, "#fff3c4", 0]], { x2: 1, y2: 0 });
    const blur = el("filter", { id: "gs-blur", x: "-30%", y: "-60%", width: "160%", height: "220%" }, defs); el("feGaussianBlur", { stdDeviation: 5 }, blur);
    el("rect", { x: 0, y: 0, width: 1100, height: 370, fill: "url(#gs-sky)" }, scene);

    // Garage behind the lane
    const bg = el("g", {}, scene);
    el("rect", { x: 0, y: 70, width: 1100, height: 160, fill: "#0d2348" }, bg);
    for (const y of [70, 122, 174]) {
      el("rect", { x: 0, y, width: 1100, height: 15, fill: "#1d3b6c" }, bg);
      el("rect", { x: 0, y: y + 15, width: 1100, height: 2, fill: "#081a36" }, bg);
      for (let x = 60; x < 1100; x += 150) { el("rect", { x, y: y + 21, width: 46, height: 3, rx: 1.5, fill: "#ffe9a8", opacity: 0.75 }, bg); el("path", { d: `M${x} ${y + 24}l-18 28h82l-18-28z`, fill: "#ffe9a8", opacity: 0.05 }, bg); }
    }
    for (let x = 20; x < 1100; x += 150) el("rect", { x, y: 70, width: 14, height: 160, fill: "#17325e" }, bg);
    el("rect", { x: 858, y: 84, width: 46, height: 46, rx: 9, fill: "#2563eb" }, bg);
    el("text", { x: 881, y: 119, "text-anchor": "middle", class: "gs-p" }, bg, "P");

    // Island, road and a cutaway of what is buried in it
    poly([[-200, 120, 0], [1200, 120, 0], [1200, 172, 0], [-200, 172, 0]], { fill: "#6b7a94" }, scene);
    poly([[-200, 120, 0], [1200, 120, 0], [1200, 120, 7], [-200, 120, 7]], { fill: "#8d9bb3" }, scene);
    poly([[-200, 0, 0], [1200, 0, 0], [1200, 120, 0], [-200, 120, 0]], { fill: "url(#gs-road)" }, scene);
    for (let x = -120; x < 1200; x += 70) if (x < 300 || x > 740) poly([[x, 58, 0], [x + 36, 58, 0], [x + 36, 62, 0], [x, 62, 0]], { fill: "#dfe7f5", opacity: 0.5 }, scene);
    poly([[G.stop + 8, 4, 0], [G.stop + 16, 4, 0], [G.stop + 16, 116, 0], [G.stop + 8, 116, 0]], { fill: "#f1f5fb", opacity: 0.85 }, scene);
    el("rect", { x: 0, y: 300, width: 1100, height: 17, fill: "#1a2437" }, scene);
    el("rect", { x: 0, y: 317, width: 1100, height: 53, fill: "#111a2b" }, scene);
    for (let i = 0; i < 150; i++) el("circle", { cx: (i * 73) % 1100, cy: 323 + ((i * 37) % 42), r: 1 + (i % 3) * 0.6, fill: "#2a3850" }, scene);
    for (const [key, [a, b], name] of [["LD1", G.ld1, "ARMING LOOP"], ["LD2", G.ld2, "CLOSING LOOP"]]) {
      const g = el("g", { class: "gs-loop" }, scene); R[key] = g;
      poly([[a, 18, 0], [b, 18, 0], [b, 102, 0], [a, 102, 0]], { class: "pad" }, g);
      for (const x of [a, b]) {
        const X = px(x, 0);
        for (const r of [9, 16, 23]) el("path", { d: `M${X - r} 309a${r} ${r} 0 0 1 ${2 * r} 0`, class: "field" }, g);
        el("circle", { cx: X, cy: 309, r: 3.4, class: "wire" }, g);
      }
      el("path", { d: `M${a} 309H${b}`, class: "lead" }, g);
      el("circle", { cx: a + 8, cy: 337, r: 5, class: "led" }, g);
      el("text", { x: a + 20, y: 342, class: "gs-lbl" }, g, `${key} · ${name}`);
    }

    // Kiosk
    box(scene, 418, 446, 128, 152, 7, 78, "#dbe4f3", "#f5f8fd", "#a9b7cf");
    R.screen = poly([[422, 128, 50], [442, 128, 50], [442, 128, 70], [422, 128, 70]], { class: "gs-screen" }, scene);
    poly([[425, 128, 36], [439, 128, 36], [439, 128, 40], [425, 128, 40]], { fill: "#1e293b" }, scene);
    R.ticket = poly([[427, 128, 22], [437, 128, 22], [437, 128, 37], [427, 128, 37]], { class: "gs-ticket" }, scene);
    el("text", { x: px(432, 140), y: 137, "text-anchor": "middle", class: "gs-lbl" }, scene, "KIOSK");

    // Signal
    const sx = px(640, 142);
    el("rect", { x: sx - 2, y: 130, width: 4, height: 94, fill: "#93a3bd" }, scene);
    el("rect", { x: sx - 11, y: 92, width: 22, height: 42, rx: 6, fill: "#0b1322", stroke: "#52637f" }, scene);
    R.red = el("circle", { cx: sx, cy: 103, r: 6.5, class: "gs-red" }, scene);
    R.green = el("circle", { cx: sx, cy: 123, r: 6.5, class: "gs-green" }, scene);

    // Operator cabinet, open front so the motor is visible
    box(scene, G.gate - 22, G.gate + 22, 126, 152, 7, 78, "#f2b01e", "#ffd468", "#b97f0c");
    poly([[G.gate - 17, 126, 12], [G.gate + 17, 126, 12], [G.gate + 17, 126, 52], [G.gate - 17, 126, 52]], { fill: "#101b30" }, scene);
    const mx = px(G.gate, 126), my = py(126, 31);
    R.motor = el("g", { class: "gs-motor" }, scene);
    el("circle", { cx: mx, cy: my, r: 13, fill: "#33445f", stroke: "#8fa3c4", "stroke-width": 1.5 }, R.motor);
    R.gear = el("g", {}, R.motor);
    for (let i = 0; i < 6; i++) el("rect", { x: mx - 1.6, y: my - 11, width: 3.2, height: 8, rx: 1, fill: "#c9d6ea", transform: `rotate(${i * 60} ${mx} ${my})` }, R.gear);
    el("circle", { cx: mx, cy: my, r: 4, fill: "#c9d6ea" }, R.motor);
    R.mxy = [mx, my];

    // Photo eye, far post and beam
    box(scene, G.beam - 4, G.beam + 4, 121, 127, 0, 32, "#334155", "#64748b", "#1e293b");
    R.beam = el("line", { x1: px(G.beam, -8), y1: py(-8, 25), x2: px(G.beam, 121), y2: py(121, 25), class: "gs-beam" }, scene);

    R.arm = el("g", {}, scene);
    R.armSh = el("polygon", { fill: "#000", opacity: 0.25 }, R.arm);
    R.seg = []; for (let i = 0; i < 9; i++) R.seg.push(el("polygon", { fill: i % 2 ? "#ffffff" : "#e2232b" }, R.arm));
    R.strip = el("line", { class: "gs-strip" }, R.arm);
    R.edge = el("line", { class: "gs-edge" }, R.arm);
    R.hub = el("circle", { cx: px(G.gate, 126), cy: py(126, 64), r: 7, fill: "#22304a", stroke: "#e8eefb", "stroke-width": 2 }, scene);

    R.cars = el("g", {}, scene);
    R.person = el("g", { class: "gs-person" }, scene);
    el("ellipse", { cx: 0, cy: 0, rx: 11, ry: 4, fill: "#000", opacity: 0.35 }, R.person);
    R.legA = el("path", { d: "M0 -22L-5 0", stroke: "#1e293b", "stroke-width": 5, "stroke-linecap": "round" }, R.person);
    R.legB = el("path", { d: "M0 -22L5 0", stroke: "#334155", "stroke-width": 5, "stroke-linecap": "round" }, R.person);
    el("rect", { x: -7, y: -44, width: 14, height: 25, rx: 6, fill: "#f97316" }, R.person);
    el("path", { d: "M-7 -34h14", stroke: "#fef08a", "stroke-width": 3 }, R.person);
    el("circle", { cx: 0, cy: -51, r: 6.5, fill: "#e8b48f" }, R.person);

    box(scene, G.beam - 4, G.beam + 4, -12, -6, 0, 32, "#475569", "#94a3b8", "#1e293b");
    R.eye = el("circle", { cx: px(G.beam, -12), cy: py(-12, 25), r: 3.2, class: "gs-eye" }, scene);
    el("text", { x: 538, y: 342, class: "gs-lbl", "text-anchor": "middle" }, scene, "PHOTO EYE").classList.add("wide-only");
    el("path", { d: `M${G.beam - 8} 330L${px(G.beam, -12)} 308`, stroke: "#7f95ba", "stroke-width": 1 }, scene);
  })();

  const PAINT = [["#3b82f6", "#60a5fa", "#2563eb"], ["#e2e8f0", "#ffffff", "#b6c2d3"], ["#14b8a6", "#2dd4bf", "#0f8f83"], ["#a855f7", "#c084fc", "#8433cf"]];
  function makeCar(paint) {
    const [body, top, front] = PAINT[paint], g = el("g", { class: "gs-car" }, R.cars), N = 22, F = 92;
    poly([[-168, N - 6, 0], [6, N - 6, 0], [6, F + 4, 0], [-168, F + 4, 0]], { fill: "#000", opacity: 0.4, filter: "url(#gs-blur)" }, g);
    poly([[2, N + 6, 0], [150, N - 14, 0], [150, F + 12, 0], [2, F - 6, 0]], { fill: "url(#gs-beam)" }, g);
    const prof = [[-163, 13], [-165, 33], [-150, 43], [-128, 45], [-108, 67], [-62, 68], [-35, 45], [-8, 39], [0, 28], [-1, 13]];
    for (let i = 0; i < prof.length - 1; i++) {
      const [x0, z0] = prof[i], [x1, z1] = prof[i + 1], nx = z0 - z1, nz = x1 - x0;
      if (nx + nz <= 0) continue; // faces pointing away from the viewer
      const glass = i === 5;
      poly([[x0, N, z0], [x1, N, z1], [x1, F, z1], [x0, F, z0]], { fill: glass ? "#12233f" : i >= 7 ? front : top }, g);
      if (glass) poly([[x0 + 4, N + 8, z0 - 3], [x1 - 6, N + 8, z1 + 5], [x1 - 6, N + 26, z1 + 5], [x0 + 4, N + 26, z0 - 3]], { fill: "#9cc3ff", opacity: 0.22 }, g);
    }
    for (const y of [N + 5, F - 17]) poly([[0, y, 22], [0, y + 12, 22], [-3, y + 12, 32], [-3, y, 32]], { fill: "#fff7d6" }, g);
    el("polygon", { points: pts(prof.map(([x, z]) => [x, N, z])), fill: body }, g);
    el("polygon", { points: pts([[-163, N, 13], [-164, N, 22], [0, N, 22], [-1, N, 13]]), fill: "#000", opacity: 0.22 }, g);
    for (const w of [[[-121, 47], [-105, 63], [-90, 63], [-90, 47]], [[-85, 47], [-85, 63], [-65, 64], [-45, 47]]]) poly(w.map(([x, z]) => [x, N, z]), { fill: "#12233f" }, g);
    poly([[-81, N, 50], [-81, N, 61], [-74, N, 61], [-70, N, 50]], { fill: "#9cc3ff", opacity: 0.25 }, g);
    el("path", { d: `M${px(-87, N)} ${py(N, 46)}V${py(N, 18)}M${px(-82, N)} ${py(N, 40)}h9`, stroke: "#000", "stroke-opacity": 0.35, "stroke-width": 1.4, fill: "none" }, g);
    const brake = poly([[-165, N, 29], [-164, N, 37], [-153, N, 39], [-155, N, 30]], { class: "gs-brake" }, g);
    poly([[-10, N, 28], [-1, N, 28], [-8, N, 36], [-16, N, 36]], { fill: "#fff7d6" }, g);
    const wheels = [-131, -33].map((x) => {
      const cx = px(x, N), cy = py(N, 13), w = el("g", {}, g);
      el("circle", { cx, cy, r: 14, fill: "#0b1220" }, w); el("circle", { cx, cy, r: 8, fill: "#c3cede" }, w);
      const sp = el("g", {}, w); for (let i = 0; i < 3; i++) el("rect", { x: cx - 1, y: cy - 8, width: 2, height: 16, fill: "#54637b", transform: `rotate(${i * 60} ${cx} ${cy})` }, sp);
      return [sp, cx, cy];
    });
    return { g, wheels, brake };
  }
  const carEls = new Map();
  let gearAngle = 0;

  function drawScene(dt) {
    const S = (d) => sim.on(d);
    cls(R.LD1, "on", sim.inp.LD1); cls(R.LD2, "on", sim.inp.LD2);
    cls(R.beam, "cut", !sim.inp.PE); cls(R.eye, "cut", !sim.inp.PE);
    cls(R.screen, "ok", S("CR1")); cls(R.ticket, "on", sim.inp.VEND);
    cls(R.green, "on", sim.pos >= 1); cls(R.red, "on", sim.pos < 1);
    const run = S("MR") ? 1 : S("ML") ? -1 : 0;
    const stall = run > 0 && sim.pos >= 1;
    gearAngle += run * dt * (stall ? 0 : 420);
    R.gear.setAttribute("transform", `rotate(${(gearAngle + (stall ? Math.sin(sim.t * 60) * 5 : 0)).toFixed(1)} ${R.mxy[0]} ${R.mxy[1]})`);
    cls(R.motor, "hot", stall);

    // Arm swings in the plane across the lane, hinged on the far side.
    const e = sim.pos, a = (e * e * (3 - 2 * e)) * 1.48, c = Math.cos(a), s = Math.sin(a), L = 132, T = 8;
    const at = (d, n) => [G.gate, 126 - d * c + n * s, 64 + d * s + n * c];
    R.seg.forEach((p, i) => p.setAttribute("points", pts([at(i * L / 9, -T / 2), at((i + 1) * L / 9, -T / 2), at((i + 1) * L / 9, T / 2), at(i * L / 9, T / 2)])));
    R.armSh.setAttribute("points", pts([[G.gate, 124, 0], [G.gate + 7, 124, 0], [G.gate + 7, 126 - L * c, 0], [G.gate, 126 - L * c, 0]]));
    const line = (n, d0, d1, o) => { const A = at(d0, o), B = at(d1, o); n.setAttribute("x1", px(A[0], A[1])); n.setAttribute("y1", py(A[1], A[2])); n.setAttribute("x2", px(B[0], B[1])); n.setAttribute("y2", py(B[1], B[2])); };
    line(R.strip, 8, L, T / 2 + 2); line(R.edge, 8, L, -T / 2 - 2);
    cls(R.strip, "go", sim.pos >= 1); cls(R.edge, "hit", sim.inp.ES);

    for (const [c0, o] of carEls) if (!sim.cars.includes(c0)) { o.g.remove(); carEls.delete(c0); }
    for (const c0 of [...sim.cars].sort((m, n) => m.f - n.f)) {
      let o = carEls.get(c0); if (!o) carEls.set(c0, o = makeCar(c0.paint));
      o.g.setAttribute("transform", `translate(${c0.f.toFixed(1)} 0)`);
      o.wheels.forEach(([w, x, y]) => w.setAttribute("transform", `rotate(${((c0.f * 4.1) % 360).toFixed(1)} ${x} ${y})`));
      cls(o.brake, "on", c0.v < 20);
    }
    const p = sim.person;
    R.person.style.display = p ? "" : "none";
    if (p) {
      R.person.setAttribute("transform", `translate(${px(G.beam + 4, p.y)} ${py(p.y, 0)})`);
      R.person.style.opacity = Math.min(1, (p.y + 42) / 20, (175 - p.y) / 30);
      const w = Math.sin(sim.t * 11) * 6;
      R.legA.setAttribute("d", `M0 -22L${w} 0`); R.legB.setAttribute("d", `M0 -22L${-w} 0`);
    }
  }

  /* ================= ladder diagram ================= */
  const ladder = $("gs-ladder");
  let wires = [], parts = [], picked = null, ladderW = 0;

  // Work out which points are at 24 V and where current is actually flowing.
  function energize(n, live, down) {
    if (n.s) { let p = live; n.s.forEach((c, i) => { p = energize(c, p, down && n.s.slice(i + 1).every(sim.conducts)); }); n.flow = n.s[0].flow; n.out = p; }
    else if (n.p) { n.out = n.p.map((c) => energize(c, live, down)).some(Boolean); n.flow = n.p.some((c) => c.flow); }
    else { n.L = live; n.shut = sim.closed(n); n.out = n.Rt = live && n.shut; n.flow = n.out && down; }
    return n.out;
  }
  function backfeed(n, v) {
    if (n.s) { for (let i = n.s.length - 1; i >= 0; i--) v = backfeed(n.s[i], v); return v; }
    if (n.p) return n.p.map((c) => backfeed(c, v)).some(Boolean);
    n.Rt = n.Rt || v; if (n.shut) n.L = n.L || n.Rt; return n.L;
  }
  const wide = (n) => n.s ? n.s.reduce((t, c) => t + wide(c), 0) : n.p ? Math.max(...n.p.map(wide)) : 1;
  const tall = (n) => n.s ? Math.max(...n.s.map(tall)) : n.p ? n.p.reduce((t, c) => t + tall(c), 0) : 1;

  function buildLadder() {
    const W = Math.round(ladder.parentElement.clientWidth) || 600;
    if (W === ladderW) return; ladderW = W;
    ladder.textContent = ""; wires = []; parts = [];
    const small = W < 520, rail = small ? 8 : 16, ROW = small ? 48 : 46, cell = (W - 2 * rail) / 5;
    const layW = el("g", {}, ladder), layP = el("g", {}, ladder);
    const wire = (d, on, flow) => { const a = el("path", { d, class: "w" }, layW), b = el("path", { d, class: "flow" }, layW); wires.push([a, b, on, flow]); };
    const hit = (g, x, y, w, h, key, label, state) => {
      g.setAttribute("role", "button"); g.setAttribute("tabindex", parts.length ? -1 : 0); g.setAttribute("aria-label", label);
      g.insertBefore(el("rect", { x, y, width: w, height: h, rx: 8, class: "hit" }), g.firstChild);
      const part = { g, key, state }; parts.push(part);
      g.addEventListener("click", () => pick(part)); return part;
    };
    function draw(n, x, y) {
      if (n.s) { let X = x; n.s.forEach((c) => { draw(c, X, y); X += wide(c) * cell; }); return; }
      if (n.p) {
        const w = wide(n) * cell; let Y = y;
        n.p.forEach((c, i) => {
          draw(c, x, Y);
          const cw = wide(c) * cell; if (cw < w) wire(`M${x + cw} ${Y}H${x + w}`, () => n.hot, () => c.flow);
          if (i) { const prev = Y - tall(n.p[i - 1]) * ROW, rest = n.p.slice(i); wire(`M${x} ${prev}V${Y}`, () => n.live, () => rest.some((r) => r.flow)); wire(`M${x + w} ${Y}V${prev}`, () => n.hot, () => rest.some((r) => r.flow)); }
          Y += tall(c) * ROW;
        });
        return;
      }
      const m = x + cell / 2;
      wire(`M${x} ${y}H${m - 8}`, () => n.L, () => n.flow); wire(`M${m + 8} ${y}H${x + cell}`, () => n.Rt, () => n.flow);
      const g = el("g", { class: "ct" }, layP);
      el("rect", { x: m - 8, y: y - 9, width: 16, height: 18, class: "core" }, g);
      el("path", { d: `M${m - 8} ${y - 10}v20`, class: "pl" }, g); el("path", { d: `M${m + 8} ${y - 10}v20`, class: "pr" }, g);
      if (n.nc) el("path", { d: `M${m - 10} ${y + 10}L${m + 10} ${y - 10}`, class: "slash" }, g);
      el("text", { x: m, y: y + 24, "text-anchor": "middle" }, g, n.dev);
      hit(g, m - 24, y - 15, 48, 43, n.id, `${INFO[n.id][0]}, ${n.nc ? "normally closed" : "normally open"} contact`, n);
    }
    let y = 12;
    sim.rungs.forEach((r, i) => {
      el("text", { x: rail + 8, y: y + 8, class: "title" }, layP, `${i + 1}  ${r.title}`); y += 34;
      const right = W - rail, cx = right - cell / 2, end = rail + wide(r.net) * cell;
      draw(r.net, rail, y);
      wire(`M${end} ${y}H${cx - 15}`, () => r.net.out, () => r.net.flow); wire(`M${cx + 15} ${y}H${right}`, () => false, () => r.net.flow);
      const g = el("g", { class: "coil" }, layP);
      el("circle", { cx, cy: y, r: 15 }, g);
      if (r.coil === "TR1") R.ring = el("circle", { cx, cy: y, r: 19, class: "ring", pathLength: 100, transform: `rotate(-90 ${cx} ${y})` }, g);
      el("text", { x: cx, y: y + 4, "text-anchor": "middle" }, g, r.coil);
      r.g = g; hit(g, cx - 24, y - 22, 48, 44, r.coil, `${INFO[r.coil][0]}, coil`, r);
      y += tall(r.net) * ROW - 8;
    });
    const H = y + 4;
    el("path", { d: `M${rail} 4V${H - 4}`, class: "rail hot" }, layW); el("path", { d: `M${W - rail} 4V${H - 4}`, class: "rail" }, layW);
    ladder.setAttribute("viewBox", `0 0 ${W} ${H}`); ladder.style.height = H + "px";
    if (picked) { const k = parts.find((p) => p.state === picked.state); picked = k || null; if (k) k.g.classList.add("sel"); }
  }
  const markHot = (n, live) => { if (n.p) { n.live = live; n.hot = n.out || n.hotBack; n.p.forEach((c) => markHot(c, live)); } else if (n.s) { let p = live; n.s.forEach((c) => { markHot(c, p); p = c.out; }); } };

  function drawLadder() {
    for (const r of sim.rungs) { energize(r.net, true, true); backfeed(r.net, r.net.out); markHot(r.net, true); cls(r.g, "on", sim.coil[r.coil]); }
    for (const [a, b, on, flow] of wires) { cls(a, "on", on()); cls(b, "on", flow()); }
    for (const p of parts) if (p.state.dev) { cls(p.g, "shut", p.state.shut); cls(p.g, "live", p.state.flow); }
    if (R.ring) R.ring.setAttribute("stroke-dasharray", `${(sim.timer / sim.DELAY * 100).toFixed(1)} 100`);
    drawMeter();
  }
  function pick(part) {
    if (picked) picked.g.classList.remove("sel");
    picked = part; part.g.classList.add("sel");
    parts.forEach((p) => p.g.setAttribute("tabindex", p === part ? 0 : -1));
    drawMeter(true);
  }
  ladder.addEventListener("keydown", (e) => {
    const i = parts.findIndex((p) => p.g === document.activeElement); if (i < 0) return;
    const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (d) { e.preventDefault(); parts[(i + d + parts.length) % parts.length].g.focus(); }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(parts[i]); }
  });
  const put = (id, t) => { const n = $(id); if (n.textContent !== t) n.textContent = t; };
  function drawMeter(fresh) {
    if (!picked) return;
    const s = picked.state, coil = !!s.coil, [name, what] = INFO[picked.key];
    if (fresh) { put("gs-m-name", `${coil ? s.coil : s.dev} · ${name}`); put("gs-m-what", what); }
    put("gs-m-l", (coil ? s.net.out : s.L) ? "24 V" : "0 V");
    put("gs-m-r", coil ? "0 V" : s.Rt ? "24 V" : "0 V");
    put("gs-m-s", coil ? (sim.coil[s.coil] ? "Energized" : "De-energized") : `${s.nc ? "NC" : "NO"} contact, ${s.shut ? "closed" : "open"}`);
  }

  /* ================= relay bank ================= */
  const bank = {};
  ["CR1", "CR2", "CR3", "TR1", "MR", "ML"].forEach((k) => {
    const d = document.createElement("div"); d.className = "gs-relay";
    d.innerHTML = `<svg viewBox="0 0 96 84" aria-hidden="true"><rect class="case" x="3" y="3" width="90" height="78" rx="9"/><rect class="core" x="14" y="24" width="20" height="40" rx="3"/>${[0, 1, 2, 3, 4, 5].map((i) => `<path class="turn" d="M12 ${29 + i * 6}h24"/>`).join("")}<path class="post" d="M44 68V50"/><g class="blade"><path d="M44 50L78 38"/><circle cx="78" cy="38" r="3"/></g><path class="nc" d="M72 29h13"/><path class="no" d="M72 55h13"/><circle class="led" cx="83" cy="14" r="4"/>${k === "TR1" ? '<circle class="ring" cx="24" cy="44" r="17" pathLength="100" transform="rotate(-90 24 44)"/>' : ""}</svg><b>${k}</b><span>${{ CR1: "Open latch", CR2: "Safety", CR3: "Car passed", TR1: "Close timer", MR: "Raise", ML: "Lower" }[k]}</span>`;
    $("gs-bank").appendChild(d); bank[k] = d;
  });
  const bankRing = bank.TR1.querySelector(".ring");
  function drawBank() {
    for (const k in bank) { cls(bank[k], "on", sim.coil[k]); cls(bank[k], "thrown", sim.on(k)); }
    bankRing.setAttribute("stroke-dasharray", `${sim.timer / sim.DELAY * 100} 100`);
  }

  /* ================= timing chart ================= */
  const chart = $("gs-chart"), SPAN = 14;
  const SIG = [["LD1", "Arming loop"], ["VEND", "Ticket"], ["CR1", "Open latch"], ["MR", "Motor raise"], ["GATE", "Arm position"], ["LD2", "Closing loop"], ["CR2", "Safety"], ["TR1", "Close timer"], ["ML", "Motor lower"]];
  let hist = {}, lines = {}, chartW = 0;
  const resetHist = () => SIG.forEach(([k]) => { hist[k] = [[sim.t, 0]]; });
  function sample() {
    for (const [k] of SIG) {
      const v = k === "GATE" ? sim.pos : +(k in sim.coil ? sim.coil[k] : !!sim.inp[k]), h = hist[k], last = h[h.length - 1];
      if (last[1] !== v) { if (k !== "GATE") h.push([sim.t, last[1]]); else if (h.length > 1 && last[0] < sim.t - 0.06) h.push([sim.t - 0.05, last[1]]); h.push([sim.t, v]); }
      while (h.length > 2 && h[1][0] < sim.t - SPAN) h.shift();
    }
  }
  function buildChart() {
    const W = Math.round(chart.parentElement.clientWidth) || 600; if (W === chartW) return; chartW = W;
    const lab = W < 460 ? 92 : 118, H = SIG.length * 26 + 20; chart.textContent = ""; chart.setAttribute("viewBox", `0 0 ${W} ${H}`); chart.style.height = H + "px";
    for (let s = 0; s <= SPAN; s += 2) { const x = W - 6 - (s / SPAN) * (W - lab - 6); el("path", { d: `M${x} 2V${H - 18}`, class: "gl" }, chart); if (s % 4 === 0) el("text", { x, y: H - 4, "text-anchor": s ? "middle" : "end", class: "ax" }, chart, s ? `-${s} s` : "now"); }
    SIG.forEach(([k, name], i) => { const b = i * 26 + 22; el("text", { x: 0, y: b - 4 }, chart, name); el("path", { d: `M${lab} ${b}H${W - 6}`, class: "base" }, chart); lines[k] = { f: el("path", { class: "area" }, chart), l: el("path", { class: "trace" }, chart), b, lab, W }; });
  }
  function drawChart() {
    for (const [k] of SIG) {
      const { f, l, b, lab, W } = lines[k], x = (t) => Math.max(lab, W - 6 - ((sim.t - t) / SPAN) * (W - lab - 6)).toFixed(1), y = (v) => (b - v * 16).toFixed(1), h = hist[k];
      const d = `M${x(h[0][0])} ${y(h[0][1])}` + h.slice(1).map(([t, v]) => `L${x(t)} ${y(v)}`).join("") + `H${W - 6}`;
      l.setAttribute("d", d); f.setAttribute("d", `${d}V${b}H${x(h[0][0])}Z`);
    }
  }

  /* ================= narration ================= */
  let quiz = null;
  function story() {
    const c = sim.coil, i = sim.inp, up = sim.pos >= 1, down = sim.pos <= 0;
    if (quiz) return quiz.done ? "Fault found. Run any scenario to see the repaired gate." : "Something is wrong with this gate. Run a car through, compare the lane with the ladder, then pick the cause.";
    if (c.MR && c.CR2) return "Something is under the arm. CR2 seals CR1 back in and the arm reverses.";
    if (c.MR) return i.VEND ? "Ticket accepted. LD1 and VEND are both closed, so CR1 pulls in and seals itself." : "CR1 is latched. MR drives the motor up until LS1 opens.";
    if (c.ML) return "TR1 timed out and dropped CR1. ML lowers the arm until LS2 opens.";
    if (up && c.CR2) return "Car under the arm. CR2 holds the gate up and CR3 remembers the car went through.";
    if (up && c.TR1) return "Path is clear. TR1 is counting its 2 second close delay.";
    if (up) return "Gate is up. LS1 cut the motor, and CR1 waits for the car to pull through.";
    if (down && i.LD1) return "Car on the arming loop. LD1 is closed, so the gate is ready for a ticket.";
    if (down && i.VEND) return "Ticket pulse with no car on the loop. LD1 is open, so nothing happens.";
    if (down && c.CR2) return "The gate is already down, so LS2 keeps the safety relay from opening it.";
    return "Idle. The gate is down and every motor circuit is open.";
  }

  /* ================= loop ================= */
  let playing = false, paused = false, slow = false, seen = false, last = 0, tail = 0, wasUp = "";
  function paint(dt) {
    drawScene(dt); drawLadder(); drawBank(); drawChart();
    const t = story(); if ($("gs-now").textContent !== t) $("gs-now").textContent = t;
    const st = sim.coil.MR && sim.pos < 1 ? "Raising" : sim.coil.ML ? "Lowering" : sim.pos >= 1 ? "Gate up" : sim.pos <= 0 ? "Gate down" : "Stopped";
    if (st !== wasUp) { put("gs-state", st); $("gs-chip").dataset.s = st; wasUp = st; }
    root.querySelectorAll("[data-in]").forEach((b) => { const k = b.dataset.in, v = k === "PE" ? !sim.inp.PE : sim.inp[k]; cls(b.closest(".gs-in"), "made", v); b.setAttribute("aria-checked", String(sim.force[k])); });
  }
  function frame(now) {
    if (!playing) return;
    const dt = Math.min(0.1, (now - last) / 1000) * (slow ? 0.25 : 1); last = now;
    if (!paused) sim.advance(dt, sample);
    paint(paused ? 0 : dt);
    tail = sim.idle() ? tail + dt : 0;
    if (paused || !seen || tail > 1.5) { playing = false; cls(root, "still", true); return; }
    requestAnimationFrame(frame);
  }
  function wake() { tail = 0; if (!playing && !paused && seen) { playing = true; cls(root, "still", false); last = performance.now(); requestAnimationFrame(frame); } }
  function setPaused(v) { paused = v; $("gs-pause").setAttribute("aria-pressed", String(v)); $("gs-pause").textContent = v ? "Resume" : "Pause"; if (!v) wake(); else paint(0); }
  function run(name) { sim.run(name); resetHist(); root.querySelectorAll("[data-run]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.run === name))); setPaused(false); paint(0); }
  const unpress = () => root.querySelectorAll("[data-run]").forEach((b) => b.setAttribute("aria-pressed", "false"));

  root.querySelectorAll("[data-run]").forEach((b) => b.addEventListener("click", () => { if (quiz && quiz.done) endQuiz(); run(b.dataset.run); }));
  root.querySelectorAll("[data-in]").forEach((b) => b.addEventListener("click", () => { sim.force[b.dataset.in] = !sim.force[b.dataset.in]; sim.readInputs(); setPaused(false); paint(0); }));
  $("gs-vend").addEventListener("click", () => { sim.vend(); setPaused(false); });
  $("gs-pause").addEventListener("click", () => setPaused(!paused));
  $("gs-slow").addEventListener("click", () => { slow = !slow; $("gs-slow").setAttribute("aria-pressed", String(slow)); wake(); });
  $("gs-reset").addEventListener("click", () => { endQuiz(); sim.clear(); resetHist(); unpress(); setPaused(false); paint(0); });

  /* ================= find the fault ================= */
  const FAULTS = {
    ld1: ["Arming loop detector is dead", "The car sits on the loop but LD1 never closes, so rung 1 can't start. In the field: check the detector's power and indicator, then the loop's resistance and insulation to ground."],
    seal: ["CR1 seal-in contact is open", "CR1 pulls in with the ticket but drops when the pulse ends, so the arm starts up and falls back. In the field: with CR1 energized, read across the seal-in contact. 24 V across a contact that should be closed means it's bad."],
    pe: ["Photo eye is out of alignment", "The PE relay is dropped out with nothing in the lane, so CR2 never lets go and the gate stays up. In the field: check the eye's indicator, clean the lenses and realign."],
    ld2: ["Closing loop detector is locked on", "LD2 stays closed with no car on it, which holds CR2 in and the gate up. In the field: reset or retune the detector, then look for a damaged loop or loose splice."],
    tr1: ["Close timer never times out", "TR1's coil is energized and its path is clear, but its contact in rung 1 never opens. In the field: confirm 24 V on the coil, wait out the delay, then swap the timer."],
    ls1: ["Up limit switch never trips", "The arm is at the top but LS1 stays closed, so MR keeps pushing a stalled motor. In the field: stop the gate, then adjust or replace the limit switch before the motor overheats."],
  };
  let bag = [];
  const fb = $("gs-fb"), opts = $("gs-opts");
  function endQuiz() { quiz = null; sim.fault = null; opts.textContent = ""; fb.textContent = ""; fb.className = "gs-fb"; $("gs-fault").textContent = "Give me a fault"; }
  $("gs-fault").addEventListener("click", () => {
    if (!bag.length) bag = Object.keys(FAULTS).sort(() => Math.random() - 0.5);
    endQuiz(); quiz = { key: bag.pop(), done: false, tries: 0 }; sim.fault = quiz.key;
    $("gs-fault").textContent = "Try another fault"; fb.textContent = "Watch the gate, then choose the cause.";
    Object.keys(FAULTS).forEach((k) => {
      const b = document.createElement("button"); b.type = "button"; b.className = "gs-opt"; b.textContent = FAULTS[k][0];
      b.addEventListener("click", () => {
        if (!quiz || quiz.done) return; quiz.tries++;
        if (k === quiz.key) {
          quiz.done = true; sim.fault = null; b.classList.add("right"); opts.querySelectorAll("button").forEach((o) => { o.disabled = true; });
          fb.className = "gs-fb ok"; fb.textContent = `${quiz.tries === 1 ? "Right, first try. " : "That's it. "}${FAULTS[k][1]}`; wake(); paint(0);
        } else { b.classList.add("wrong"); b.disabled = true; fb.className = "gs-fb no"; fb.textContent = "Not that one. Check which inputs are made when nothing is in the lane, and which coil doesn't match its rung."; }
      });
      opts.appendChild(b);
    });
    run("normal");
    $("gs-stage").scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "center" });
  });

  /* ================= start ================= */
  const fit = () => { const n = $("gs-stage").clientWidth < 640; scene.setAttribute("viewBox", n ? "300 30 520 326" : "40 30 1020 326"); buildLadder(); buildChart(); paint(0); };
  resetHist(); fit(); pick(parts.find((p) => p.key === "seal"));
  new ResizeObserver(fit).observe(root);
  let first = true;
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) { if (first && !calm && e.intersectionRatio > 0) { first = false; run("normal"); } else wake(); } }, { rootMargin: "-120px 0px" }).observe(root);
  root.classList.add("ready", "still");
})();
