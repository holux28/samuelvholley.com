// Serves the static site from ./public and handles the contact form.
// POST /api/contact emails the message to the verified address bound as CONTACT_EMAIL.
import { EmailMessage } from "cloudflare:email";

const FROM = "website@samuelvholley.com";   // must be on a domain with Email Routing enabled
const TO = "samuel.v.holley@gmail.com";  // must be a verified Email Routing destination

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

// Header values must never contain line breaks (prevents header injection).
const oneLine = (s, max) => String(s ?? "").replace(/[\r\n]+/g, " ").trim().slice(0, max);
const b64 = (s) => btoa(String.fromCharCode(...new TextEncoder().encode(s)));
const encWord = (s) => `=?UTF-8?B?${b64(s)}?=`;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== "/api/contact") return env.ASSETS.fetch(request);
    if (request.method !== "POST") return json({ ok: false, error: "method" }, 405);

    let form;
    try { form = await request.formData(); } catch { return json({ ok: false, error: "bad form" }, 400); }

    // Honeypot: bots fill the hidden "website" field. Pretend success.
    if (String(form.get("website") ?? "").trim()) return json({ ok: true });

    const name = oneLine(form.get("name"), 120);
    const email = oneLine(form.get("email"), 200);
    const message = String(form.get("message") ?? "").trim().slice(0, 5000);
    if (!name || !message || !/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(email)) {
      return json({ ok: false, error: "Please fill in your name, a valid email and a message." }, 400);
    }

    const id = `${crypto.randomUUID()}@samuelvholley.com`;
    const raw = [
      `From: ${encWord("Resume website")} <${FROM}>`,
      `To: <${TO}>`,
      `Reply-To: ${encWord(name)} <${email}>`,
      `Subject: ${encWord(`Website message from ${name}`)}`,
      `Message-ID: <${id}>`,
      `Date: ${new Date().toUTCString()}`,
      "MIME-Version: 1.0",
      "Content-Type: text/plain; charset=utf-8",
      "Content-Transfer-Encoding: base64",
      "",
      b64(`Name: ${name}\nEmail: ${email}\nSent from: ${url.origin}\n\n${message}\n`).replace(/.{1,76}/g, "$&\r\n"),
    ].join("\r\n");

    try {
      await env.CONTACT_EMAIL.send(new EmailMessage(FROM, TO, raw));
      return json({ ok: true });
    } catch (err) {
      console.error("contact send failed", err);
      return json({ ok: false, error: "send failed" }, 502);
    }
  },
};
