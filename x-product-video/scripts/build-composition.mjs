// Builds the HyperFrames project for an /x-product-video film from one edit file.
//
//   node <skill-dir>/scripts/build-composition.mjs --edit <output>/edit.json
//
// Reads <output>/edit.json and <output>/work/shots.json (from conform.mjs) and writes
//   <output>/composition/           a plain HyperFrames project: index.html + compositions/*.html + assets/
//   <output>/<slug>.srt             the subtitles, from the same lines the film shows
//   <output>/work/timeline.json     every segment, caption and label with its absolute times
// The project is ordinary source: after building, edit it by hand or in the HyperFrames desktop app.
// Building again overwrites index.html and compositions/ (assets are only copied when changed).
// The edit file's fields are described in references/edit-format.md.
import fs from "node:fs";
import path from "node:path";
import { args } from "./lib.mjs";

const a = args();
if (!a.edit) { console.error("usage: build-composition.mjs --edit <output>/edit.json"); process.exit(2); }
const editFile = path.resolve(a.edit);
const OUT = path.dirname(editFile);
const WORK = path.join(OUT, "work");
const COMP = path.join(OUT, "composition");
const edit = JSON.parse(fs.readFileSync(editFile, "utf8"));
const shots = fs.existsSync(path.join(WORK, "shots.json")) ? JSON.parse(fs.readFileSync(path.join(WORK, "shots.json"), "utf8")) : {};
const fail = (msg) => { console.error(`edit.json: ${msg}`); process.exit(1); };

const W = 1920, H = 1080, FPS = 30;
const snap = (t) => Math.round(t * FPS) / FPS; // every edit point sits on a frame
const n = (v) => +Number(v).toFixed(3);
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "product";

const product = edit.product ?? {};
if (!product.name) fail("product.name is required");
const look = { ground: "#0c0c10", ink: "#ffffff", muted: "rgba(255,255,255,.62)", accent: "#ffffff", font: "Inter", radius: 14, ...(edit.look ?? {}) };
const end = {
  credit: "Built by Opitien Ejiro",
  availability: "Open to frontend engineering contracts, product collaborations and startup opportunities.",
  url: "https://opitien.xyz",
  ...(edit.end ?? {}),
};
const endUrlText = String(end.url).replace(/^https?:\/\//, "").replace(/\/$/, "");

// ---- Assets -----------------------------------------------------------------------------------------
fs.mkdirSync(path.join(COMP, "compositions"), { recursive: true });
fs.mkdirSync(path.join(COMP, "assets", "footage"), { recursive: true });
function asset(src, sub = "") {
  // A path relative to the output folder (or absolute) is copied into composition/assets and referenced there.
  const abs = path.isAbsolute(src) ? src : path.join(OUT, src);
  if (!fs.existsSync(abs)) fail(`file not found: ${src}`);
  const rel = path.posix.join("assets", sub, path.basename(abs));
  const dest = path.join(COMP, rel);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  const s = fs.statSync(abs);
  if (!fs.existsSync(dest) || fs.statSync(dest).size !== s.size || fs.statSync(dest).mtimeMs < s.mtimeMs) fs.copyFileSync(abs, dest);
  return rel;
}

// ---- Timeline ---------------------------------------------------------------------------------------
if (!Array.isArray(edit.timeline) || !edit.timeline.length) fail("timeline needs at least one segment");
const segs = [];
let at = 0;
edit.timeline.forEach((seg, i) => {
  const id = `seg${String(i + 1).padStart(2, "0")}`;
  if (seg.type === "shot") {
    const shot = shots[seg.shot];
    if (!shot) fail(`timeline[${i}]: shot "${seg.shot}" is not in work/shots.json (record and conform it first)`);
    const speed = seg.speed ?? 1;
    const from = snap(seg.from ?? 0);
    const to = Math.min(seg.to ?? shot.duration, shot.duration);
    if (to - from < 0.2) fail(`timeline[${i}]: from/to leave no footage`);
    const duration = snap((to - from) / speed);
    segs.push({ ...seg, id, shotMeta: shot, start: at, duration, from, to, speed, src: asset(path.join("work", shot.file), "footage") });
    at = snap(at + duration);
  } else if (seg.type === "title" || seg.type === "end") {
    const duration = snap(seg.duration ?? (seg.type === "end" ? 7 : 2.6));
    segs.push({ ...seg, id, start: at, duration });
    at = snap(at + duration);
  } else fail(`timeline[${i}]: type must be "shot", "title" or "end"`);
});
const TOTAL = at;
const segById = Object.fromEntries(segs.map((s) => [s.id, s]));
const segOfShot = (name) => segs.find((s) => s.type === "shot" && (s.shot === name || s.as === name));

// A time is a number (seconds from the film's start) or { shot, t | mark, offset } (source time of a shot).
function when(v, ctx) {
  if (typeof v === "number") return v;
  if (v && typeof v === "object") {
    const seg = v.segment ? segById[v.segment] : segOfShot(v.shot);
    if (!seg) fail(`${ctx}: no timeline segment for ${JSON.stringify(v)}`);
    if (seg.type !== "shot") return seg.start + (v.t ?? 0) + (v.offset ?? 0);
    let t = v.t;
    if (v.mark) {
      const m = seg.shotMeta.marks.find((x) => x.name === v.mark);
      if (!m) fail(`${ctx}: shot "${seg.shot}" has no mark "${v.mark}"`);
      t = m.t;
    }
    return seg.start + ((t ?? seg.from) - seg.from) / seg.speed + (v.offset ?? 0);
  }
  fail(`${ctx}: a time is a number or { shot, t | mark, offset }`);
}

// ---- Camera: zoom and position of each shot ---------------------------------------------------------
function cameraState(seg, target, ctx) {
  if (!target || target === "wide") return { scale: 1, x: 0, y: 0 };
  let zoom = target.zoom ?? 1.35, cx, cy;
  if (target.mark) {
    const m = seg.shotMeta.marks.find((x) => x.name === target.mark);
    if (!m?.box) fail(`${ctx}: shot "${seg.shot}" has no mark "${target.mark}" with a box`);
    cx = (m.box.x + m.box.w / 2) * W;
    cy = (m.box.y + m.box.h / 2) * H;
    // "fit": zoom so the box takes that share of the frame, never past the shot's sharp limit.
    if (target.fit) zoom = Math.min(target.fit * W / (m.box.w * W), target.fit * H / (m.box.h * H));
  } else {
    cx = (target.x ?? 0.5) * W;
    cy = (target.y ?? 0.5) * H;
  }
  const sharp = Math.max(1, seg.shotMeta.width / W); // 1 for 1920 footage, 1.5 for "detail" footage
  const cap = target.allowSoft ? 2.5 : Math.max(1.25, sharp * 1.12);
  if (zoom > cap) { console.warn(`  note: ${ctx} zoom ${n(zoom)} capped at ${n(cap)} (record the shot with viewport "detail" to push further)`); zoom = cap; }
  zoom = Math.max(1, zoom);
  // Keep the frame covered: the picture never shows its own edge.
  const x = Math.min(0, Math.max(W * (1 - zoom), W / 2 - cx * zoom));
  const y = Math.min(0, Math.max(H * (1 - zoom), H / 2 - cy * zoom));
  return { scale: n(zoom), x: n(x), y: n(y) };
}

const camTweens = [];
for (const seg of segs.filter((s) => s.type === "shot")) {
  const sel = `#cam-${seg.id}`;
  const first = cameraState(seg, seg.frame ?? "wide", `${seg.id}.frame`);
  camTweens.push(`tl.set("${sel}", { transformOrigin: "0 0", scale: ${first.scale}, x: ${first.x}, y: ${first.y}, opacity: 1 }, 0);`);
  for (const [k, move] of (seg.camera ?? []).entries()) {
    const ctx = `${seg.id}.camera[${k}]`;
    const t0 = typeof move.at === "number" ? seg.start + (move.at - seg.from) / seg.speed : when({ shot: seg.shot, segment: seg.id, ...move.at }, ctx);
    const dur = move.duration ?? 0.9;
    if (t0 < seg.start - 0.001 || t0 + dur > seg.start + seg.duration + 0.001) fail(`${ctx}: the move (${n(t0)}-${n(t0 + dur)}s) leaves its shot (${n(seg.start)}-${n(seg.start + seg.duration)}s)`);
    const to = cameraState(seg, move.to, ctx);
    camTweens.push(`tl.to("${sel}", { scale: ${to.scale}, x: ${to.x}, y: ${to.y}, duration: ${n(dur)}, ease: "${move.ease ?? "power2.inOut"}" }, ${n(t0)});`);
  }
  // A dip: the outgoing shot fades to the ground, the next one rises from it. A cut needs nothing.
  const dip = seg.transition === "dip" ? 0.3 : seg.transition === "fade" ? 0.45 : 0;
  if (dip) camTweens.push(`tl.fromTo("${sel}", { opacity: 0 }, { opacity: 1, duration: ${dip}, ease: "power1.out" }, ${n(seg.start)});`);
  if (seg.out === "dip") camTweens.push(`tl.to("${sel}", { opacity: 0, duration: 0.3, ease: "power1.in" }, ${n(seg.start + seg.duration - 0.3)});`);
}

// ---- Captions (the subtitles) and labels (feature annotations) --------------------------------------
const captions = (edit.captions ?? []).map((c, i) => {
  const start = snap(when(c.at, `captions[${i}].at`));
  const words = String(c.text).trim().split(/\s+/).length;
  const duration = snap(c.duration ?? Math.max(1.6, 0.9 + words * 0.33));
  return { id: `cap${String(i + 1).padStart(2, "0")}`, text: String(c.text).trim(), start, duration, words };
}).sort((x, y) => x.start - y.start);
captions.forEach((c, i) => {
  const next = captions[i + 1];
  if (next && c.start + c.duration > next.start - 0.1) c.duration = snap(next.start - 0.1 - c.start); // one line on screen at a time
  if (c.start + c.duration > TOTAL) c.duration = snap(TOTAL - c.start);
  if (c.duration < 1) fail(`caption "${c.text}" has only ${n(c.duration)}s on screen; move it or the next one`);
  const need = 0.7 + c.words * 0.28;
  if (c.duration < need) console.warn(`  note: caption "${c.text}" shows ${n(c.duration)}s; ${c.words} words want about ${n(need)}s`);
  if (c.text.length > 64) console.warn(`  note: caption "${c.text}" is ${c.text.length} characters; keep subtitles under about 60 for phones`);
});
const labels = (edit.labels ?? []).map((l, i) => {
  const start = snap(when(l.at, `labels[${i}].at`));
  return { id: `lab${String(i + 1).padStart(2, "0")}`, text: String(l.text).trim(), start, duration: snap(l.duration ?? 3.2), corner: l.corner ?? "top-left" };
});
for (const l of labels) if (l.start + l.duration > TOTAL) fail(`label "${l.text}" runs past the end of the film`);

// ---- index.html -------------------------------------------------------------------------------------
const music = edit.music?.file ? { volume: 0.5, fadeIn: 0.6, fadeOut: 2.5, start: 0, ...edit.music, src: asset(edit.music.file) } : null;
const shotSegs = segs.filter((s) => s.type === "shot");
const videos = shotSegs.map((s, i) => `      <div class="cam" id="cam-${s.id}" style="z-index: ${i + 1}">
        <video id="v-${s.id}" class="clip" src="${s.src}" data-start="${n(s.start)}" data-duration="${n(s.duration)}" data-media-start="${n(s.from)}"${s.speed !== 1 ? ` data-playback-rate="${n(s.speed)}"` : ""} data-track-index="0" muted playsinline></video>
      </div>`).join("\n");
const cardHosts = segs.filter((s) => s.type !== "shot").map((s) => {
  const cid = s.type === "end" ? "endcard" : `title-${s.id}`;
  return `      <div id="${cid}" class="host" data-composition-id="${cid}" data-composition-src="compositions/${cid}.html" data-start="${n(s.start)}" data-duration="${n(s.duration)}" data-track-index="0" data-track-kind="graphics" data-width="${W}" data-height="${H}" style="z-index: 20"></div>`;
}).join("\n");
const index = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=${W}, height=${H}" />
    <title>${esc(product.name)}: product presentation</title>
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
    <style>
      :root { --ground: ${look.ground}; --ink: ${look.ink}; --muted: ${look.muted}; --accent: ${look.accent}; --font: "${look.font}", sans-serif; }
      * { margin: 0; padding: 0; box-sizing: border-box; }
      html, body { margin: 0; width: ${W}px; height: ${H}px; overflow: hidden; background: var(--ground); }
      #root { position: relative; width: ${W}px; height: ${H}px; overflow: hidden; font-family: var(--font); }
      #ground { position: absolute; inset: 0; background: var(--ground); z-index: 0; }
      .cam { position: absolute; left: 0; top: 0; width: ${W}px; height: ${H}px; will-change: transform; }
      .cam video { position: absolute; left: 0; top: 0; width: ${W}px; height: ${H}px; object-fit: contain; }
      .host { position: absolute; inset: 0; }
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-duration="${n(TOTAL)}" data-width="${W}" data-height="${H}" data-fps="${FPS}">
      <div id="ground"></div>
${videos}
${cardHosts}
      <div id="labels" class="host" data-composition-id="labels" data-composition-src="compositions/labels.html" data-start="0" data-duration="${n(TOTAL)}" data-track-index="1" data-track-kind="graphics" data-width="${W}" data-height="${H}" style="z-index: 30"></div>
      <div id="captions" class="host" data-composition-id="captions" data-composition-src="compositions/captions.html" data-start="0" data-duration="${n(TOTAL)}" data-track-index="2" data-track-kind="captions" data-width="${W}" data-height="${H}" style="z-index: 40"></div>
${music ? `      <audio id="music" class="clip" src="${music.src}" data-start="0" data-duration="${n(TOTAL)}" data-media-start="${n(music.start)}" data-volume="${n(music.volume)}" data-fade-in="${n(music.fadeIn)}" data-fade-out="${n(music.fadeOut)}" data-track-index="3"></audio>` : "      <!-- no music: see references/assemble.md, Music -->"}
    </div>
    <script>
      // The camera: each shot sits in a .cam wrapper that the timeline scales and moves.
      const tl = gsap.timeline({ paused: true });
      ${camTweens.join("\n      ")}
      tl.set({}, {}, ${n(TOTAL)});
      window.__timelines["main"] = tl;
    </script>
  </body>
</html>
`;

// ---- compositions/captions.html ---------------------------------------------------------------------
const capStyle = edit.captionStyle ?? {};
const capSize = capStyle.size ?? 46;
const capBottom = capStyle.bottom ?? 84;
const captionsHtml = `<template>
  <style>
    #root { position: absolute; inset: 0; font-family: var(--font, "Inter", sans-serif); }
    /* Subtitles: one line at a time, bottom centre, inside title-safe, on a scrim sized to the text. */
    .cap { position: absolute; left: 0; right: 0; bottom: ${capBottom}px; text-align: center; padding: 0 200px; }
    .cap span { display: inline-block; max-width: 1400px; padding: 14px 28px 16px; border-radius: ${look.radius}px; background: ${capStyle.background ?? "rgba(10, 10, 14, 0.78)"}; color: ${capStyle.color ?? "#ffffff"}; font-size: ${capSize}px; line-height: 1.22; font-weight: ${capStyle.weight ?? 700}; letter-spacing: -0.01em; }
  </style>
  <div id="root" data-composition-id="captions" data-width="${W}" data-height="${H}">
${captions.map((c) => `    <div id="${c.id}" class="cap clip" data-start="${n(c.start)}" data-duration="${n(c.duration)}" data-track-index="0"><span id="${c.id}-t">${esc(c.text)}</span></div>`).join("\n")}
  </div>
  <script>
    const tl = gsap.timeline({ paused: true });
${captions.map((c) => `    tl.fromTo("#${c.id}-t", { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.28, ease: "power3.out" }, ${n(c.start)});
    tl.to("#${c.id}-t", { opacity: 0, duration: 0.18, ease: "power2.in" }, ${n(c.start + c.duration - 0.2)});`).join("\n")}
    tl.set({}, {}, ${n(TOTAL)});
    window.__timelines["captions"] = tl;
  </script>
</template>
`;

// ---- compositions/labels.html -----------------------------------------------------------------------
const corners = { "top-left": "left: 96px; top: 72px;", "top-right": "right: 96px; top: 72px;", "bottom-left": "left: 96px; bottom: 190px;", "bottom-right": "right: 96px; bottom: 190px;" };
const labelsHtml = `<template>
  <style>
    #root { position: absolute; inset: 0; font-family: var(--font, "Inter", sans-serif); }
    /* Feature annotations: a short name for what is on screen, in a corner the UI leaves free. */
    .lab { position: absolute; }
    .lab div { display: flex; align-items: center; gap: 14px; padding: 13px 24px 14px 20px; border-radius: 999px; background: rgba(10, 10, 14, 0.82); color: #fff; font-size: 30px; font-weight: 700; letter-spacing: -0.005em; box-shadow: 0 10px 30px rgba(0, 0, 0, 0.28); }
    .lab i { width: 12px; height: 12px; border-radius: 50%; background: var(--accent, #fff); flex: none; }
  </style>
  <div id="root" data-composition-id="labels" data-width="${W}" data-height="${H}"${labels.length ? "" : " data-no-timeline"}>
${labels.map((l) => `    <div id="${l.id}" class="lab clip" style="${corners[l.corner] ?? corners["top-left"]}" data-start="${n(l.start)}" data-duration="${n(l.duration)}" data-track-index="0"><div id="${l.id}-t"><i></i>${esc(l.text)}</div></div>`).join("\n")}
  </div>
${labels.length ? `  <script>
    const tl = gsap.timeline({ paused: true });
${labels.map((l) => `    tl.fromTo("#${l.id}-t", { opacity: 0, x: ${l.corner.endsWith("right") ? 24 : -24} }, { opacity: 1, x: 0, duration: 0.4, ease: "expo.out" }, ${n(l.start)});
    tl.to("#${l.id}-t", { opacity: 0, duration: 0.22, ease: "power2.in" }, ${n(l.start + l.duration - 0.24)});`).join("\n")}
    tl.set({}, {}, ${n(TOTAL)});
    window.__timelines["labels"] = tl;
  </script>
` : ""}</template>
`;

// ---- Title cards and the closing screen -------------------------------------------------------------
const logo = product.logo ? asset(product.logo) : null;
const cards = {};
for (const s of segs.filter((x) => x.type === "title")) {
  const cid = `title-${s.id}`;
  const d = s.duration;
  cards[cid] = `<template>
  <style>
    #root { position: absolute; inset: 0; background: ${s.background ?? "var(--ground)"}; color: var(--ink); font-family: var(--font, "Inter", sans-serif); display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; padding: 0 200px; }
    #${cid}-logo { height: 96px; margin-bottom: 40px; }
    #${cid}-kicker { font-size: 30px; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; color: var(--muted); margin-bottom: 28px; }
    #${cid}-name { font-size: ${s.size ?? 148}px; font-weight: 900; letter-spacing: -0.04em; line-height: 1; }
    #${cid}-line { font-size: 44px; font-weight: 400; color: var(--muted); margin-top: 34px; max-width: 1300px; line-height: 1.25; }
  </style>
  <div id="root" data-composition-id="${cid}" data-width="${W}" data-height="${H}">
${logo && s.logo !== false ? `    <img id="${cid}-logo" src="${logo}" alt="" />\n` : ""}${s.kicker ? `    <div id="${cid}-kicker">${esc(s.kicker)}</div>\n` : ""}    <div id="${cid}-name">${esc(s.title ?? product.name)}</div>
${s.subtitle ? `    <div id="${cid}-line">${esc(s.subtitle)}</div>\n` : ""}  </div>
  <script>
    const tl = gsap.timeline({ paused: true });
${logo && s.logo !== false ? `    tl.fromTo("#${cid}-logo", { opacity: 0, scale: 0.9 }, { opacity: 1, scale: 1, duration: 0.5, ease: "expo.out" }, 0.1);\n` : ""}${s.kicker ? `    tl.fromTo("#${cid}-kicker", { opacity: 0 }, { opacity: 1, duration: 0.4, ease: "power2.out" }, 0.15);\n` : ""}    tl.fromTo("#${cid}-name", { opacity: 0, y: 36, filter: "blur(10px)" }, { opacity: 1, y: 0, filter: "blur(0px)", duration: 0.6, ease: "expo.out" }, 0.2);
${s.subtitle ? `    tl.fromTo("#${cid}-line", { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 0.5, ease: "power3.out" }, 0.55);\n` : ""}    tl.to("#root", { opacity: 0, duration: 0.25, ease: "power2.in" }, ${n(d - 0.27)});
    tl.set({}, {}, ${n(d)});
    window.__timelines["${cid}"] = tl;
  </script>
</template>
`;
}
const endSeg = segs.find((x) => x.type === "end");
if (endSeg) {
  const d = endSeg.duration;
  cards.endcard = `<template>
  <style>
    #root { position: absolute; inset: 0; background: ${end.background ?? "var(--ground)"}; color: var(--ink); font-family: var(--font, "Inter", sans-serif); display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; padding: 0 220px; }
    #end-logo { height: 84px; margin-bottom: 36px; }
    #end-name { font-size: 112px; font-weight: 900; letter-spacing: -0.04em; line-height: 1; }
    #end-line { font-size: 40px; font-weight: 400; color: var(--muted); margin-top: 26px; max-width: 1280px; line-height: 1.28; }
    #end-rule { width: 96px; height: 3px; background: var(--accent); margin: 56px 0 46px; transform-origin: 50% 50%; }
    #end-credit { font-size: 46px; font-weight: 700; letter-spacing: -0.015em; }
    #end-avail { font-size: 32px; font-weight: 400; color: var(--muted); margin-top: 20px; max-width: 1180px; line-height: 1.35; }
    #end-url { font-size: 40px; font-weight: 700; margin-top: 34px; letter-spacing: -0.005em; }
    #end-music { position: absolute; left: 0; right: 0; bottom: 60px; font-size: 28px; color: var(--muted); opacity: 0.8; }
  </style>
  <div id="root" data-composition-id="endcard" data-width="${W}" data-height="${H}">
${logo ? `    <img id="end-logo" src="${logo}" alt="" />\n` : ""}    <div id="end-name">${esc(end.name ?? product.name)}</div>
    <div id="end-line">${esc(end.line ?? product.tagline ?? "")}</div>
    <div id="end-rule"></div>
    <div id="end-credit">${esc(end.credit)}</div>
    <div id="end-avail">${esc(end.availability)}</div>
    <div id="end-url">${esc(endUrlText)}</div>
${music?.credit ? `    <div id="end-music">${esc(music.credit)}</div>\n` : ""}  </div>
  <script>
    const tl = gsap.timeline({ paused: true });
    tl.fromTo("#root", { opacity: 0 }, { opacity: 1, duration: 0.35, ease: "power1.out" }, 0);
${logo ? `    tl.fromTo("#end-logo", { opacity: 0, scale: 0.92 }, { opacity: 1, scale: 1, duration: 0.5, ease: "expo.out" }, 0.2);\n` : ""}    tl.fromTo("#end-name", { opacity: 0, y: 30, filter: "blur(8px)" }, { opacity: 1, y: 0, filter: "blur(0px)", duration: 0.6, ease: "expo.out" }, 0.3);
    tl.fromTo("#end-line", { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.5, ease: "power3.out" }, 0.6);
    tl.fromTo("#end-rule", { scaleX: 0 }, { scaleX: 1, duration: 0.5, ease: "power3.inOut" }, 1.0);
    tl.fromTo("#end-credit", { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.45, ease: "power3.out" }, 1.3);
    tl.fromTo("#end-avail", { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.45, ease: "power3.out" }, 1.55);
    tl.fromTo("#end-url", { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.45, ease: "power3.out" }, 1.85);
${music?.credit ? `    tl.fromTo("#end-music", { opacity: 0 }, { opacity: 0.8, duration: 0.5, ease: "power1.out" }, 2.2);\n` : ""}    tl.set({}, {}, ${n(d)});
    window.__timelines["endcard"] = tl;
  </script>
</template>
`;
}

// ---- Write ------------------------------------------------------------------------------------------
fs.writeFileSync(path.join(COMP, "index.html"), index);
fs.writeFileSync(path.join(COMP, "compositions", "captions.html"), captionsHtml);
fs.writeFileSync(path.join(COMP, "compositions", "labels.html"), labelsHtml);
for (const [cid, html] of Object.entries(cards)) fs.writeFileSync(path.join(COMP, "compositions", `${cid}.html`), html);
if (!fs.existsSync(path.join(COMP, "hyperframes.json"))) fs.writeFileSync(path.join(COMP, "hyperframes.json"), JSON.stringify({ name: slug(product.name) + "-x-video" }, null, 2));

const stamp = (t) => { const ms = Math.round(t * 1000); const p = (v, l = 2) => String(v).padStart(l, "0"); return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`; };
const srt = captions.map((c, i) => `${i + 1}\n${stamp(c.start)} --> ${stamp(c.start + c.duration)}\n${c.text}\n`).join("\n");
const srtFile = path.join(OUT, `${slug(product.name)}.srt`);
fs.writeFileSync(srtFile, srt);
fs.mkdirSync(WORK, { recursive: true });
fs.writeFileSync(path.join(WORK, "timeline.json"), JSON.stringify({
  duration: TOTAL,
  segments: segs.map((s) => ({ id: s.id, type: s.type, shot: s.shot ?? null, start: s.start, end: n(s.start + s.duration), from: s.from ?? null, to: s.to ?? null, speed: s.speed ?? null })),
  captions: captions.map(({ id, text, start, duration }) => ({ id, text, start, end: n(start + duration) })),
  labels: labels.map(({ id, text, start, duration }) => ({ id, text, start, end: n(start + duration) })),
}, null, 2));

const textTime = captions.reduce((s, c) => s + c.duration, 0);
console.log(`composition: ${COMP}`);
console.log(`duration ${n(TOTAL)}s, ${shotSegs.length} shots, ${captions.length} captions (${Math.round(100 * textTime / TOTAL)}% of the film), ${labels.length} labels, music ${music ? "yes" : "NO"}`);
console.log(`subtitles: ${srtFile}`);
if (TOTAL < 55 || TOTAL > 95) console.warn(`  note: ${n(TOTAL)}s is outside the 60-90 s target`);
if (!endSeg) console.warn("  note: no closing screen (add { \"type\": \"end\" } as the last timeline segment)");
