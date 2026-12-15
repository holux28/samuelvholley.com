# samuelvholley.com

Personal resume website for Samuel Holley — field service technician moving into project management, with hands-on AI and automation work.

**Live:** https://samuelvholley.com

## How it works

- `public/` — the site itself: a single hand-written `index.html` (no framework) and the resume PDF exported from a self-hosted [Reactive Resume](https://github.com/reactive-resume/reactive-resume).
- `src/worker.js` — a small [Cloudflare Worker](https://developers.cloudflare.com/workers/) that serves the static files and handles the contact form (`POST /api/contact`), emailing messages through Cloudflare Email Routing with a honeypot and header-injection protection.
- `wrangler.jsonc` — Worker config: static assets, the `send_email` binding and the `samuelvholley.com` custom domains.

## Deploys

Every push to `main` is built and deployed by Cloudflare Workers Builds (connected to this repo), so editing `public/index.html` and pushing is all it takes to update the live site.

Local preview:

```bash
npx wrangler dev        # http://localhost:8787 (contact form emails are saved locally, not sent)
```
