// Interactive ladder-logic gate controller (simplified teaching example).
// Rung 1 (vend latch):  CR1 = (ARM · VEND) + (CR1 · ¬CLEARED)
// Rung 2 (gate open):   GATE = CR1 + CLOSE_LOOP + SAFETY_EDGE   (hold the arm up while a car or obstruction is under it)
(() => {
  const root = document.getElementById("relay");
  if (!root) return;
  const q = (s) => root.querySelector(s);
  const s = { arm: false, vend: false, close: false, edge: false, cleared: false, cr1: false };
  let vendTimer, clearTimer, demoTimers = [];

  const on = (id, v) => { const el = q("#" + id); if (el) el.classList.toggle("on", !!v); };

  function solve() {
    // Evaluate the latch to a stable state (seal-in contact depends on CR1 itself).
    for (let i = 0; i < 3; i++) s.cr1 = (s.arm && s.vend) || (s.cr1 && !s.cleared);
    const n1 = (s.arm && s.vend) || (s.cr1 && !s.cleared);
    const gate = s.cr1 || s.close || s.edge;

    on("w-r1a", true); on("c-arm", s.arm); on("w-r1b", s.arm); on("c-vend", s.arm && s.vend); on("w-r1c", s.arm && s.vend);
    on("w-r1d", true); on("c-cr1a", s.cr1); on("w-r1e", s.cr1); on("c-exit", s.cr1 && !s.cleared); on("w-r1f", s.cr1 && !s.cleared);
    on("w-r1g", n1); on("coil-cr1", n1); on("w-r1h", n1);
    on("w-r2a", true); on("c-cr1b", s.cr1); on("w-r2b", s.cr1);
    on("w-r2c", true); on("c-close", s.close); on("w-r2d", s.close);
    on("w-r2e", true); on("c-edge", s.edge); on("w-r2f", s.edge);
    on("w-r2g", gate); on("coil-gate", gate); on("w-r2h", gate);

    q(".gate-ind").classList.toggle("up", gate);
    q("#gate-state").textContent = gate ? "Gate up" : "Gate down";
    q("#cr1-state").textContent = s.cr1 ? "CR1 energized (latched)" : "CR1 de-energized";
    root.querySelectorAll("[data-sw]").forEach((b) => b.setAttribute("aria-checked", String(!!s[b.dataset.sw])));
  }

  function setSwitch(key, val) {
    const was = s[key];
    s[key] = val;
    // Car leaving the closing loop = "vehicle cleared" one-shot, which drops the CR1 latch.
    if (key === "close" && was && !val) {
      s.cleared = true; solve();
      clearTimeout(clearTimer);
      clearTimer = setTimeout(() => { s.cleared = false; solve(); }, 450);
      return;
    }
    solve();
  }

  root.querySelectorAll("[data-sw]").forEach((b) =>
    b.addEventListener("click", () => { stopDemo(); setSwitch(b.dataset.sw, !s[b.dataset.sw]); }));

  q("#vend-btn").addEventListener("click", () => {
    stopDemo();
    s.vend = true; solve();
    clearTimeout(vendTimer);
    vendTimer = setTimeout(() => { s.vend = false; solve(); }, 1200);
  });

  function stopDemo() { demoTimers.forEach(clearTimeout); demoTimers = []; }
  q("#relay-demo").addEventListener("click", () => {
    stopDemo();
    Object.assign(s, { arm: false, vend: false, close: false, edge: false, cleared: false, cr1: false }); solve();
    const step = (ms, fn) => demoTimers.push(setTimeout(fn, ms));
    step(500, () => setSwitch("arm", true));
    step(1500, () => { s.vend = true; solve(); });
    step(2700, () => { s.vend = false; solve(); });
    step(3500, () => { setSwitch("arm", false); setSwitch("close", true); });
    step(5000, () => setSwitch("close", false));
  });
  q("#relay-reset").addEventListener("click", () => {
    stopDemo();
    Object.assign(s, { arm: false, vend: false, close: false, edge: false, cleared: false, cr1: false }); solve();
  });

  solve();
})();
