# samuelvholley.com

Personal resume website for Samuel Holley — field service technician delivering IT and hardware solutions, with cloud, networking and AI automation experience.

**Live:** https://samuelvholley.com

## How it works

- `public/` — the site itself: a single hand-written `index.html` (no framework) and the resume PDF exported from a self-hosted [Reactive Resume](https://github.com/reactive-resume/reactive-resume).
- `src/worker.js` — a small [Cloudflare Worker](https://developers.cloudflare.com/workers/) that serves the static files and handles the contact form (`POST /api/contact`), emailing messages through Cloudflare Email Routing with a honeypot and header-injection protection.
- `wrangler.jsonc` — Worker config: static assets, the `send_email` binding and the `samuelvholley.com` custom domains.

## Pages

| Path | What it is |
|---|---|
| `/` | Home: animated blueprint entry lane, six-rung gate controller simulator with a find-the-fault mode, missed-call text-back demo, live "how this site is built" panel |
| `/work/parcs-commissioning/` | Case study: commissioning parking access and revenue control systems |
| `/work/lumexa/` | Case study: AI missed-call text-back pipeline |
| `/resume/` | Full resume as a printable, ATS-friendly web page |
| `/404.html` | "Wrong lane" not-found page |

Shared styles live in `public/assets/site.css`; each interactive piece is a small dependency-free script in `public/assets/` (`lane.js`, `gate-sim.js` (control logic), `relay.js` (its graphics), `pipeline.js`, `build.js`, `form.js`).

## Deploys

Every push to `main` is built and deployed by Cloudflare Workers Builds (connected to this repo), so editing `public/index.html` and pushing is all it takes to update the live site.

Local preview:

```bash
npx wrangler dev        # http://localhost:8787 (contact form emails are saved locally, not sent)
```
