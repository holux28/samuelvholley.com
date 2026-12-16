// Blueprint entry-lane animation: approach → arming loop → LPR read → kiosk valid → gate up → exit → gate down.
// Pauses when off-screen or hidden; does not autoplay for reduced-motion users (shows a static frame instead).
(() => {
  const root = document.getElementById("lane");
  if (!root) return;
  const $ = (id) => root.querySelector("#" + id);
  const car = $("car"), arm = $("arm"), loopA = $("loop-a"), loopC = $("loop-c");
  const scan = $("scan"), screen = $("kiosk-screen"), plate = $("plate-read");
  const log = $("lane-log"), btn = $("lane-play");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const CAR_Y = 174, START_X = -150, STOP_X = 270, EXIT_X = 720;
  let timers = [], t0 = 0, playing = false, visible = false, userPaused = false;

  const place = (x, mode) => {
    car.classList.toggle("go", mode === "go");
    if (mode === "jump") car.style.transition = "none";
    car.setAttribute("transform", `translate(${x} ${CAR_Y})`);
    car.style.transform = `translate(${x}px, ${CAR_Y}px)`;
    if (mode === "jump") { car.getBoundingClientRect(); car.style.transition = ""; }
  };
  const say = (msg, stamp = true) => {
    const li = document.createElement("li");
    const t = document.createElement("b");
    t.textContent = stamp ? ((performance.now() - t0) / 1000).toFixed(1).padStart(4, "0") + "s " : "• ";
    li.append(t, document.createTextNode(msg));
    log.append(li);
    while (log.children.length > 4) log.firstElementChild.remove();
  };
  const set = (el, cls, on) => el.classList.toggle(cls, on);

  function reset() {
    timers.forEach(clearTimeout); timers = [];
    [loopA, loopC].forEach((l) => set(l, "on", false));
    set(scan, "on", false); set(screen, "ok", false); set(plate, "on", false); set(arm, "up", false);
    log.replaceChildren();
    place(START_X, "jump");
  }
  function staticFrame() {
    reset();
    place(STOP_X, "jump");
    set(loopA, "on", true); set(screen, "ok", true); set(plate, "on", true); set(arm, "up", true);
    t0 = performance.now();
    ["Arming loop: occupied", "LPR: plate read", "Kiosk: credential valid", "CR1 energized → gate up"].forEach((m) => say(m, false));
  }
  const at = (ms, fn) => timers.push(setTimeout(fn, ms));
  function cycle() {
    reset();
    t0 = performance.now();
    say("Vehicle approaching");
    requestAnimationFrame(() => place(STOP_X, "in"));
    at(1800, () => { set(loopA, "on", true); say("Arming loop: occupied"); });
    at(2300, () => set(scan, "on", true));
    at(2800, () => { set(scan, "on", false); set(plate, "on", true); say("LPR: plate read"); });
    at(3400, () => { set(screen, "ok", true); say("Kiosk: credential valid"); });
    at(3900, () => { set(arm, "up", true); say("CR1 energized → gate up"); });
    at(4900, () => { set(loopA, "on", false); place(EXIT_X, "go"); });
    at(5900, () => { set(loopC, "on", true); say("Closing loop: vehicle over"); });
    at(6700, () => { set(loopC, "on", false); say("Vehicle cleared"); });
    at(7000, () => { set(arm, "up", false); set(screen, "ok", false); set(plate, "on", false); say("Gate down · lane ready"); });
    at(9200, () => playing && cycle());
  }
  const icon = (paused) => paused
    ? '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4v16l13-8Z"/></svg>'
    : '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>';
  function play() { if (playing) return; playing = true; btn.innerHTML = icon(false); btn.setAttribute("aria-label", "Pause lane animation"); cycle(); }
  function stop(frame) { playing = false; timers.forEach(clearTimeout); timers = []; btn.innerHTML = icon(true); btn.setAttribute("aria-label", "Play lane animation"); if (frame) staticFrame(); }

  btn.addEventListener("click", () => {
    if (playing) { userPaused = true; stop(true); } else { userPaused = false; play(); }
  });
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible && !reduce && !userPaused && !document.hidden) play();
    if (!visible && playing) stop(false);
  }, { threshold: 0.25 }).observe(root);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && playing) stop(false);
    else if (!document.hidden && visible && !reduce && !userPaused) play();
  });
  stop(true);
})();
