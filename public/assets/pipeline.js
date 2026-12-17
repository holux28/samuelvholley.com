// Missed-call text-back demo. Scripts follow the real workflow and bot rules; the shop and customers are made up.
(() => {
  const root = document.getElementById("pipeline");
  if (!root) return;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const SHOP = "Summit Heating & Air";
  const FIRST = `Hey, this is ${SHOP} — sorry we just missed your call! What can we help with? Text back here and we'll get you taken care of. Reply STOP to opt out.`;
  const ring = (time, why) => ({ by: "call", time, title: "Nobody picks up", note: `${why} The workflow starts on any inbound call marked missed, busy, no answer or voicemail.` });
  const hello = (time, who) => ({ by: "flow", time, text: FIRST, stage: 0, tag: "missed-call", alert: `Missed call from ${who}. Our text-back just went out. Reply in the app to take over.`, title: "The text goes out right away", note: "A GoHighLevel workflow sends the first text in the shop's name. No AI is involved yet, so it's instant and always worded the same. It also opens a lead and alerts the owner." });

  const SCRIPTS = [
    { name: "After-hours repair", steps: [
      ring("7:42 PM", "The office closed at 7."),
      hello("7:42 PM", "(555) 555-0119"),
      { by: "caller", time: "7:43 PM", text: "Hi, my AC is blowing warm air and it's 84 in here", stage: 1, set: { problem: "AC blowing warm air, 84° inside" }, title: "The caller writes back", note: "The reply moves the lead to Contacted and hands the thread to the AI. It saves the problem in the customer's own words." },
      { by: "bot", time: "7:43 PM", text: "Sorry, that's rough. What address would the tech be coming to?", title: "The AI takes over the thread", note: "It waits about 30 seconds so it reads like a person, then asks one question per text. One to three short sentences, every time." },
      { by: "caller", time: "7:44 PM", text: "4412 Maple St. I'm Dana", set: { name: "Dana", address: "4412 Maple St" }, title: "Details fill in as they talk", note: "Each answer maps to a field on the contact record. The AI skips anything already filled in, so it never asks twice." },
      { by: "bot", time: "7:45 PM", text: "Thanks, Dana. Is anyone there who can't go without cooling tonight?", title: "It finds out how urgent it is", note: "Urgency is one of four levels: emergency, today, this week or flexible. That tells the owner who to call first." },
      { by: "caller", time: "7:45 PM", text: "Two little kids. How much is it going to cost?", set: { urgency: "Today" }, title: "The customer asks about price", note: "This is where a careless bot causes trouble. Quoting prices, diagnosing the problem and promising arrival times are all off limits." },
      { by: "bot", time: "7:46 PM", text: "The tech will give you exact pricing on the call. The team will reach out first thing when we open at 7am.", title: "It sets a promise the shop can keep", note: "The AI leaves pricing to a person and sets the callback using the shop's own office hours." },
      { by: "owner", time: "7:02 AM", text: "Morning Dana, it's Chris at Summit. I can be there at 8:30. Does that work?", title: "The owner steps in", note: "Chris opens the thread with the name, address, problem and urgency already there. That first reply puts the AI to sleep." },
      { by: "caller", time: "7:03 AM", text: "Yes please, thank you!", stage: 2, tag: "booked", title: "The job is booked", note: "Booking the appointment moves the lead to Booked and starts the next workflow: a confirmation, then reminders 24 hours and 1 hour before." },
    ] },
    { name: "Emergency", steps: [
      ring("9:15 PM", "It's late and the shop is closed."),
      hello("9:15 PM", "(555) 555-0164"),
      { by: "caller", time: "9:16 PM", text: "I smell gas by my furnace", stage: 1, set: { problem: "Gas smell near furnace", urgency: "Emergency" }, hot: true, title: "The caller reports a gas smell", note: "Gas, burning smells, sparking and flooding have their own rule. It comes before collecting any details." },
      { by: "bot", time: "9:16 PM", text: "Please stop using the furnace and get everyone outside. If it's dangerous, call 911 first. Then call our emergency line: (555) 555-0142.", title: "Safety first, no questions", note: "It tells them to stop using the equipment, puts 911 first and gives the shop's emergency number. It doesn't try to diagnose anything." },
      { by: "owner", time: "9:18 PM", text: "This is Chris from Summit. Is everyone out of the house?", title: "A person takes it from here", note: "The owner got the missed-call alert at 9:15 and can read the whole thread before replying. That reply puts the AI to sleep." },
    ] },
    { name: "No reply", steps: [
      ring("12:20 PM", "Both techs are on jobs."),
      hello("12:20 PM", "(555) 555-0187"),
      { by: "flow", time: "1:20 PM", gap: "1 hour later", text: "Still need a hand? If it's urgent, call us back at this number — otherwise tell me what's going on and we'll get you scheduled.", title: "One nudge after an hour", note: "The workflow waits an hour and checks for a reply. It only sends this if the caller has stayed quiet." },
      { by: "flow", time: "1:20 PM", gap: "The next day", text: `Last check-in from ${SHOP} — if you found another company, no worries. If not, we're ready when you are: summit.example/book`, title: "One last check-in", note: "A day later it sends a final text with a booking link." },
      { by: "sys", time: "", text: "Workflow finished. No more texts.", title: "Then it stops", note: "Three texts at most, then it leaves them alone. The lead stays on the board in case the owner wants to call." },
    ] },
    { name: "Opts out", steps: [
      ring("3:05 PM", "Two calls came in at once."),
      hello("3:05 PM", "(555) 555-0133"),
      { by: "caller", time: "3:06 PM", text: "STOP", title: "The caller opts out", note: "Every first text explains how to opt out. STOP is handled by GoHighLevel itself, not left to the AI's judgment." },
      { by: "sys", time: "", text: "Do Not Disturb is on. Nothing else can be sent.", tag: "dnc", title: "Texting is shut off", note: "The contact is marked do not disturb, so the nudges, the AI and future campaigns are all blocked." },
    ] },
  ];
  const WHO = { call: "Phone system", flow: "Workflow", bot: "AI assistant", owner: "Owner", caller: "Customer", sys: "Workflow" };
  const STAGES = ["New Lead", "Contacted", "Booked", "Job Done"];
  const FIELDS = [["name", "Name"], ["address", "Address"], ["problem", "Problem"], ["urgency", "Urgency"]];

  root.innerHTML = `
   <div class="tb-tabs" role="group" aria-label="Scenarios">${SCRIPTS.map((s, i) => `<button class="btn ghost sm" type="button" data-s="${i}" aria-pressed="false">${s.name}</button>`).join("")}</div>
   <div class="tb-main">
    <div class="tb-phone"><div class="tb-top"><b>${SHOP}</b><span>The customer's phone</span></div><div class="tb-thread" tabindex="0" role="region" aria-label="Text message thread"></div></div>
    <div class="tb-side">
     <div class="tb-say" aria-live="polite"><span class="tb-who"></span><h3></h3><p></p></div>
     <div class="tb-ctl"><button class="btn solid sm" type="button" data-a="play">Play</button><button class="btn ghost sm" type="button" data-a="prev">Back</button><button class="btn ghost sm" type="button" data-a="next">Next</button><span class="note tb-count"></span></div>
     <div class="tb-bar"><i></i></div>
     <div class="tb-crm"><div class="tb-h"><b>What the owner sees</b><span class="tb-tags"></span></div>
      <ol class="tb-stages">${STAGES.map((s) => `<li>${s}</li>`).join("")}</ol>
      <dl>${FIELDS.map(([k, n]) => `<div data-f="${k}"><dt>${n}</dt><dd></dd></div>`).join("")}</dl>
      <div class="tb-alert"><b>Text to the owner</b><p></p></div></div>
    </div>
   </div>
   <p class="note tb-foot">Simulated conversation. The shop and customers are made up; the workflow texts, timing and rules come from the system's design.</p>`;
  const q = (s) => root.querySelector(s), thread = q(".tb-thread"), playBtn = q('[data-a="play"]');
  let sc = 0, at = 0, timer = null, playing = false;

  function bubble(s, fresh) {
    const out = [];
    if (s.gap) { const g = document.createElement("div"); g.className = "tb-gap"; g.textContent = s.gap; out.push(g); }
    const d = document.createElement("div");
    d.className = `tb-msg ${s.by}${fresh ? " new" : ""}`;
    if (s.by === "call") d.innerHTML = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.5 2.8.6a2 2 0 0 1 1.8 2Z"/></svg><span>Call to ${SHOP.replace("&", "&amp;")}<small>No answer · ${s.time}</small></span>`;
    else { const t = document.createElement("span"); t.textContent = s.text; d.append(t); if (s.time) { const m = document.createElement("small"); m.textContent = s.by === "caller" ? s.time : `${WHO[s.by]} · ${s.time}`; d.append(m); } }
    out.push(d); return out;
  }
  function render(fresh) {
    const steps = SCRIPTS[sc].steps, cur = steps[at], past = steps.slice(0, at + 1);
    thread.replaceChildren(...past.flatMap((s, i) => bubble(s, fresh && i === at)));
    thread.scrollTop = thread.scrollHeight;
    root.querySelectorAll("[data-s]").forEach((b, i) => b.setAttribute("aria-pressed", String(i === sc)));
    q(".tb-who").textContent = WHO[cur.by]; q(".tb-who").dataset.by = cur.by;
    q(".tb-say h3").textContent = cur.title; q(".tb-say p").textContent = cur.note;
    q(".tb-count").textContent = `Step ${at + 1} of ${steps.length}`;
    q(".tb-bar i").style.transform = `scaleX(${(at + 1) / steps.length})`;
    const set = Object.assign({}, ...past.map((s) => s.set || {})), stage = Math.max(-1, ...past.map((s) => s.stage ?? -1)), tags = past.map((s) => s.tag).filter(Boolean), alert = past.map((s) => s.alert).filter(Boolean).pop();
    FIELDS.forEach(([k]) => { const f = q(`[data-f="${k}"]`); f.querySelector("dd").textContent = set[k] || "Not yet"; f.classList.toggle("has", !!set[k]); f.classList.toggle("hot", k === "urgency" && set[k] === "Emergency"); f.classList.toggle("fresh", !!(fresh && cur.set && cur.set[k])); });
    root.querySelectorAll(".tb-stages li").forEach((l, i) => { l.classList.toggle("done", i < stage); l.classList.toggle("cur", i === stage); if (i === stage) l.setAttribute("aria-current", "step"); else l.removeAttribute("aria-current"); });
    q(".tb-tags").replaceChildren(...tags.map((t) => { const e = document.createElement("span"); e.textContent = t; return e; }));
    q(".tb-alert p").textContent = alert || "Nothing yet.";
    q('[data-a="prev"]').disabled = at === 0; q('[data-a="next"]').disabled = at === steps.length - 1;
  }
  function stop() { clearTimeout(timer); timer = null; playing = false; q(".tb-typing")?.remove(); playBtn.textContent = at === SCRIPTS[sc].steps.length - 1 ? "Replay" : "Play"; }
  function go(n) { at = Math.max(0, Math.min(SCRIPTS[sc].steps.length - 1, n)); render(true); }
  function queue() {
    const steps = SCRIPTS[sc].steps, nx = steps[at + 1];
    if (!nx) return stop();
    const read = 1600 + steps[at].note.length * 26, typing = nx.text && nx.by !== "sys" ? 900 : 0;
    timer = setTimeout(() => {
      if (typing) { const t = document.createElement("div"); t.className = `tb-msg tb-typing ${nx.by}`; t.innerHTML = "<i></i><i></i><i></i>"; thread.append(t); thread.scrollTop = thread.scrollHeight; }
      timer = setTimeout(() => { go(at + 1); queue(); }, typing);
    }, read);
  }
  function play() { if (at === SCRIPTS[sc].steps.length - 1) go(0); playing = true; playBtn.textContent = "Pause"; queue(); }
  playBtn.addEventListener("click", () => playing ? stop() : play());
  q('[data-a="prev"]').addEventListener("click", () => { stop(); go(at - 1); stop(); });
  q('[data-a="next"]').addEventListener("click", () => { stop(); go(at + 1); stop(); });
  root.querySelectorAll("[data-s]").forEach((b) => b.addEventListener("click", () => { stop(); sc = +b.dataset.s; go(0); if (calm) stop(); else play(); }));
  render(false); stop();
  let auto = !calm;
  new IntersectionObserver(([e]) => { if (e.isIntersecting && auto) { auto = false; play(); } else if (!e.isIntersecting && playing) stop(); }, { threshold: 0.35 }).observe(q(".tb-main"));
})();

// Case study only: the backup path that watches replies on Lumexa's own line.
(() => {
  const root = document.getElementById("backup");
  if (!root) return;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const N = [["Customer replies", "A GoHighLevel workflow posts the reply to my Worker."], ["Cloudflare Worker", "Checks the shared token, stores the event and answers right away."], ["KV buffer", "Holds the event for up to 7 days, so nothing is lost if my server is offline."], ["150 second hold", "Gives the fast bot time to answer first."], ["Already answered?", ""], ["", ""]];
  const END = { yes: ["Yes, so it skips", "The customer already has a reply, so this path sends nothing.", "Acknowledge", "The event is deleted from the buffer. Skipped events get this too, which is what fixed the cost leak."], no: ["No, so the agent replies", "Claude Haiku routes the lead and texts back through GoHighLevel's API.", "Acknowledge", "The event is deleted from the buffer, so it can't trigger a second reply."] };
  root.innerHTML = `<div class="tb-tabs" role="group" aria-label="Backup path"><button class="btn ghost sm" type="button" data-b="yes">Bot already replied</button><button class="btn ghost sm" type="button" data-b="no">Bot didn't reply</button></div><ol class="bk">${N.map(() => "<li><b></b><span></span></li>").join("")}</ol>`;
  const li = [...root.querySelectorAll("li")]; let t = [];
  function run(k, still) {
    t.forEach(clearTimeout); t = []; const e = END[k];
    root.querySelectorAll("[data-b]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.b === k)));
    [...N.slice(0, 4), [e[0], e[1]], [e[2], e[3]]].forEach(([a, b], i) => { li[i].children[0].textContent = a; li[i].children[1].textContent = b; li[i].className = still ? "done" : ""; if (!still) t.push(setTimeout(() => { li[i].className = "done now"; if (i) li[i - 1].className = "done"; }, 250 + i * 900)); });
  }
  root.querySelectorAll("[data-b]").forEach((b) => b.addEventListener("click", () => run(b.dataset.b, calm)));
  run("yes", true);
})();
