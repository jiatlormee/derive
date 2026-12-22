"use strict";
const $ = s => document.querySelector(s);
const h = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const p2 = n => String(n).padStart(2, "0");
const dayKey = t => { const d = new Date(t); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; };
const keyDate = k => { const [y, m, d] = k.split("-"); return new Date(+y, m - 1, +d); };
const longDay = k => keyDate(k).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: keyDate(k).getFullYear() === new Date().getFullYear() ? undefined : "numeric" });
const clock = t => new Date(t).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
const mmss = s => `${Math.floor(s / 60)}:${p2(Math.floor(s % 60))}`;
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
/* Colour sets. days: page colour and map ink for each weekday from Sunday (short lists repeat).
   main: record button and pins. deep: solid buttons. stripes: the band across the top. */
const SETS = {
  orange: { name: "Sebunbun", ink: "#43291c", main: "#f0701f", deep: "#b94a0b", stripes: ["#f58a2e", "#e8463a", "#1f9a62"], days: [["#fff0d9", "#ee9640"], ["#e3f4e4", "#45a673"], ["#ffe7df", "#e8785f"]] },
  green: { name: "Famimi", ink: "#173c3a", main: "#14a35f", deep: "#0b7a46", stripes: ["#1ba763", "#ffffff", "#32aede"], days: [["#def5e6", "#45b07b"], ["#e0f3fc", "#4eaad3"], ["#f3f9dc", "#9ab64a"]] },
  milk: { name: "Lawsan", ink: "#24395c", main: "#ec6f98", deep: "#c03c69", stripes: ["#4a94dc", "#ffffff", "#f38fb0"], days: [["#e3f0fd", "#5f9fdc"], ["#fee8ef", "#e688a6"], ["#fffaec", "#d3ae62"]] },
  soda: { name: "Melon soda", ink: "#3b2b2b", main: "#e2495d", deep: "#bd3248", stripes: ["#6fcb7e", "#fff5d6", "#e2495d"], days: [["#dcf6dc", "#58b86c"], ["#fff4d2", "#dcae42"], ["#ffe3e3", "#dd7780"]] },
  scrap: { name: "Seven days", ink: "#40293c", main: "#ee5d47", deep: "#c9412d", stripes: null, days: [["#ffdfe0", "#d9828c"], ["#d6f2dd", "#58aa80"], ["#ffefb0", "#dba02f"], ["#d3eefb", "#559fc6"], ["#e9dffc", "#9a80cf"], ["#e9f4b9", "#8fa93a"], ["#ffe0bd", "#dd8d4a"]] }
};
/* Fonts. All are kept with the app, so they work offline. */
const FONTS = { maru: ["Maru", "Rounded"], kaku: ["Kaku", "Clean"], klee: ["Klee", "Pencil"], dot: ["Dot", "Receipt"], mincho: ["Mincho", "Bookish"] };
const font = () => FONTS[conf.font] ? conf.font : "maru";
const set = () => SETS[conf.set] || SETS.orange;
const hue = k => { const d = set().days; return d[(d.length === 7 ? keyDate(k).getDay() : Math.round(Date.UTC(keyDate(k).getFullYear(), keyDate(k).getMonth(), keyDate(k).getDate()) / 864e5)) % d.length]; };
const awning = s => s.stripes ? `linear-gradient(${s.stripes.map((c, i) => `${c} ${i * 33.4}% ${(i + 1) * 33.3}%`).join()})` : "none";
function dress() {
  const s = set(), r = document.documentElement.style; r.setProperty("--ink", s.ink); r.setProperty("--tom", s.main); r.setProperty("--deep", s.deep);
  r.setProperty("--font", FONTS[font()][0]); r.setProperty("--awn", awning(s)); r.setProperty("--awh", s.stripes ? "24px" : "0px");
  $("meta[name=theme-color]").content = s.stripes?.[0] || hue(dayKey(Date.now()))[0];
}
const coords = t => `${t.lat.toFixed(5)}, ${t.lng.toFixed(5)}`;
const mapLink = t => `https://www.google.com/maps/search/?api=1&query=${t.lat.toFixed(6)},${t.lng.toFixed(6)}`;

/* ---------- storage: everything stays in this phone's browser ---------- */
let db;
const STORES = { traces: "id", media: "id", days: "date", chunks: "n", kv: "k" };
const openDB = () => new Promise((ok, no) => {
  const r = indexedDB.open("derive", 1);
  r.onupgradeneeded = () => { for (const s in STORES) r.result.createObjectStore(s, { keyPath: STORES[s] }); };
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
const run = (store, mode, fn) => new Promise((ok, no) => {
  const tx = db.transaction(store, mode), r = fn(tx.objectStore(store));
  tx.oncomplete = () => ok(r?.result); tx.onerror = tx.onabort = () => no(tx.error);
});
const put = (s, v) => run(s, "readwrite", o => o.put(v));
const get = (s, k) => run(s, "readonly", o => o.get(k));
const all = s => run(s, "readonly", o => o.getAll());
const del = (s, k) => run(s, "readwrite", o => o.delete(k));

const traces = new Map(), days = new Map();
let conf = { geo: true, lookup: true, voice: false, set: "orange", font: "maru" };
const sorted = () => [...traces.values()].sort((a, b) => b.t - a.t);
const saveTrace = t => traces.has(t.id) ? put("traces", t).catch(full) : null;
const full = e => { toast(e?.name === "QuotaExceededError" ? "Phone storage is full. Export, then delete some traces." : "That didn't save. Try again."); throw e; };
const dayOf = k => { if (!days.has(k)) days.set(k, { date: k, title: "", journal: "", shift: 0 }); return days.get(k); };
const saveDay = d => put("days", d);
const promptFor = k => {
  const n = Math.round(Date.UTC(...k.split("-").map((v, i) => i === 1 ? v - 1 : +v)) / 864e5);
  return PROMPTS[(n * 17 + (days.get(k)?.shift || 0)) % PROMPTS.length];
};
const urls = new Map();
async function urlFor(id) {
  if (!id) return null;
  if (!urls.has(id)) { const m = await get("media", id); if (!m) return null; if (!urls.has(id)) urls.set(id, URL.createObjectURL(m.blob)); }
  return urls.get(id);
}
const dropUrl = id => { for (const k of [...urls.keys()]) if (k.split("|")[0] === id) { URL.revokeObjectURL(urls.get(k)); urls.delete(k); } };
async function mapUrl(id, P, k, num) {
  const key = `${id}|${conf.set}`; if (urls.has(key)) return urls.get(key);
  const b = await blobOf(id); if (!b) return null; const u = URL.createObjectURL(await paint(b, P, k, num)); urls.set(key, u); return u;
}
const putMedia = async (blob, id = uid()) => { await put("media", { id, blob }).catch(full); dropUrl(id); return id; };

/* Canvas to JPEG at once. toBlob waits for an idle moment, which a moving page may not give for a second. */
const jpeg = (c, q) => { const b = atob(c.toDataURL("image/jpeg", q).split(",")[1]), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new Blob([u], { type: "image/jpeg" }); };

/* ---------- location ---------- */
let fix = null, watch = null, geoState = "off", placeNow = "";
const near = (a, b) => { const k = 111320, x = (a.lng - b.lng) * k * Math.cos(a.lat * Math.PI / 180), y = (a.lat - b.lat) * k; return Math.hypot(x, y); };
const setFix = p => { fix = { lat: p.coords.latitude, lng: p.coords.longitude, acc: Math.round(p.coords.accuracy), t: Date.now() }; geoState = "on"; drawWhere(); };
const geoFail = e => { if (e.code === 1) { geoState = "denied"; stopWatch(); } else if (!fix) geoState = "searching"; drawWhere(); };
function startWatch() {
  if (!conf.geo || !navigator.geolocation || watch !== null) return;
  if (geoState !== "on") geoState = "searching";
  watch = navigator.geolocation.watchPosition(setFix, geoFail, { enableHighAccuracy: true, maximumAge: 10000, timeout: 30000 });
  drawWhere();
}
const stopWatch = () => { if (watch !== null) navigator.geolocation.clearWatch(watch); watch = null; };
const getFix = () => new Promise(ok => {
  if (!conf.geo || !navigator.geolocation) return ok(null);
  if (fix && Date.now() - fix.t < 45000 && fix.acc < 150) return ok(fix);
  navigator.geolocation.getCurrentPosition(p => { setFix(p); ok(fix); }, e => { geoFail(e); ok(null); }, { enableHighAccuracy: true, maximumAge: 20000, timeout: 25000 });
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) { if (!live) stopWatch(); flush(); }
  else { if (geoState !== "off" && geoState !== "denied") startWatch(); if (live) keepAwake(); if (tab === "today" && !over && !document.activeElement?.matches("textarea,input")) draw(); }
});
async function pin(t, got) {
  const f = await (got || getFix());
  if (!f || !traces.has(t.id)) return;
  if (t.map) { del("media", t.map); dropUrl(t.map); }
  Object.assign(t, { lat: f.lat, lng: f.lng, acc: f.acc, place: "", area: "", map: null });
  await saveTrace(t); passStop(t); refresh(t.id); enrich();
}

/* Place names and map pictures, filled in whenever there is signal. */
let busy = false, lastAsk = 0;
async function enrich() {
  if (busy || !conf.lookup || !navigator.onLine) return;
  busy = true;
  try {
    for (const t of sorted()) {
      if (t.lat == null || (t.map && t.place)) continue;
      let changed = false;
      if (!t.place) {
        const twin = sorted().find(o => o !== t && o.place && o.auto && o.lat != null && near(o, t) < 40);
        if (twin) { t.place = twin.auto; t.area = twin.area; t.auto = twin.auto; changed = true; }
        else {
          const wait = lastAsk + 1200 - Date.now(); if (wait > 0) await new Promise(r => setTimeout(r, wait));
          lastAsk = Date.now();
          const at = [t.lat, t.lng];
          const j = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&lat=${t.lat}&lon=${t.lng}&accept-language=${encodeURIComponent(navigator.language || "en")}`, { signal: AbortSignal.timeout(12000) }).then(r => { if (!r.ok) throw 0; return r.json(); }).catch(() => null);
          if (j && at[0] === t.lat && at[1] === t.lng) {
            const a = j.address || {};
            t.auto = j.name || a.road || a.pedestrian || a.neighbourhood || a.suburb || a.village || a.town || a.city || coords(t);
            t.place = t.auto;
            t.area = [a.neighbourhood || a.suburb || a.quarter || a.village || a.town, a.city || a.county || a.state, a.country].filter((v, i, l) => v && v !== t.place && l.indexOf(v) === i).slice(0, 2).join(", ");
            changed = true;
          }
        }
      }
      if (!t.map) { const b = await drawMap(960, 600, [t]).catch(() => null); if (b && traces.has(t.id)) { t.map = await putMedia(b.blob); changed = true; } }
      if (changed && traces.has(t.id)) { await saveTrace(t); refresh(t.id); }
    }
  } finally { busy = false; }
}
addEventListener("online", enrich);

/* Map picture: OpenStreetMap tiles printed in one blue ink, with the drift in red. */
async function drawMap(W, H, pts) {
  const S = 1.5, w = W / S, hh = H / S;
  const X = (l, z) => (l + 180) / 360 * 256 * 2 ** z;
  const Y = (l, z) => { const s = Math.sin(l * Math.PI / 180); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 256 * 2 ** z; };
  const la = pts.map(p => p.lat), ln = pts.map(p => p.lng);
  let z = 17;
  const span = z => [X(Math.max(...ln), z) - X(Math.min(...ln), z), Y(Math.min(...la), z) - Y(Math.max(...la), z)];
  while (z > 2 && (span(z)[0] > w * .74 || span(z)[1] > hh * .66)) z--;
  const x0 = (X(Math.max(...ln), z) + X(Math.min(...ln), z)) / 2 - w / 2, y0 = (Y(Math.max(...la), z) + Y(Math.min(...la), z)) / 2 - hh / 2;
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d", { willReadFrequently: true }); g.scale(S, S);
  g.fillStyle = "#f2efe9"; g.fillRect(0, 0, w, hh);
  const n = 2 ** z, jobs = [];
  for (let i = Math.floor(x0 / 256); i * 256 < x0 + w; i++) for (let j = Math.floor(y0 / 256); j * 256 < y0 + hh; j++) {
    if (j < 0 || j >= n) continue;
    jobs.push(new Promise((ok, no) => {
      const im = new Image(); im.crossOrigin = "anonymous";
      im.onload = () => { g.drawImage(im, i * 256 - x0, j * 256 - y0, 256.3, 256.3); ok(); };
      im.onerror = no;
      im.src = `https://tile.openstreetmap.org/${z}/${((i % n) + n) % n}/${j}.png`;
    }));
  }
  await Promise.race([Promise.all(jobs), new Promise((_, no) => setTimeout(no, 12000))]); // weak signal: try again later
  const P = pts.map(p => [X(p.lng, z) - x0, Y(p.lat, z) - y0]);
  return { blob: jpeg(c, .86), P };
}
/* Prints a stored map in the current colour set. The store keeps it plain, so changing sets needs no signal. */
const MID = [[320, 200]];
async function paint(blob, P, k, num) {
  const S = 1.5, im = await createImageBitmap(blob), W = im.width, H = im.height, w = W / S, hh = H / S, main = set().main, ink = hue(k)[1];
  const c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(im, 0, 0); im.close();
  const I3 = [1, 3, 5].map(i => parseInt(ink.slice(i, i + 2), 16)), d = g.getImageData(0, 0, W, H), a = d.data;
  for (let i = 0; i < a.length; i += 4) {
    let v = ((a[i] * .3 + a[i + 1] * .59 + a[i + 2] * .11) / 255 - .42) / .54;
    v = v < 0 ? 0 : v > 1 ? 1 : v; v = .22 + .78 * v * v; for (let q = 0; q < 3; q++) a[i + q] = I3[q] + (255 - I3[q]) * v;
  }
  g.putImageData(d, 0, 0); g.scale(S, S); g.lineCap = "round"; g.lineJoin = "round"; g.strokeStyle = g.fillStyle = main;
  for (let i = 1; i < P.length; i++) {
    const [ax, ay] = P[i - 1], [bx, by] = P[i], L = Math.hypot(bx - ax, by - ay); if (L < 26) continue;
    const bend = (i % 2 ? 1 : -1) * .2, cx = (ax + bx) / 2 - (by - ay) * bend, cy = (ay + by) / 2 + (bx - ax) * bend;
    const an = Math.atan2(by - cy, bx - cx), ex = bx - Math.cos(an) * 13, ey = by - Math.sin(an) * 13;
    g.lineWidth = 5; g.beginPath(); g.moveTo(ax, ay); g.quadraticCurveTo(cx, cy, ex, ey); g.stroke();
    g.beginPath(); g.moveTo(ex + Math.cos(an) * 6, ey + Math.sin(an) * 6);
    for (const s of [2.45, -2.45]) g.lineTo(ex + Math.cos(an + s) * 15, ey + Math.sin(an + s) * 15); g.closePath(); g.fill();
  }
  for (const [x, y] of P) { g.beginPath(); g.arc(x, y, num && P[0][0] !== x ? 12 : P.length > 1 ? 7 : 11, 0, 7); g.fillStyle = main; g.fill(); g.lineWidth = 3; g.strokeStyle = "#fff"; g.stroke(); }
  if (num) { g.fillStyle = "#fff"; g.font = `800 14px ${FONTS[font()][0]}, sans-serif`; g.textAlign = "center"; P.slice(1).forEach(([x, y], i) => g.fillText(i + 1, x, y + 5)); g.textAlign = "start"; }
  g.font = "10px sans-serif"; const m = "© OpenStreetMap contributors", mw = g.measureText(m).width;
  g.fillStyle = "#ffffffdd"; g.fillRect(w - mw - 32, hh - 23, mw + 10, 15); g.fillStyle = set().ink; g.fillText(m, w - mw - 27, hh - 12);
  return jpeg(c, .86);
}
async function dayMap(k, list) {
  const pts = list.filter(t => t.lat != null).sort((a, b) => a.t - b.t); if (!pts.length) return null;
  const sig = pts.map(p => p.lat.toFixed(5) + p.lng.toFixed(5)).join(), id = "day-" + k, d = dayOf(k);
  const show = () => d.sig ? mapUrl(id, d.P, k) : null;
  if (d.sig === sig || !conf.lookup || !navigator.onLine) return show();
  const b = await drawMap(960, 600, pts).catch(() => null); if (!b) return show();
  await putMedia(b.blob, id); d.sig = sig; d.P = b.P; await saveDay(d); return show();
}

/* ---------- capture ---------- */
async function addTrace(kind, media, more = {}) {
  const { place = true, got, ...rest } = more;
  const t = { id: uid(), t: Date.now(), kind, media, name: "", note: "", star: false, sent: false, ...rest };
  await put("traces", t).catch(full); traces.set(t.id, t);
  if (place) pin(t, got);
  navigator.storage?.persist?.();
  return t;
}
async function thumb(file) {
  const video = file.type.startsWith("video/");
  let src, w, hh, u;
  try {
    if (video) {
      u = URL.createObjectURL(file); src = document.createElement("video"); src.muted = true; src.playsInline = true; src.preload = "auto"; src.src = u;
      await new Promise((ok, no) => { src.onloadeddata = ok; src.onerror = no; setTimeout(no, 6000); });
      src.currentTime = Math.min(.2, (src.duration || 1) / 2); await new Promise(ok => { src.onseeked = ok; setTimeout(ok, 1500); });
      w = src.videoWidth; hh = src.videoHeight;
    } else { src = await createImageBitmap(file); w = src.width; hh = src.height; }
    const s = Math.min(1, 720 / Math.max(w, hh)), c = document.createElement("canvas"); c.width = Math.round(w * s); c.height = Math.round(hh * s);
    c.getContext("2d").drawImage(src, 0, 0, c.width, c.height);
    return jpeg(c, .82);
  } catch { return null; } finally { src?.close?.(); if (u) URL.revokeObjectURL(u); }
}
const kindOf = f => f.type.startsWith("image/") ? "photo" : f.type.startsWith("video/") ? "video" : f.type.startsWith("audio/") ? "sound" : null;
async function mediaOf(f) {
  const type = kindOf(f); if (!type) return null;
  const m = { type, id: await putMedia(f), mime: f.type };
  if (type === "sound") { const s = await listen(f); m.dur = s.dur; m.peaks = s.peaks; }
  else { const b = await thumb(f); if (b) m.thumb = await putMedia(b); }
  return m;
}
async function listen(blob) {
  try {
    const ac = new OfflineAudioContext(1, 1, 44100), b = await ac.decodeAudioData(await blob.arrayBuffer()), ch = b.getChannelData(0), n = 60, st = Math.floor(ch.length / n), out = [];
    for (let i = 0; i < n; i++) { let m = 0; for (let j = i * st; j < (i + 1) * st; j += 16) m = Math.max(m, Math.abs(ch[j])); out.push(+m.toFixed(3)); }
    return { dur: b.duration, peaks: out };
  } catch { return { dur: 0, peaks: [] }; }
}
let addTo = null; // when a file goes into an open trace instead of a new one
async function take(files, fresh) {
  files = [...files]; if (!files.length) return;
  const into = addTo && traces.get(addTo); addTo = null;
  const got = fresh && !into ? getFix() : null;
  let last, n = 0;
  toast(files.length > 1 ? "Adding…" : "Saving…", null, null, 60000);
  for (const f of files) {
    const m = await mediaOf(f); if (!m) continue; n++;
    if (into) { into.media.push(m); into.sent = false; await saveTrace(into); last = into; }
    else last = await addTrace(m.type, [m], fresh ? { got } : { t: f.lastModified || Date.now(), place: false });
  }
  draw(); if (into) return openTrace(into.id, true), toast("Added");
  if (!last) return toast("That file type can't be added.");
  toast(n > 1 ? `Added ${n}` : "Kept", "Add a note", () => openTrace(last.id));
}

/* ---------- recording ---------- */
let live = null, lock = null;
const keepAwake = async () => { try { lock = await navigator.wakeLock?.request("screen"); } catch {} };
async function record(into) {
  if (live) return; live = { starting: true };
  let stream;
  try {
    const v = conf.voice; // off by default: raw, unprocessed sound suits places better than speech cleaning
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: v, noiseSuppression: v, autoGainControl: v, channelCount: { ideal: 2 }, sampleRate: { ideal: 48000 } } });
  } catch (e) {
    live = null;
    return toast(e.name === "NotFoundError" ? "No microphone found." : "The microphone is blocked. Allow it in this site's settings, then try again.", null, null, 8000);
  }
  const mime = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"].find(m => MediaRecorder.isTypeSupported(m)) || "";
  const mr = new MediaRecorder(stream, { mimeType: mime || undefined, audioBitsPerSecond: 192000 });
  const L = live = { mr, stream, into, t: Date.now(), peaks: [], parts: [], got: into ? null : getFix(), n: 0 };
  await run("chunks", "readwrite", o => o.clear());
  await put("kv", { k: "live", t: L.t, mime: mr.mimeType, into: into || null });
  // Each few seconds goes to storage at once, so a crash or flat battery loses almost nothing.
  mr.ondataavailable = e => { if (e.data.size) { L.parts.push(e.data); put("chunks", { n: L.n++, b: e.data }).catch(() => {}); } };
  stream.getAudioTracks()[0].onended = () => finish(true);
  mr.start(3000); L.t0 = performance.now(); keepAwake(); if (conf.geo) startWatch();
  openOver("rec");
  const ac = L.ac = new AudioContext(), an = ac.createAnalyser(); an.fftSize = 2048; ac.createMediaStreamSource(stream).connect(an);
  addEventListener("pointerdown", () => ac.state === "suspended" && ac.resume(), { once: true });
  const buf = new Float32Array(an.fftSize);
  L.tick = setInterval(() => {
    an.getFloatTimeDomainData(buf); let m = 0; for (const x of buf) m = Math.max(m, Math.abs(x)); L.peaks.push(+m.toFixed(3));
    const el = $("#rt"); if (el) el.textContent = mmss((performance.now() - L.t0) / 1000);
    const c = $("#rw"); if (!c) return;
    const r = devicePixelRatio, w = c.width = c.clientWidth * r, H = c.height = c.clientHeight * r, g = c.getContext("2d"), st = 7 * r, n = Math.floor(w / st), sl = L.peaks.slice(-n);
    g.fillStyle = getComputedStyle(c).color; sl.forEach((p, i) => { const hh = Math.max(3 * r, Math.pow(p, .55) * H * .94); g.beginPath(); g.roundRect(w - (sl.length - i) * st, (H - hh) / 2, 4.5 * r, hh, 3 * r); g.fill(); });
  }, 90);
}
const squash = (p, n = 60) => p.length <= n ? p : Array.from({ length: n }, (_, i) => Math.max(...p.slice(Math.floor(i * p.length / n), Math.max(Math.floor(i * p.length / n) + 1, Math.floor((i + 1) * p.length / n)))));
async function finish(keep) {
  const L = live; if (!L?.mr || L.ending) return; L.ending = true;
  const dur = (performance.now() - L.t0) / 1000, note = $("#rn")?.value.trim() || "";
  if (L.mr.state !== "inactive") await new Promise(ok => { L.mr.onstop = ok; L.mr.stop(); });
  clearInterval(L.tick); L.stream.getTracks().forEach(t => t.stop()); L.ac?.close(); lock?.release?.().catch(() => {}); lock = null;
  if (keep && L.parts.length) await keepSound(new Blob(L.parts, { type: L.mr.mimeType }), dur, squash(L.peaks), L, note);
  live = null;
  await run("chunks", "readwrite", o => o.clear()); await del("kv", "live");
  closeOver(); draw();
  if (!keep) return toast("Recording thrown away.");
  const id = L.saved; if (!id) return toast("Nothing was recorded.");
  L.into ? openTrace(id) : toast(`Kept ${mmss(dur)} of sound`, note ? "Open" : "Add a note", () => openTrace(id));
}
async function keepSound(blob, dur, peaks, L, note) {
  if (!Math.max(0, ...peaks) && blob.size < 3e7) { const s = await listen(blob); if (s.peaks.length) peaks = s.peaks; if (!dur) dur = s.dur; }
  const m = { type: "sound", id: await putMedia(blob), mime: blob.type, dur, peaks }, into = L.into && traces.get(L.into);
  if (into) { into.media.push(m); if (note) into.note = [into.note, note].filter(Boolean).join("\n"); into.sent = false; await saveTrace(into); L.saved = into.id; }
  else L.saved = (await addTrace("sound", [m], { t: L.t, note, got: L.got, place: !!L.got })).id;
}
async function recover() {
  const k = await get("kv", "live"); if (!k) return;
  const parts = (await all("chunks")).sort((a, b) => a.n - b.n).map(c => c.b);
  if (parts.length) { const L = { t: k.t, into: k.into }; await keepSound(new Blob(parts, { type: k.mime }), 0, [], L, ""); toast("Saved a recording that was cut short.", "Open", () => openTrace(L.saved), 8000); }
  await run("chunks", "readwrite", o => o.clear()); await del("kv", "live");
}

/* ---------- screens ---------- */
let tab = "today", over = null, query = "", filter = "all";
const KIND = { sound: "Sound", photo: "Photo", video: "Video", note: "Note" };
const I = {
  save: '<svg viewBox="0 0 24 24"><path d="M12 15V4M8 8l4-4 4 4M5 13v7h14v-7"/></svg>',
  drop: '<svg viewBox="0 0 24 24"><path d="M12 3a9 9 0 1 0 0 18c1.600 0 2.200-1 1.700-2.300-.6-1.600.4-2.700 2-2.700H18a3 3 0 0 0 3-3.200C20.700 7 17 3 12 3z"/><path d="M7.500 12h.01M9.500 7.800h.01M14.500 7.600h.01" stroke-width="3"/></svg>',
  gear: '<svg viewBox="0 0 24 24"><path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/></svg>',
  back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
  star: '<svg viewBox="0 0 24 24"><path d="M12 4l2.500 5.300 5.700.7-4.200 4 1.100 5.700L12 16.900l-5.100 2.800L8 14 3.800 10l5.700-.7z"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M8 5l11 7-11 7z"/></svg>', pause: '<svg viewBox="0 0 24 24"><path d="M8 6v12M16 6v12" stroke-width="4"/></svg>'
};
const bars = (p, n = 60) => `<span class="bars">${(p?.length ? squash(p, n) : Array(n).fill(.05)).map((v, _, l) => `<i style="height:${Math.max(4, Math.round(Math.pow(v / Math.max(.05, ...l), .7) * 100))}%"></i>`).join("")}</span>`;
const title = t => t.name || t.place || (t.lat != null ? coords(t) : KIND[t.kind]);
const pic = t => t.media.find(m => m.thumb);
function cover(t) {
  const p = pic(t), s = t.media.find(m => m.type === "sound");
  return `<span class="cover">${t.map ? `<img data-map="${t.map}" data-k="${dayKey(t.t)}" alt="Map">` : p ? `<img data-src="${p.thumb}" alt="">` : `<span class="ph">${t.lat != null ? h(coords(t)).replace(", ", "<br>") : "No location"}</span>`}
    ${t.map && p ? `<img class="inset" data-src="${p.thumb}" alt="">` : !p && s ? `<span class="wave">${bars(s.peaks, 28)}</span>` : !p && t.note ? `<span class="words">${h(t.note.slice(0, 140))}</span>` : ""}
    ${t.star ? I.star.replace("<svg", '<svg class="star" role="img" aria-label="Starred"') : ""}</span>`;
}
const card = t => { const s = t.media.find(m => m.type === "sound"); return `<button class="trace" data-act="open" data-id="${t.id}">${cover(t)}<strong>${h(title(t))}</strong><span class="soft">${clock(t.t)} · ${KIND[t.kind]}${s?.dur ? " " + mmss(s.dur) : ""}</span></button>`; };
const waves = () => { const s = set().stripes || [set().main, "#ffffff", hue(dayKey(Date.now()))[1]]; return `<div class="sea" aria-hidden="true">${[2, 1, 0].map(i => `<i style="--c:${s[i]};--h:${27 + i * 11}px"></i>`).join("")}</div>`; };
const banner = inner => `<header class="top${tab === "today" ? " home" : ""}">${tab === "today" ? waves() : ""}<div class="wrap"><div class="tabs"><button data-act="tab" data-tab="today" ${tab === "today" ? 'aria-current="page"' : ""}>Today</button><button data-act="tab" data-tab="memories" ${tab === "memories" ? 'aria-current="page"' : ""}>Memories</button><span class="gap"></span><button class="ic" data-act="colours" aria-label="Font and colours">${I.drop}</button><button class="ic" data-act="export" aria-label="Save to Drive or export">${I.save}</button><button class="ic" data-act="settings" aria-label="Settings">${I.gear}</button></div>${inner}</div></header>`;

function draw() {
  flush(); document.body.style.setProperty("--day", hue(dayKey(Date.now()))[0]);
  const y = scrollY; tab === "today" ? drawToday() : drawMemories(); fill($("#view")); scrollTo(0, y);
}
function drawToday() {
  const k = dayKey(Date.now()), d = dayOf(k), list = sorted().filter(t => dayKey(t.t) === k);
  $("#view").innerHTML = banner(`
    <div class="prompt"><p class="date">${h(longDay(k))}</p><h1>${h(promptFor(k))}</h1></div>
    <svg class="drift" viewBox="0 0 350 84" aria-hidden="true"><circle cx="10" cy="60" r="6" style="fill:var(--tom)" stroke="none"/><path d="M24 62C62 74 84 18 118 24S132 74 104 60 142 10 186 34 232 78 262 56 292 26 312 30" stroke-width="4" stroke-dasharray="1 10"/><path d="M320 20l18 20M339 19l-19 22" stroke-width="5"/></svg>
    <div class="row"><button class="pill" data-act="another">Another one</button></div>
    <div class="where" id="where"></div>${walkCard(k)}`) +
    `<div class="wrap"><div class="journal"><div class="jh"><label for="j-${k}">Journal</label>${okTag("d" + k, d.journal)}</div><textarea id="j-${k}" data-day="${k}" rows="1" placeholder="Where did it take you?">${h(d.journal)}</textarea></div>${[...days.values()].some(x => x.journal && x.date !== k) ? `<button class="past" data-act="pastj">Past journal entries</button>` : ""}
    ${list.length ? `<h2 style="padding-top:16px">${plural(list.length, "trace")} today</h2><div class="traces">${list.map(card).join("")}</div>`
      : `<div class="empty"><h2>Nothing kept yet</h2><p class="soft">Hit the red button to record. Each sound, photo and note is pinned to where you are.</p></div>`}<p class="fine"><button data-act="privacy">Privacy: what stays on your phone</button></p></div>`;
  drawWhere();
}
function drawWhere() {
  const el = $("#rp") || $("#where"); if (!el) return;
  const near1 = fix && sorted().find(t => t.auto && t.lat != null && near(t, fix) < 60);
  const s = !conf.geo ? "Location is off in settings" : !navigator.geolocation ? "This browser has no location" : geoState === "denied" ? "Location is blocked. Allow it in this site's settings." : fix ? `${near1 ? "Near " + near1.auto : fix.lat.toFixed(4) + ", " + fix.lng.toFixed(4)} · within ${fix.acc} m` : geoState === "searching" ? "Finding you…" : "";
  if (el.id === "rp") return el.textContent = s || "Recording";
  el.innerHTML = s ? `<b></b><span>${h(s)}</span>` : `<b></b><button data-act="geo">Turn on location</button>`;
}
const text = t => [t.name, t.place, t.area, t.note, KIND[t.kind], days.get(dayKey(t.t))?.title].join(" ").toLowerCase();
function drawMemories() {
  const tags = [...new Set(sorted().flatMap(t => t.note.match(/#[\p{L}\p{N}_-]+/gu) || []).map(s => s.toLowerCase()))].slice(0, 20);
  const F = [["all", "All"], ["sound", "Sounds"], ["photo", "Photos"], ["video", "Videos"], ["note", "Notes"], ["journal", "Journal"], ["star", "Starred"], ...tags.map(t => [t, t])];
  $("#view").innerHTML = banner("") + `<div class="wrap"><div class="find"><label for="q">Search</label><input id="q" type="search" placeholder="A place, a word, a #tag" value="${h(query)}"><div class="row">${F.map(([k, n]) => `<button class="pill ${filter === k ? "on" : ""}" data-act="filter" data-f="${h(k)}" aria-pressed="${filter === k}">${h(n)}</button>`).join("")}</div></div><div class="jh"><span class="soft" id="howmany"></span><button class="sort" data-act="sort">${conf.sort === "old" ? "Oldest first" : "Newest first"} ⇅</button></div><div id="days"></div></div>`;
  drawDays();
}
function drawDays() {
  const old = conf.sort === "old", q = query.trim().toLowerCase(); if (filter === "journal") return drawJournals(q, old);
  const plain = !q && filter === "all";
  const hit = sorted().filter(t => (!q || text(t).includes(q)) && (filter === "all" || (filter === "star" ? t.star : filter[0] === "#" ? t.note.toLowerCase().split(/[\s,.;!?]+/).includes(filter) : filter === "note" ? t.kind === "note" : t.media.some(m => m.type === filter))));
  const by = new Map(); for (const t of hit) { const k = dayKey(t.t); by.set(k, [...(by.get(k) || []), t]); }
  if (plain) for (const d of days.values()) if (d.journal && !by.has(d.date)) by.set(d.date, []);
  const ks = [...by.keys()].sort(); if (old) by.forEach(l => l.reverse()); else ks.reverse();
  $("#howmany").textContent = ks.length ? plural(ks.length, "day") : "";
  $("#days").innerHTML = ks.map(k => { const d = dayOf(k), l = by.get(k), geo = l.some(t => t.lat != null); return `<section class="day" data-k="${k}" style="--day:${hue(k)[0]}">${plain && geo ? `<span class="daymap" data-daymap="${k}"></span>` : ""}
    <div class="dayhead"><textarea rows="1" id="n-${k}" data-dayname="${k}" placeholder="${h(longDay(k))}" aria-label="Name this day">${h(d.title)}</textarea><p class="soft">${d.title ? h(longDay(k)) + " · " : ""}${plural(l.length, "trace")}</p>${d.walk ? `<button class="pill" data-act="walk" data-k="${k}">Walk: ${h(d.walk.title)}</button>` : ""}${d.journal && plain ? `<q>${h(d.journal)}</q>` : ""}</div>
    <div class="traces">${l.map(card).join("")}</div></section>`; }).join("") || `<div class="empty"><h2>${traces.size ? "Nothing matches" : "No memories yet"}</h2><p class="soft">${traces.size ? "Try another word or filter." : "Everything you keep collects here, one map per day."}</p></div>`;
  fill($("#days"));
  const io = new IntersectionObserver(es => es.forEach(async e => { if (!e.isIntersecting) return; io.unobserve(e.target); const k = e.target.dataset.daymap, u = await dayMap(k, sorted().filter(t => dayKey(t.t) === k)); if (u) e.target.innerHTML = `<img src="${u}" alt="Map of the day's drift">`; else e.target.hidden = true; }), { rootMargin: "300px" });
  document.querySelectorAll("[data-daymap]").forEach(e => io.observe(e));
}
function drawJournals(q, old) {
  const l = [...days.values()].filter(d => d.journal.trim() && (!q || (d.journal + " " + d.title + " " + longDay(d.date)).toLowerCase().includes(q))).sort((a, b) => a.date < b.date ? -1 : 1); if (!old) l.reverse();
  $("#howmany").textContent = l.length ? plural(l.length, "journal day") : "";
  $("#days").innerHTML = l.map(d => `<section class="day" style="--day:${hue(d.date)[0]}"><div class="jh"><h2>${h(longDay(d.date))}</h2>${okTag("d" + d.date, 1)}</div>${d.title ? `<p class="soft">${h(d.title)}</p>` : ""}<div class="journal"><textarea id="j-${d.date}" data-day="${d.date}" rows="2" aria-label="Journal for ${h(longDay(d.date))}">${h(d.journal)}</textarea></div></section>`).join("") || `<div class="empty"><h2>${q ? "Nothing matches" : "No journal entries yet"}</h2><p class="soft">${q ? "Try another word." : "Write a line on the Today page and it shows up here."}</p></div>`;
}
const fillIO = new IntersectionObserver(es => es.forEach(async e => { if (!e.isIntersecting) return; fillIO.unobserve(e.target); const s = e.target.dataset, u = s.map ? await mapUrl(s.map, MID, s.k) : await urlFor(s.src); if (u) e.target.src = u; }), { rootMargin: "400px" });
const fill = root => root.querySelectorAll("[data-src],[data-map]").forEach(e => fillIO.observe(e));
const typing = () => document.activeElement?.matches("textarea,input[type=text],input[type=search]");
function refresh(id) {
  if (over?.type === "trace" && over.id === id) { if (!typing()) openTrace(id, true); else { const b = $(".big"); if (b) { b.innerHTML = bigCover(traces.get(id)); fill(b); } } }
  if (!typing()) draw();
  else document.querySelectorAll(`#view .trace[data-id="${id}"]`).forEach(e => { e.outerHTML = card(traces.get(id)); fill($("#view")); });
}

/* overlays; the phone's back gesture closes them */
function openOver(type, html, o = {}) {
  stopSound(); const was = over; over = { type, ...o }; const el = $("#over"); el.className = type === "rec" ? "live" : ""; el.hidden = false; el.style.setProperty("--day", hue(dayKey(o.id ? traces.get(o.id).t : Date.now()))[0]);
  document.body.style.overflow = "hidden";
  if (!was) history.pushState({ over: 1 }, "");
  el.innerHTML = type === "rec" ? `<div class="recv"><p id="rp" style="font-weight:600"></p><time id="rt">0:00</time><canvas id="rw" aria-hidden="true"></canvas><input id="rn" type="text" placeholder="Jot a note while it runs" aria-label="Note" autocomplete="off"><div class="ctl"><button class="drop" data-act="drop">Discard</button><button class="stop" data-act="stop">Stop and keep</button></div></div>` : html;
  if (type === "rec") drawWhere();
  if (!was || was.type !== type || was.id !== over.id) el.scrollTop = 0;
  fill(el);
}
const closeOver = () => { if (over) history.back(); };
let back = null;
addEventListener("popstate", () => {
  if (live?.mr && !live.ending) { history.pushState({ over: 1 }, ""); return toast("Still recording. Stop it first."); }
  stopSound(); flush(); over = null; $("#over").hidden = true; $("#over").innerHTML = ""; document.body.style.overflow = ""; draw(); back?.(); back = null;
});
const head = (r = "") => `<div class="head"><button data-act="close" aria-label="Back">${I.back}</button><span class="gap"></span>${r}</div>`;
const bigCover = t => t.map ? `<img data-map="${t.map}" data-k="${dayKey(t.t)}" alt="Map of where this happened">` : `<span class="ph">${t.lat != null ? h(coords(t)) + `<br><span style="font-weight:400;font-size:16px">${conf.lookup ? "The map arrives when you have signal" : "Map pictures are off in settings"}</span>` : "No location"}</span>`;
function openTrace(id, keep) {
  const t = traces.get(id); if (!t) return; const y = keep ? $("#over").scrollTop : 0;
  const m = t.media.map((m, i) => m.type === "sound" ? `<div class="player" data-i="${i}"><button data-act="play" aria-label="Play">${I.play}</button><div><div data-act="seek">${bars(m.peaks)}</div><span class="soft" data-time>${mmss(m.dur || 0)}</span></div></div>` : m.type === "video" ? `<video class="media" controls playsinline data-src="${m.id}"></video>` : `<img class="media" data-src="${m.id}" alt="Photo">`).join("");
  openOver("trace", head(`<button data-act="star" class="${t.star ? "on" : ""}" aria-pressed="${t.star}" aria-label="Star">${I.star}</button><button data-act="sendone" aria-label="Save to Drive">${I.save}</button>`) + `<div class="big">${bigCover(t)}</div>
    <div class="wrap pad"><div><textarea class="name" id="t-name" data-field="name" rows="1" aria-label="Name" placeholder="${h(t.place || "Name this place")}">${h(t.name)}</textarea>
    <p class="soft" style="padding-top:8px">${h([t.name && t.place, t.area].filter(Boolean).join(", "))}${t.area || (t.name && t.place) ? "<br>" : ""}${h(longDay(dayKey(t.t)))}, ${clock(t.t)}${t.lat != null ? `<br><a href="${mapLink(t)}" target="_blank" rel="noopener">Open in Google Maps</a> · within ${t.acc} m` : ""}</p></div>
    ${m}
    <div><div class="jh"><label for="t-note">Notes</label>${okTag(t.id, t.note)}</div><textarea id="t-note" data-field="note" rows="2" placeholder="What was it like? Add #tags to find it later">${h(t.note)}</textarea></div>
    <div class="row"><button class="pill" data-act="morephoto">Add photo</button><button class="pill" data-act="moresound">Add sound</button><button class="pill" data-act="repin">${t.lat != null ? "Move pin to me" : "Pin to where I am"}</button></div>
    <button class="btn warn" data-act="delete">Delete this trace</button></div>`, { id });
  $("#over").scrollTop = y;
}
const openNote = () => { const got = getFix(); openOver("note", head(`<button data-act="keepnote" style="padding:0 16px;color:var(--link)">Keep</button>`) + `<div class="wrap pad"><p class="soft">${h(promptFor(dayKey(Date.now())))}</p><textarea id="n-new" rows="6" style="font-size:22px;line-height:1.35" placeholder="Write it down" aria-label="Note"></textarea></div>`, { got }); setTimeout(() => $("#n-new")?.focus(), 60); };
async function keepNote() { const v = $("#n-new")?.value.trim(), got = over.got; if (!v) return closeOver(); $("#n-new").value = ""; const t = await addTrace("note", [], { note: v, got }); closeOver(); toast("Kept", "Open", () => openTrace(t.id)); }
const settings = async () => {
  const e = await navigator.storage?.estimate?.().catch(() => null);
  const o = (k, a, b) => `<label class="opt" for="c-${k}"><b>${a}</b><input type="checkbox" id="c-${k}" data-conf="${k}" ${conf[k] ? "checked" : ""}><span class="soft">${b}</span></label>`;
  openOver("settings", head() + `<div class="wrap pad"><h2>Settings</h2><div>${o("geo", "Pin everything to where I am", "Uses your phone's location while the app is open.")}${o("lookup", "Place names and map pictures", "Sends the pin's coordinates to OpenStreetMap.")}${o("voice", "Clean up voices", "Cuts background noise when recording. Leave off to keep the sound of the place.")}</div>
  <div><h2>Your memories live on this phone</h2><p class="soft" style="padding-top:6px">${plural(traces.size, "trace")}${e?.usage ? `, ${(e.usage / 1e6).toFixed(0)} MB` : ""}. Clearing this browser's site data erases them, so save to Drive now and then.</p></div>
  <button class="btn" data-act="export">Save to Drive or back up</button><button class="btn alt" data-act="restore">Restore from a backup zip</button><p class="fine"><button data-act="privacy">Privacy: what stays on your phone</button></p></div>`);
};

function colours(keep) {
  openOver("colours", head() + `<div class="wrap pad"><h2>Font</h2><div class="fonts">${Object.entries(FONTS).map(([k, [f, n]]) => `<button class="font" data-act="write" data-font="${k}" aria-pressed="${font() === k}" style="font-family:${f}"><b>${n}</b><span>Turn left at 7:42</span></button>`).join("")}</div><h2 style="padding-top:8px">Colours</h2><div class="sets">${Object.entries(SETS).map(([k, s]) => `<button class="set" data-act="wear" data-set="${k}" aria-pressed="${set() === s}">${s.stripes ? `<span class="aw" style="background:${awning(s)}"></span>` : ""}<span class="sw">${s.days.map(d => `<i style="background:${d[0]}"></i>`).join("")}<i style="background:${s.main}"></i></span><span class="nm">${s.name}<span>${set() === s ? "Wearing" : ""}</span></span></button>`).join("")}</div></div>`);
}
/* ---------- sound player ---------- */
let au = null;
const stopSound = () => { au?.a.pause(); au = null; };
async function play(btn) {
  const box = btn.closest(".player"), m = traces.get(over.id).media[+box.dataset.i];
  if (au?.box === box) { au.a.paused ? au.a.play() : au.a.pause(); return; }
  document.querySelectorAll('.player [data-act="play"]').forEach(b => b.innerHTML = I.play); stopSound();
  const a = new Audio(await urlFor(m.id)); au = { a, box, m };
  const set = () => { btn.innerHTML = a.paused ? I.play : I.pause; btn.setAttribute("aria-label", a.paused ? "Play" : "Pause"); };
  a.onplay = a.onpause = set;
  a.ontimeupdate = () => { const f = a.currentTime / (m.dur || a.duration || 1); box.querySelectorAll(".bars i").forEach((b, i, l) => b.className = i / l.length > f ? "dim" : ""); box.querySelector("[data-time]").textContent = `${mmss(a.currentTime)} of ${mmss(m.dur || 0)}`; };
  a.onended = () => { box.querySelectorAll(".bars i").forEach(b => b.className = ""); box.querySelector("[data-time]").textContent = mmss(m.dur || 0); a.currentTime = 0; };
  a.play().catch(() => toast("This sound won't play here."));
}

/* ---------- export ---------- */
const safe = s => s.normalize("NFC").replace(/[\\/:*?"<>|#%\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 50) || "trace";
const EXT = m => { const t = (m || "").split(";")[0]; return { "audio/webm": "webm", "audio/mp4": "m4a", "audio/ogg": "ogg", "audio/mpeg": "mp3", "audio/wav": "wav", "audio/x-m4a": "m4a", "image/jpeg": "jpg", "video/quicktime": "mov", "video/webm": "webm" }[t] || (t.split("/")[1] || "bin").replace("x-", ""); };
const stamp = t => { const d = new Date(t.t); return `${dayKey(t.t)} ${p2(d.getHours())}${p2(d.getMinutes())}`; };
const dataUrl = b => new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(b); });
const blobOf = async id => (id && (await get("media", id))?.blob) || null;
async function namesFor(list) {
  const out = [], used = new Set();
  for (const t of list) for (const m of t.media) {
    const b = await blobOf(m.id); if (!b) continue;
    const stem = `${stamp(t)} ${safe(title(t))}`, e = EXT(m.mime || b.type); let n = `${stem}.${e}`, i = 2; while (used.has(n)) n = `${stem} ${i++}.${e}`; used.add(n);
    out.push({ t, m, name: n, blob: b });
  }
  return out;
}
/* One page per day that opens anywhere: maps and thumbnails are inside it. */
async function dayPage(k, list, files, dir = "") {
  const d = dayOf(k), db = d.P && await blobOf("day-" + k), dm = db && await paint(db, d.P, k); let s = "";
  for (const t of [...list].sort((a, b) => a.t - b.t)) {
    const mb = await blobOf(t.map), map = mb && await paint(mb, MID, k), p = pic(t), th = p && await blobOf(p.thumb);
    s += `<article>${map ? `<img src="${await dataUrl(map)}">` : ""}${th ? `<img src="${await dataUrl(th)}">` : ""}<h2>${h(title(t))}</h2><p class=s>${h([clock(t.t), t.name && t.place, t.area].filter(Boolean).join(" · "))}${t.lat != null ? ` · <a href="${mapLink(t)}">${coords(t)}</a>` : ""}</p>${t.note ? `<p>${h(t.note).replace(/\n/g, "<br>")}</p>` : ""}${files.filter(f => f.t === t).map(f => { const u = encodeURIComponent(dir + f.name).replace(/%2F/g, "/"); return dir && f.m.type === "sound" ? `<audio controls src="${u}"></audio>` : dir ? `<p><a href="${u}">${h(f.name)}</a></p>` : `<p class=s>File: ${h(f.name)}</p>`; }).join("")}</article>`;
  }
  return new Blob([`<!DOCTYPE html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${h(d.title || longDay(k))}</title><style>body{font:16px/1.5 system-ui,sans-serif;color:${set().ink};margin:0 auto;max-width:680px;padding:24px 20px}h1{font-size:34px;line-height:1.1;margin:0}h2{margin:12px 0 0}p{margin:6px 0}.s{opacity:.75}img,audio{width:100%;display:block;margin-top:6px}article{margin-top:36px}a{color:${set().deep}}</style><h1>${h(d.title || longDay(k))}</h1><p class=s>${h(longDay(k))} · ${h(promptFor(k))}</p>${d.journal ? `<p>${h(d.journal).replace(/\n/g, "<br>")}</p>` : ""}${d.walk ? `<h2>${h(d.walk.title)}</h2><p class=s>Planned walk: ${d.walk.stops.map(x => h(x.name) + (x.done ? " (visited)" : "")).join(", ")}</p>` : ""}${dm ? `<img src="${await dataUrl(dm)}">` : ""}${s}`], { type: "text/html" });
}
const groups = list => { const g = new Map(); for (const t of list) { const k = dayKey(t.t); g.set(k, [...(g.get(k) || []), t]); } return [...g].sort((a, b) => a[0] < b[0] ? -1 : 1); };
let ready = null;
function openExport() {
  flush(); const l = sorted(), un = l.filter(t => !t.sent), k = dayKey(Date.now()), td = l.filter(t => dayKey(t.t) === k);
  openOver("export", head() + `<div class="wrap pad"><h2>Save to Google Drive</h2><p class="soft">Your phone's share menu opens. Pick Drive, then the account and folder.</p>
  ${l.length ? `<button class="btn" data-act="prep" data-w="new" ${un.length ? "" : "disabled"}>${un.length ? `What I haven't sent yet (${un.length})` : "Everything has been sent"}</button>${td.length ? `<button class="btn alt" data-act="prep" data-w="today">Today (${td.length})</button>` : ""}<button class="btn alt" data-act="prep" data-w="all">Everything (${l.length})</button>` : `<p>Nothing to send yet.</p>`}<div id="send" class="pad" style="padding:0"></div>
  <h2 style="padding-top:12px">Full backup</h2><p class="soft">One zip with a folder per day, your journal, a map file (GeoJSON) and everything needed to restore on another phone. It lands in Downloads, and you can upload it to Drive from there.</p><button class="btn alt" data-act="zip" ${l.length || days.size ? "" : "disabled"}>Download backup zip</button></div>`);
}
async function prep(list) {
  const box = $("#send"); try { await gather(list, box); } catch { if (box.isConnected) box.innerHTML = `<p>Couldn't gather the files. Try fewer at once, or use the backup zip.</p>`; }
}
async function gather(list, box) {
  box.innerHTML = `<p class="soft">Gathering files…</p>`;
  const files = await namesFor(list), out = [];
  for (const [k, l] of groups(list)) { await dayMap(k, sorted().filter(t => dayKey(t.t) === k)).catch(() => {}); out.push(new File([await dayPage(k, l, files)], `${k} ${safe(days.get(k)?.title || "journal")}.html`, { type: "text/html" })); }
  for (const f of files) out.push(new File([f.blob], f.name, { type: (f.m.mime || f.blob.type).split(";")[0] }));
  const batches = []; let cur = [], size = 0; // Chrome shares at most 10 files and about 50 MB in one go
  for (const f of out) { if (cur.length && (cur.length === 10 || size + f.size > 45e6)) { batches.push(cur); cur = []; size = 0; } cur.push(f); size += f.size; }
  if (cur.length) batches.push(cur);
  ready = { list, batches, done: new Set() };
  const can = batches.every(b => navigator.canShare?.({ files: b }));
  box.innerHTML = can ? batches.map((b, i) => `<button class="btn go" data-act="send" data-b="${i}">Send ${plural(b.length, "file")}${batches.length > 1 ? `, part ${i + 1} of ${batches.length}` : ""}</button>`).join("") : `<p>This browser can't pass these files to Drive. Use the backup zip instead.</p>`;
  box.scrollIntoView({ block: "center" });
}
async function send(btn) {
  const r = ready, i = +btn.dataset.b;
  try { await navigator.share({ files: r.batches[i] }); } catch (e) { return e.name === "AbortError" ? null : toast("The share menu didn't open. Try the backup zip."); }
  r.done.add(i); btn.textContent = "Sent"; btn.disabled = true;
  if (r.done.size === r.batches.length) { for (const t of r.list) { t.sent = true; await saveTrace(t); } toast("All handed to the share menu. Check they landed in Drive."); }
}
const CRC = (() => { const t = new Uint32Array(256); for (let i = 0; i < 256; i++) { let c = i; for (let j = 0; j < 8; j++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[i] = c; } return u => { let c = -1; for (let i = 0; i < u.length; i++) c = t[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; }; })();
async function zip(files) { // plain, uncompressed zip: media is already compressed
  const parts = [], dir = []; let off = 0; const d = new Date(), tm = d.getHours() << 11 | d.getMinutes() << 5 | d.getSeconds() >> 1, dt = (d.getFullYear() - 1980) << 9 | (d.getMonth() + 1) << 5 | d.getDate();
  for (const [name, blob] of files) {
    const n = new TextEncoder().encode(name), crc = CRC(new Uint8Array(await blob.arrayBuffer())), H = new DataView(new ArrayBuffer(30)), C = new DataView(new ArrayBuffer(46));
    H.setUint32(0, 0x04034b50, true); C.setUint32(0, 0x02014b50, true); C.setUint16(4, 20, true);
    for (const [v, o] of [[H, 4], [C, 6]]) { v.setUint16(o, 20, true); v.setUint16(o + 2, 0x800, true); v.setUint16(o + 6, tm, true); v.setUint16(o + 8, dt, true); v.setUint32(o + 10, crc, true); v.setUint32(o + 14, blob.size, true); v.setUint32(o + 18, blob.size, true); v.setUint16(o + 22, n.length, true); }
    C.setUint32(42, off, true); parts.push(H.buffer, n, blob); dir.push(C.buffer, n); off += 30 + n.length + blob.size;
  }
  const ds = dir.reduce((s, x) => s + x.byteLength, 0), E = new DataView(new ArrayBuffer(22));
  E.setUint32(0, 0x06054b50, true); E.setUint16(8, files.length, true); E.setUint16(10, files.length, true); E.setUint32(12, ds, true); E.setUint32(16, off, true);
  return new Blob([...parts, ...dir, E.buffer], { type: "application/zip" });
}
async function backup(btn) {
  btn.disabled = true; const was = btn.textContent; btn.textContent = "Packing…"; flush();
  try {
    const list = sorted(), files = [], named = await namesFor(list), paths = {};
    for (const [k, l] of groups(list)) { await dayMap(k, l).catch(() => {}); files.push([`${k} ${safe(days.get(k)?.title || "journal")}.html`, await dayPage(k, l, named, k + "/")]); }
    for (const f of named) { const p = `${dayKey(f.t.t)}/${f.name}`; paths[f.m.id] = p; files.push([p, f.blob]); }
    for (const t of list) for (const id of [t.map, ...t.media.map(m => m.thumb)]) { const b = await blobOf(id); if (b) { paths[id] = `covers/${id}.jpg`; files.push([paths[id], b]); } }
    const geo = { type: "FeatureCollection", features: list.filter(t => t.lat != null).map(t => ({ type: "Feature", geometry: { type: "Point", coordinates: [t.lng, t.lat] }, properties: { name: title(t), time: new Date(t.t).toISOString(), kind: t.kind, note: t.note, accuracy_m: t.acc } })) };
    files.push(["drift.geojson", new Blob([JSON.stringify(geo, null, 1)])], ["derive.json", new Blob([JSON.stringify({ app: "derive", v: 1, traces: list, days: [...days.values()].map(({ sig, P, ...d }) => d.walk ? { ...d, walk: { ...d.walk, P: null } } : d), paths })])]);
    const a = document.createElement("a"), u = URL.createObjectURL(await zip(files)); a.href = u; a.download = `Derive backup ${dayKey(Date.now())}.zip`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 6e4);
    toast("Backup is in your Downloads.");
  } catch { toast("The backup didn't finish. The phone may be low on space."); } finally { btn.disabled = false; btn.textContent = was; }
}
async function restore(file) {
  try {
    const end = new DataView(await file.slice(-22).arrayBuffer()); if (end.getUint32(0, true) !== 0x06054b50) throw 0;
    const n = end.getUint16(10, true), at = end.getUint32(16, true), cd = await file.slice(at, at + end.getUint32(12, true)).arrayBuffer(), v = new DataView(cd), M = new Map(); let p = 0;
    for (let i = 0; i < n; i++) { const l = v.getUint16(p + 28, true); M.set(new TextDecoder().decode(new Uint8Array(cd, p + 46, l)), [v.getUint32(p + 42, true) + 30 + l, v.getUint32(p + 24, true)]); p += 46 + l + v.getUint16(p + 30, true) + v.getUint16(p + 32, true); }
    const read = name => { const [o, s] = M.get(name); return file.slice(o, o + s); }, j = JSON.parse(await read("derive.json").text()); if (j.app !== "derive") throw 0;
    let c = 0;
    for (const t of j.traces) {
      if (traces.has(t.id) || !/^[a-z0-9]+$/.test(t.id) || !KIND[t.kind] || !Array.isArray(t.media)) continue;
      for (const m of [...t.media.map(m => [m.id, m.mime]), ...t.media.map(m => [m.thumb, "image/jpeg"]), [t.map, "image/jpeg"]]) if (m[0] && j.paths[m[0]] && M.has(j.paths[m[0]])) await putMedia(new Blob([await read(j.paths[m[0]]).arrayBuffer()], { type: m[1] }), m[0]);
      t.note = String(t.note || ""); await put("traces", t); traces.set(t.id, t); c++;
    }
    for (const d of j.days) { const o = days.get(d.date); if (!o || (!o.journal && !o.title)) { days.set(d.date, d); await saveDay(d); } }
    closeOver(); draw(); enrich(); toast(c ? `Restored ${plural(c, "trace")}` : "Everything in that backup is already here.");
  } catch { toast("That isn't a Dérive backup zip."); }
}

/* ---------- wiring ---------- */
let tt; function toast(msg, act, fn, ms = 5000) { const el = $("#toast"); clearTimeout(tt); el.innerHTML = `<span>${h(msg)}</span>${act ? `<button>${h(act)}</button>` : ""}`; el.hidden = false; if (act) el.querySelector("button").onclick = () => { el.hidden = true; fn(); }; tt = setTimeout(() => el.hidden = true, ms); }
const dirty = new Map(); let ft;
const OK = { wait: "Saving…", yes: "Saved ✓", no: "Not saved" };
const mark = (k, s) => document.querySelectorAll(`[data-ok="${k}"]`).forEach(e => { e.textContent = OK[s] || ""; e.className = "ok " + s; });
const okTag = (k, has) => `<span class="ok yes" data-ok="${k}" role="status">${has ? OK.yes : ""}</span>`;
const flush = () => { clearTimeout(ft); const l = [...dirty]; dirty.clear(); for (const [k, f] of l) Promise.resolve().then(f).then(() => dirty.has(k) || mark(k, "yes"), () => mark(k, "no")); };
const later = (k, f) => { mark(k, "wait"); dirty.set(k, f); clearTimeout(ft); ft = setTimeout(flush, 500); };
document.addEventListener("input", e => {
  const el = e.target, s = el.dataset;
  if (s.day) { const d = dayOf(s.day); d.journal = el.value; later("d" + s.day, () => saveDay(d)); }
  else if (s.dayname) { const d = dayOf(s.dayname); d.title = el.value.replace(/\n/g, " ").trim(); later("d" + s.dayname, () => saveDay(d)); }
  else if (s.field && over?.type === "trace") { const t = traces.get(over.id); t[s.field] = s.field === "name" ? el.value.replace(/\n/g, " ").trim() : el.value; t.sent = false; later(t.id, () => saveTrace(t)); }
  else if (el.id === "q") { query = el.value; drawDays(); }
});
document.addEventListener("change", e => {
  const el = e.target;
  if (el.dataset.conf) { conf[el.dataset.conf] = el.checked; put("kv", { k: "conf", conf }); if (el.dataset.conf === "geo") { fix = null; geoState = "off"; el.checked ? startWatch() : stopWatch(); } if (el.checked) enrich(); }
  if (el.type !== "file") return;
  const f = [...el.files]; el.value = ""; if (el.id === "f-restore") { if (f[0]) restore(f[0]); } else take(f, el.id !== "f-import").catch(() => {});
});
const pick = id => $(id).click();
const ACT = {
  tab: b => { tab = b.dataset.tab; draw(); scrollTo(0, 0); }, rec: () => record(), stop: () => finish(true),
  drop: b => { if (b.dataset.sure) return finish(false); b.dataset.sure = 1; b.textContent = "Really discard?"; setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.textContent = "Discard"; } }, 3000); },
  photo: () => { addTo = null; pick("#f-photo"); }, clip: () => { addTo = null; pick("#f-clip"); }, import: () => { addTo = null; pick("#f-import"); }, note: openNote, keepnote: keepNote,
  sort: () => { conf.sort = conf.sort === "old" ? "new" : "old"; put("kv", { k: "conf", conf }); draw(); },
  pastj: () => { tab = "memories"; filter = "journal"; query = ""; draw(); scrollTo(0, 0); },
  another: () => { const d = dayOf(dayKey(Date.now())); d.shift = (d.shift || 0) + 1; saveDay(d); draw(); }, geo: () => startWatch(),
  open: b => openTrace(b.dataset.id), colours: () => colours(), ...WALK, privacy: () => { const d = $("#privacy"); d.showModal(); d.scrollTop = 0; }, privacyoff: () => $("#privacy").close(), write: b => { conf.font = b.dataset.font; put("kv", { k: "conf", conf }); dress(); colours(); }, wear: b => { conf.set = b.dataset.set; put("kv", { k: "conf", conf }); dress(); draw(); colours(); }, close: closeOver, settings, export: openExport, filter: b => { filter = b.dataset.f; draw(); },
  play, seek: (b, e) => { const m = traces.get(over.id).media[+b.closest(".player").dataset.i], r = b.getBoundingClientRect(), f = (e.clientX - r.left) / r.width, go = () => { if (au?.m === m && m.dur) au.a.currentTime = f * m.dur; }; au?.m === m ? go() : play(b.closest(".player").querySelector("button")).then(go); },
  star: () => { const t = traces.get(over.id); t.star = !t.star; saveTrace(t); openTrace(t.id, true); },
  morephoto: () => { addTo = over.id; pick("#f-photo"); }, moresound: () => record(over.id),
  repin: () => { toast("Finding you…"); fix = null; const t = traces.get(over.id); getFix().then(f => f ? pin(t, f).then(() => toast("Pinned here")) : toast("Couldn't find you. Try outside.")); },
  delete: async () => {
    const t = traces.get(over.id); flush(); traces.delete(t.id); await del("traces", t.id);
    const k = dayKey(t.t), d = dayOf(k); d.sig = d.P = null; saveDay(d); del("media", "day-" + k); dropUrl("day-" + k); closeOver(); // the day map is redrawn without this pin
    const gone = setTimeout(() => { for (const id of [t.map, ...t.media.flatMap(m => [m.id, m.thumb])]) if (id) { del("media", id); dropUrl(id); } }, 7000);
    toast("Deleted", "Undo", async () => { clearTimeout(gone); traces.set(t.id, t); await saveTrace(t); draw(); }, 6000);
  },
  sendone: () => { const t = traces.get(over.id); openExport(); prep([t]); },
  prep: b => { const w = b.dataset.w, k = dayKey(Date.now()); prep(sorted().filter(t => w === "all" || (w === "new" ? !t.sent : dayKey(t.t) === k))); },
  send, zip: backup, restore: () => pick("#f-restore")
};
document.addEventListener("click", e => { const b = e.target.closest("[data-act]"); if (b && !b.disabled) { $("#toast").hidden = true; ACT[b.dataset.act]?.(b, e); } else if (e.target.id === "privacy") e.target.close(); else if (e.target.closest("#toast")) $("#toast").hidden = true; });

/* Home screen shortcuts: ?go=rec starts recording straight away */
let lastGo = 0;
const go = s => { const w = new URLSearchParams(s).get("go"); if (!w || live || Date.now() - lastGo < 3000) return; lastGo = Date.now(); const f = () => w === "rec" ? record() : w === "note" ? openNote() : null; if (over) { back = f; closeOver(); } else f(); };
(async () => {
  try { db = await openDB(); } catch { $("#view").innerHTML = `<div class="wrap empty"><h2>Storage is blocked</h2><p>Dérive keeps memories in this browser. Open it outside private browsing.</p></div>`; return; }
  const [ts, ds, c] = await Promise.all([all("traces"), all("days"), get("kv", "conf")]);
  ts.forEach(t => traces.set(t.id, t)); ds.forEach(d => days.set(d.date, d)); if (c) conf = { ...conf, ...c.conf }; dress();
  const s = location.search; history.replaceState(null, "", location.pathname);
  PLAN.hand = (await get("kv", "hand"))?.v || null; await recover().catch(() => {}); draw(); go(s);
  window.launchQueue?.setConsumer(p => p.targetURL && go(new URL(p.targetURL).search));
  const p = await navigator.permissions?.query({ name: "geolocation" }).catch(() => null);
  if (p?.state === "granted") startWatch(); else if (p?.state === "denied") { geoState = "denied"; drawWhere(); }
  enrich();
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
})();
