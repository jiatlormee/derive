// Keeps the app itself on the phone so it opens with no signal.
// Your recordings are not kept here; they live in the browser's database.
const V = "derive-10";
const FILES = ["./", "index.html", "app.css", "app.js", "prompts.js", "walk.js", "manifest.webmanifest",
  "maru-400.woff2", "maru-700.woff2", "maru-800.woff2", "kaku-400.woff2", "kaku-700.woff2", "klee-400.woff2", "klee-600.woff2",
  "dot-400.woff2", "mincho-400.woff2", "mincho-700.woff2", "icon-192.png", "icon-512.png", "icon-rec.png", "icon-note.png"];
self.addEventListener("install", e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES.map(f => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys()
  .then(ks => Promise.all(ks.filter(k => k.startsWith("derive-") && k !== V).map(k => caches.delete(k))))
  .then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  // Newest version when online and quick, the kept copy otherwise.
  e.respondWith((async () => {
    const c = await caches.open(V), kept = await c.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request).then(r => { if (r.ok) c.put(e.request.url.split("?")[0], r.clone()); return r; });
    if (!kept) return net;
    e.waitUntil(net.catch(() => {}));
    return kept;
  })());
});
