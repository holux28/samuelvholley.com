// Contact form: Cloudflare Turnstile (invisible) + submit to /api/contact.
(() => {
  const form = document.getElementById("form");
  if (!form) return;
  const TS_KEY = "0x4AAAAAAGy07Qh3LJsdc2HF"; // public site key; leave empty to disable Turnstile
  if (TS_KEY) {
    window.tsReady = () => turnstile.render("#f-check", { sitekey: TS_KEY, theme: "dark", size: "flexible", appearance: "interaction-only" });
    const ts = document.createElement("script");
    ts.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=tsReady";
    ts.async = true; ts.defer = true;
    document.head.append(ts);
  }
  const tsReset = () => { try { TS_KEY && window.turnstile && turnstile.reset("#f-check"); } catch (e) {} };
  const status = document.getElementById("status"), send = document.getElementById("f-send");

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const bad = [...form.querySelectorAll("[required]")].find((f) => !f.checkValidity());
    if (bad) {
      status.textContent = bad.id === "f-email" ? "Please enter a valid email address." : "Please fill in your name, email and a message.";
      bad.focus();
      return;
    }
    send.disabled = true; send.textContent = "Sending…"; status.textContent = "";
    try {
      const r = await fetch(form.action, { method: "POST", body: new FormData(form) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) throw new Error(j.error || "failed");
      form.reset();
      status.textContent = "Thanks, your message was sent. I'll reply by email.";
    } catch (err) {
      status.textContent = "";
      const msg = document.createTextNode(err.message && err.message !== "failed" && err.message !== "send failed" ? err.message + " " : "That didn’t go through. ");
      const a = document.createElement("a");
      a.href = "mailto:samuel.v.holley@gmail.com"; a.textContent = "Email me directly";
      status.append(msg, a, document.createTextNode("."));
    } finally {
      send.disabled = false; send.textContent = "Send message"; tsReset();
    }
  });
})();
