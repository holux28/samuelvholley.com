// Step-through walkthrough of the Lumexa missed-call pipeline.
(() => {
  const root = document.getElementById("pipeline");
  if (!root) return;
  const steps = [
    ["Missed call", "A customer calls an HVAC shop after hours, or while the tech is up on a roof. Nobody answers, and in HVAC the shop that answers first usually wins the job."],
    ["GoHighLevel workflow", "The shop's GoHighLevel workflow fires a webhook the moment the call is missed or the customer replies by text."],
    ["Cloudflare Worker + KV", "A small Cloudflare Worker receives the webhook and buffers the event in KV. No port on the AI host is ever exposed, and events survive the host being offline."],
    ["AI agent", "On a schedule, the AI agent pulls new events, skips ones it has already handled (the per-event deduplication that fixed a costly re-trigger loop) and decides how to route the lead."],
    ["SMS reply", "It texts the caller back in the shop's name through the GoHighLevel API, so the lead doesn't dial the next company."],
    ["Owner takes over", "The owner sees the whole thread and takes over the real conversation. The AI buys speed; the owner stays in control."],
  ];
  const list = root.querySelector("ol"), title = root.querySelector("#pipe-title"), text = root.querySelector("#pipe-text");
  const prev = root.querySelector("#pipe-prev"), next = root.querySelector("#pipe-next"), play = root.querySelector("#pipe-play");
  let i = 0, timer = null;

  steps.forEach(([name], n) => {
    const li = document.createElement("li");
    const b = document.createElement("button");
    b.type = "button";
    const num = document.createElement("i");
    num.textContent = String(n + 1).padStart(2, "0");
    b.append(num, document.createTextNode(name));
    b.addEventListener("click", () => { stopPlay(); show(n); });
    li.append(b);
    list.append(li);
  });
  const buttons = [...list.querySelectorAll("button")];

  function show(n) {
    i = (n + steps.length) % steps.length;
    buttons.forEach((b, k) => {
      b.classList.toggle("active", k === i);
      b.classList.toggle("done", k < i);
      b.setAttribute("aria-current", k === i ? "step" : "false");
    });
    title.textContent = `${i + 1}. ${steps[i][0]}`;
    text.textContent = steps[i][1];
  }
  function stopPlay() { clearInterval(timer); timer = null; play.textContent = "Play"; play.setAttribute("aria-pressed", "false"); }
  prev.addEventListener("click", () => { stopPlay(); show(i - 1); });
  next.addEventListener("click", () => { stopPlay(); show(i + 1); });
  play.addEventListener("click", () => {
    if (timer) return stopPlay();
    play.textContent = "Pause"; play.setAttribute("aria-pressed", "true");
    timer = setInterval(() => show(i + 1), 3200);
  });
  show(0);
})();
