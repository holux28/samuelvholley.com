// Gate controller model: ladder logic, gate arm physics and vehicles. No DOM here, so it can run in Node for testing.
//
//   R1  CR1 open latch     ((LD1 · VEND) + CR1 + (CR2 · /LS2)) · /TR1
//   R2  CR2 safety         LD2 + /PE + ES
//   R3  CR3 vehicle passed (LD2 + CR3) · CR1
//   R4  TR1 close delay    CR1 · (/LD1 + CR3) · /CR2
//   R5  MR  motor raise    CR1 · /LS1 · /ML
//   R6  ML  motor lower    /CR1 · /CR2 · /LS2 · /MR
((root) => {
  const STEP = 0.05, RAISE = 1.5, LOWER = 2.1, DELAY = 2, VEND = 0.8;
  const GEO = { ld1: [330, 470], ld2: [590, 730], beam: 568, gate: 545, stop: 505, len: 165 };

  const no = (dev, id) => ({ dev, id: id || dev }), nc = (dev) => ({ dev, nc: true, id: dev });
  const S = (...s) => ({ s }), P = (...p) => ({ p });
  const rungs = () => [
    { coil: "CR1", title: "Open latch", net: S(P(S(no("LD1"), no("VEND")), S(no("CR1", "seal")), S(no("CR2"), nc("LS2"))), nc("TR1")) },
    { coil: "CR2", title: "Safety: something is under the arm", net: P(no("LD2"), nc("PE"), no("ES")) },
    { coil: "CR3", title: "Vehicle passed", net: S(P(no("LD2"), no("CR3")), no("CR1")) },
    { coil: "TR1", title: "Close delay, 2 seconds", net: S(no("CR1"), P(nc("LD1"), no("CR3")), nc("CR2")) },
    { coil: "MR", title: "Motor raise", net: S(no("CR1"), nc("LS1"), nc("ML")) },
    { coil: "ML", title: "Motor lower", net: S(nc("CR1"), nc("CR2"), nc("LS2"), nc("MR")) },
  ];

  function create() {
    const sim = {
      GEO, DELAY, rungs: rungs(), t: 0, pos: 0, acc: 0, fault: null, cars: [], person: null, plan: null,
      force: { LD1: false, LD2: false, PE: false, ES: false }, vendLeft: 0, timer: 0,
      coil: { CR1: false, CR2: false, CR3: false, TR1: false, MR: false, ML: false }, inp: {},
    };
    const covers = (a, b) => sim.cars.some((c) => c.f > a && c.f - GEO.len < b);

    sim.readInputs = () => {
      const f = sim.fault, i = sim.inp, p = sim.person;
      i.LD1 = f !== "ld1" && (sim.force.LD1 || covers(...GEO.ld1));
      i.LD2 = f === "ld2" || sim.force.LD2 || covers(...GEO.ld2);
      // The photo eye is held in while its beam is made, so a broken beam or a dead eye both fail safe.
      i.PE = !(f === "pe" || sim.force.PE || covers(GEO.beam, GEO.beam) || (p && p.y > -4 && p.y < 122));
      i.ES = sim.force.ES;
      i.VEND = sim.vendLeft > 0;
      i.LS1 = f !== "ls1" && sim.pos >= 1;
      i.LS2 = sim.pos <= 0;
    };
    // Is a device "made"? Timers switch their contacts only once they have timed out.
    sim.on = (dev) => dev === "TR1" ? sim.timer >= DELAY && sim.fault !== "tr1" : dev in sim.coil ? sim.coil[dev] : !!sim.inp[dev];
    sim.closed = (c) => !(c.id === "seal" && sim.fault === "seal") && sim.on(c.dev) !== !!c.nc;
    sim.conducts = (n) => n.s ? n.s.every(sim.conducts) : n.p ? n.p.some(sim.conducts) : sim.closed(n);

    function scan() {
      sim.readInputs();
      const next = {};
      for (const r of sim.rungs) next[r.coil] = sim.conducts(r.net);
      Object.assign(sim.coil, next);
      sim.timer = sim.coil.TR1 ? Math.min(DELAY, sim.timer + STEP) : 0;
      if (sim.coil.MR) sim.pos = Math.min(1, sim.pos + STEP / RAISE);
      if (sim.coil.ML) sim.pos = Math.max(0, sim.pos - STEP / LOWER);
      if (sim.pos < 1e-6) sim.pos = 0;
      if (sim.pos > 1 - 1e-6) sim.pos = 1;
      sim.vendLeft = Math.max(0, sim.vendLeft - STEP);
      sim.readInputs();
    }

    function drive(c) {
      const st = c.steps[0];
      c.v = c.v || 0;
      if (!st) return;
      if (st.go !== undefined) {
        const left = st.go - c.f, dir = Math.sign(left), ahead = sim.cars.find((o) => o !== c && o.f > c.f);
        let cap = Math.min(st.v || 230, Math.sqrt(2 * 260 * Math.abs(left)) + 4);
        if (dir > 0 && ahead) cap = Math.min(cap, Math.max(0, (ahead.f - GEO.len - 35 - c.f) * 3));
        c.v = Math.min(cap, c.v + 260 * STEP);
        if (Math.abs(left) <= c.v * STEP + 0.5) { c.f = st.go; c.v = 0; c.steps.shift(); } else c.f += dir * c.v * STEP;
      } else if (st.wait !== undefined) { st.wait -= STEP; if (st.wait <= 0) c.steps.shift(); }
      else if (st.vend) { sim.vend(); c.steps.shift(); }
      else if (st.up) { if (sim.pos >= 0.97) c.steps.shift(); }
      else if (st.down) { if (sim.pos <= 0) c.steps.shift(); }
    }

    function tick() {
      sim.t += STEP;
      sim.cars.forEach(drive);
      sim.cars = sim.cars.filter((c) => c.steps.length);
      if (sim.plan === "person" && sim.coil.ML && sim.pos < 0.72) { sim.person = { y: -42 }; sim.plan = null; }
      if (sim.person) { sim.person.y += 78 * STEP; if (sim.person.y > 175) sim.person = null; }
      scan();
    }

    sim.vend = () => { sim.vendLeft = VEND; };
    sim.advance = (dt, each) => { sim.acc += Math.min(dt, 0.25); while (sim.acc >= STEP) { sim.acc -= STEP; tick(); if (each) each(); } };
    sim.idle = () => !sim.cars.length && !sim.person && !sim.vendLeft && !sim.coil.MR && !sim.coil.ML && (!sim.coil.TR1 || (sim.timer >= DELAY && sim.fault === "tr1"));
    sim.clear = () => {
      Object.assign(sim, { pos: 0, acc: 0, cars: [], person: null, plan: null, vendLeft: 0, timer: 0 });
      for (const k in sim.force) sim.force[k] = false;
      for (const k in sim.coil) sim.coil[k] = false;
      sim.readInputs(); scan();
    };
    const entry = (f, paint) => ({ f, paint, steps: [{ go: GEO.stop }, { wait: 0.6 }, { vend: 1 }, { up: 1 }, { wait: 0.2 }, { go: 1400 }] });
    sim.run = (name) => {
      sim.clear();
      if (name === "backout") sim.cars = [{ f: 60, paint: 2, steps: [{ go: GEO.stop }, { wait: 0.6 }, { vend: 1 }, { up: 1 }, { wait: 0.6 }, { go: -60, v: 170 }] }];
      else sim.cars = [entry(60, name === "person" ? 3 : 0)];
      if (name === "tailgate") sim.cars.push({ f: -170, paint: 1, steps: [{ go: GEO.stop }, { down: 1 }, { wait: 1.2 }, { vend: 1 }, { up: 1 }, { wait: 0.2 }, { go: 1400 }] });
      if (name === "person") sim.plan = "person";
    };
    sim.clear();
    return sim;
  }
  const api = { create };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.GateSim = api;
})(globalThis);
