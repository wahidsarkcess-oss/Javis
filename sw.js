// Keeps the app available offline and receives "Jarvis is calling" notifications.
// AI model files are cached separately by WebLLM and pass straight through.
const SHELL = "jarvis-shell-v11";
const FILES = [
  "./", "./index.html", "./app.css", "./worker.js", "./manifest.webmanifest",
  "./icon-192.png", "./icon-512.png", "./apple-touch-icon.png",
  "./js/app.js", "./js/db.js", "./js/llm.js", "./js/docs.js", "./js/tools.js", "./js/web.js", "./js/voice.js", "./js/push.js",
  "./js/study.js", "./js/ocr.js", "./js/briefing.js",
  "./js/stats.js", "./js/today.js", "./js/exam.js", "./js/drugcalc.js", "./js/backup.js", "./js/onboard.js",
  "./js/packs.js", "./js/lock.js", "./js/writing.js",
  "./js/config.js", "./js/premium.js", "./js/proactive.js",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("jarvis-shell-") && k !== SHELL).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const same = url.origin === self.location.origin;
  if (!same && url.hostname !== "cdn.jsdelivr.net") return;

  // App code: network first so updates arrive, cache when offline.
  if (same) {
    e.respondWith(
      fetch(req).then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(SHELL).then((c) => c.put(req, copy)); }
        return res;
      }).catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || caches.match("./index.html")))
    );
    return;
  }
  // Libraries from the CDN are versioned: cache first.
  e.respondWith(
    caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(SHELL).then((c) => c.put(req, copy)); }
      return res;
    }))
  );
});

// ---------- incoming "calls" ----------
self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data && e.data.text() }; }
  const title = d.title || "Your assistant is calling";
  const line = d.body || "Got a minute? I wanted to check in.";
  e.waitUntil(self.registration.showNotification(title, {
    body: line,
    tag: "jarvis-call",
    renotify: true,
    requireInteraction: d.mode !== "nudge",
    icon: "icon-192.png",
    badge: "icon-192.png",
    data: { url: d.mode === "nudge" ? "./?nudge=1" : "./?call=1&line=" + encodeURIComponent(line) + (d.mode ? "&mode=" + encodeURIComponent(d.mode) : "") },
  }));
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const target = new URL((e.notification.data && e.notification.data.url) || "./", self.registration.scope).href;
  e.waitUntil((async () => {
    const all = await clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of all) {
      if (c.url.startsWith(self.registration.scope)) {
        c.postMessage({ type: "open", url: target });
        return c.focus();
      }
    }
    return clients.openWindow(target);
  })());
});
