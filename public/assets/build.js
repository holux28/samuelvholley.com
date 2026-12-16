// "How this site is built": live commit history from the public GitHub repo, plus this page's real load stats.
(() => {
  const list = document.getElementById("commits");
  const perf = document.getElementById("perf");
  if (!list && !perf) return;

  const ago = (iso) => {
    const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
    const units = [["year", 31536000], ["month", 2592000], ["day", 86400], ["hour", 3600], ["minute", 60]];
    for (const [u, n] of units) if (s >= n) { const v = Math.floor(s / n); return `${v} ${u}${v > 1 ? "s" : ""} ago`; }
    return "just now";
  };
  const line = (...parts) => {
    const li = document.createElement("li");
    parts.forEach(([cls, txt, href]) => {
      const el = document.createElement(href ? "a" : "span");
      if (cls) el.className = cls;
      el.textContent = txt;
      if (href) { el.href = href; el.target = "_blank"; el.rel = "noopener"; }
      li.append(el, document.createTextNode(" "));
    });
    return li;
  };

  if (list) {
    fetch("https://api.github.com/repos/holux28/samuelvholley.com/commits?per_page=5", { headers: { Accept: "application/vnd.github+json" } })
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((commits) => {
        list.replaceChildren(...commits.map((c) => line(
          ["k", c.sha.slice(0, 7), c.html_url],
          ["", String(c.commit.message).split("\n")[0]],
          ["m", "· " + ago(c.commit.author.date)],
        )));
      })
      .catch(() => list.replaceChildren(line(["m", "Commit history is on GitHub →", "https://github.com/holux28/samuelvholley.com/commits/main"])));
  }

  if (perf) {
    addEventListener("load", () => setTimeout(() => {
      const nav = performance.getEntriesByType("navigation")[0];
      const res = performance.getEntriesByType("resource");
      const bytes = [nav, ...res].reduce((t, e) => t + (e && e.transferSize ? e.transferSize : 0), 0);
      const ms = nav ? Math.round(nav.loadEventStart || nav.domContentLoadedEventEnd) : null;
      const out = [];
      if (ms) out.push(line(["g", "✓"], ["", `page loaded in ${ms} ms`]));
      if (bytes) out.push(line(["g", "✓"], ["", `${(bytes / 1024).toFixed(0)} KB transferred, ${res.length + 1} requests`]));
      out.push(line(["g", "✓"], ["", "no framework, no tracking cookies"]));
      perf.replaceChildren(...out);
    }, 0));
  }
})();
