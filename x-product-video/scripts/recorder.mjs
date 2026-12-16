// Recorder for /x-product-video: drives the system Chrome over the DevTools protocol and records the
// real app shot by shot. No dependencies (Node 22+ has fetch and WebSocket built in).
//
//   import { openRecorder } from "<skill-dir>/scripts/recorder.mjs";
//   const rec = await openRecorder({ outDir: "<output>/work", baseUrl: "http://localhost:3000" });
//   await rec.go("/");
//   await rec.shot("s01-hero", async () => {
//     await rec.hold(1200);
//     await rec.mark("headline", "h1");            // a time and a box the edit can aim the camera at
//     await rec.scrollTo("#features", { ms: 2200 });
//     await rec.click({ text: "Get started", tag: "a" });
//     await rec.cut(() => rec.waitFor(`location.pathname === "/signup"`)); // the wait is not recorded
//   });
//   await rec.close();
//
// Each shot writes <outDir>/frames/<id>/NNNNN.jpg and frames.json (frame times, cuts, marks).
// conform.mjs then turns every shot into a constant 30 fps clip.
//
// A target is a CSS selector string, { text, tag?, exact? } or { js: "<expression giving an element>" }.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const VIEWPORTS = {
  // CSS size the page lays out at, and the scale that turns it into video pixels.
  standard: { width: 1440, height: 810, scale: 4 / 3 }, // 1920x1080 frames, UI a third larger: the default
  wide: { width: 1920, height: 1080, scale: 1 }, //        1920x1080 frames, most of a dense dashboard
  compact: { width: 1280, height: 720, scale: 1.5 }, //    1920x1080 frames, largest UI, best on phones
  detail: { width: 1440, height: 810, scale: 2 }, //       2880x1620 frames: stays sharp under a 1.5x push
  mobile: { width: 390, height: 844, scale: 2, mobile: true }, // 780x1688, for a responsive-layout beat
};

const CHROME_PATHS = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
].filter(Boolean);

const EASES = {
  inOutCubic: "p < .5 ? 4*p*p*p : 1 - Math.pow(-2*p + 2, 3) / 2",
  inOutSine: "-(Math.cos(Math.PI * p) - 1) / 2",
  inOutQuad: "p < .5 ? 2*p*p : 1 - Math.pow(-2*p + 2, 2) / 2",
  outCubic: "1 - Math.pow(1 - p, 3)",
  outExpo: "p === 1 ? 1 : 1 - Math.pow(2, -10 * p)",
  linear: "p",
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function openRecorder({
  outDir,
  baseUrl = "",
  viewport = "standard",
  chromePath = CHROME_PATHS.find((p) => fs.existsSync(p)),
  cursor = true, //          draw a cursor (headless Chrome has none)
  cursorColor = "#111114",
  cursorSize = 34, //        CSS px; it has to read on a phone
  quality = 92, //           JPEG quality of the recorded frames
  reducedMotion = false, //  true only when the site's own motion makes a shot unreadable
  colorScheme = null, //     "dark" | "light" to force the site's theme
  timeScale = 1, //          record in slow motion and let conform.mjs speed it back up: 1.6 turns a
  //                         20 fps capture of a heavy page into a smooth 30 fps clip; see record.md
  gpu = false, //            true only for WebGL-heavy pages that crawl in software; see record.md
  extraArgs = [],
} = {}) {
  if (!outDir) throw new Error("openRecorder: outDir is required (use <output>/work)");
  if (!chromePath) throw new Error("openRecorder: Chrome not found; pass chromePath or set CHROME_PATH");
  const vp = typeof viewport === "string" ? VIEWPORTS[viewport] : viewport;
  if (!vp) throw new Error(`openRecorder: unknown viewport "${viewport}"`);
  fs.mkdirSync(outDir, { recursive: true });
  const logFile = path.join(outDir, "record.log");
  const log = (...a) => fs.appendFileSync(logFile, `${new Date().toISOString().slice(11, 19)} ${a.join(" ")}\n`);

  // A throwaway profile, so the user's own Chrome, sign-ins and extensions are never touched.
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "xpv-chrome-"));
  let chrome, ws;
  async function launch() {
    const port = 9300 + Math.floor(Math.random() * 600);
    chrome = spawn(chromePath, [
      "--headless=new", "--hide-scrollbars", "--mute-audio", "--no-first-run", "--no-default-browser-check",
      "--disable-extensions", "--force-color-profile=srgb", `--remote-debugging-port=${port}`,
      // Frames come out in real device pixels only when the scale is set at launch: a scale set
      // through emulation is filmed at CSS size and would have to be blown up afterwards.
      `--force-device-scale-factor=${vp.scale}`,
      // Keep the page painting at full speed when the screen is locked, off or covered.
      "--disable-features=CalculateNativeWinOcclusion", "--disable-backgrounding-occluded-windows",
      "--disable-renderer-backgrounding", "--disable-background-timer-throttling",
      // Software rendering: with the GPU path, headless Chrome on this machine sometimes waits about
      // 20 s for its first frame and then runs animations in slow motion (measured 4 Dec 2026).
      ...(gpu ? [] : ["--disable-gpu"]),
      `--user-data-dir=${profile}`, `--window-size=${vp.width},${vp.height}`, ...extraArgs, "about:blank",
    ], { stdio: "ignore" });
    ws = null;
    for (let i = 0; i < 150 && !ws; i++) {
      try {
        const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
        const page = list.find((t) => t.type === "page");
        if (page) ws = new WebSocket(page.webSocketDebuggerUrl);
      } catch {}
      if (!ws) await sleep(200);
    }
    if (!ws) { chrome.kill(); throw new Error("openRecorder: Chrome did not open a debugging port"); }
    if (ws.readyState !== 1) await new Promise((r) => ws.addEventListener("open", r, { once: true }));
    ws.addEventListener("message", onMessage);
  }

  let seq = 0;
  const pending = new Map();
  const errors = [];
  const send = (method, params = {}) => new Promise((resolve) => {
    const id = ++seq;
    pending.set(id, resolve);
    ws.send(JSON.stringify({ id, method, params }));
  });

  const state = { id: null, dir: null, on: false, cutNext: false, frames: [], marks: [], size: null };
  const onMessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
    if (m.method === "Runtime.exceptionThrown") errors.push(String(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text).slice(0, 200));
    if (m.method === "Page.javascriptDialogOpening") void send("Page.handleJavaScriptDialog", { accept: true });
    if (m.method === "Page.screencastFrame") {
      const { data, metadata, sessionId } = m.params;
      void send("Page.screencastFrameAck", { sessionId });
      if (!state.on || !state.dir) return;
      const file = `${String(state.frames.length).padStart(5, "0")}.jpg`;
      fs.writeFileSync(path.join(state.dir, file), Buffer.from(data, "base64"));
      state.frames.push({ file, t: metadata.timestamp, a: Date.now() / 1000, cut: state.cutNext });
      state.cutNext = false;
    }
  };

  // Evaluations give up after 30 s (a navigation can swallow the reply) instead of hanging the run.
  const ev = async (expression, timeout = 30000) => {
    let timer;
    const late = new Promise((res) => { timer = setTimeout(() => { log("  (evaluate timed out)", expression.slice(0, 100)); res(null); }, timeout); });
    const r = await Promise.race([send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }), late]);
    clearTimeout(timer);
    if (r?.result?.exceptionDetails) log("  (page error)", String(r.result.exceptionDetails.exception?.description ?? "").slice(0, 160));
    return r?.result?.result?.value;
  };

  // ---- Cursor: an arrow that glides to each target before the real event --------------------------
  const CURSOR = `(() => {
    if (window.__xpv) return;
    const xpv = window.__xpv = { x: ${Math.round(vp.width * 0.62)}, y: ${Math.round(vp.height * 0.58)}, shown: ${cursor ? "true" : "false"} };
    const add = () => {
      const c = document.createElement("div");
      c.id = "__xpv_cursor";
      c.setAttribute("aria-hidden", "true");
      c.innerHTML = '<svg width="${cursorSize}" height="${cursorSize}" viewBox="0 0 24 24" style="display:block;filter:drop-shadow(0 2px 3px rgba(0,0,0,.35))"><path d="M4 2l14 9.5-6.2 1.3 3.9 7.2-2.6 1.4-3.9-7.3L4 18.6z" fill="${cursorColor}" stroke="white" stroke-width="1.5" stroke-linejoin="round"/></svg>';
      Object.assign(c.style, { position: "fixed", left: "-${Math.round(cursorSize / 6)}px", top: "-${Math.round(cursorSize / 12)}px", zIndex: 2147483647, pointerEvents: "none", margin: 0,
        transform: "translate(" + xpv.x + "px," + xpv.y + "px)", transformOrigin: "${Math.round(cursorSize / 6)}px ${Math.round(cursorSize / 12)}px", opacity: xpv.shown ? "1" : "0",
        transition: "opacity 250ms" });
      document.documentElement.append(c);
      xpv.el = c;
      xpv.move = (x, y, ms) => new Promise((res) => {
        const x0 = xpv.x, y0 = xpv.y, t0 = performance.now();
        const step = (t) => {
          const p = Math.min(1, (t - t0) / ms), e = p < .5 ? 4*p*p*p : 1 - Math.pow(-2*p + 2, 3) / 2;
          xpv.x = x0 + (x - x0) * e; xpv.y = y0 + (y - y0) * e;
          c.style.transform = "translate(" + xpv.x + "px," + xpv.y + "px) scale(" + (xpv.down ? .86 : 1) + ")";
          if (p < 1) requestAnimationFrame(step); else res(true);
        };
        requestAnimationFrame(step);
      });
      xpv.press = (down) => { xpv.down = down; c.style.transition = "opacity 250ms, transform 90ms"; c.style.transform = "translate(" + xpv.x + "px," + xpv.y + "px) scale(" + (down ? .86 : 1) + ")"; if (!down) setTimeout(() => { c.style.transition = "opacity 250ms"; }, 120); };
      xpv.show = (on) => { xpv.shown = on; c.style.opacity = on ? "1" : "0"; };
      // A paint the screencast notices, so a shot starts and ends on a fresh frame.
      xpv.nudge = () => { c.style.outline = c.style.outline ? "" : "0px solid transparent"; document.documentElement.style.outline = document.documentElement.style.outline ? "" : "0px solid transparent"; };
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", add, { once: true }); else add();
  })()`;
  const hidden = [];
  const hideSource = (sel) => `(() => { const add = () => { const s = document.createElement("style"); s.textContent = ${JSON.stringify(sel + "{display:none!important}")}; document.documentElement.append(s); }; if (document.documentElement) add(); else document.addEventListener("DOMContentLoaded", add); })()`;
  async function setupPage() {
    await send("Page.enable");
    await send("Runtime.enable");
    await send("Network.enable");
    // Scale 0: keep the scale Chrome was launched with.
    await send("Emulation.setDeviceMetricsOverride", { width: vp.width, height: vp.height, deviceScaleFactor: 0, mobile: !!vp.mobile });
    const media = [];
    if (reducedMotion) media.push({ name: "prefers-reduced-motion", value: "reduce" });
    if (colorScheme) media.push({ name: "prefers-color-scheme", value: colorScheme });
    if (media.length) await send("Emulation.setEmulatedMedia", { features: media });
    await send("Page.addScriptToEvaluateOnNewDocument", { source: CURSOR });
    for (const sel of hidden) await send("Page.addScriptToEvaluateOnNewDocument", { source: hideSource(sel) });

  }
  await launch();
  await setupPage();

  const resolveTarget = (target) => {
    if (typeof target === "string") return `document.querySelector(${JSON.stringify(target)})`;
    if (target?.js) return `(${target.js})`;
    if (target?.text != null) {
      const tag = JSON.stringify(target.tag ?? "a,button,[role=button],[role=tab],[role=menuitem],[role=option],label,summary,input[type=submit]");
      const t = JSON.stringify(String(target.text));
      const test = target.exact ? `s === ${t}` : `s.toLowerCase().includes(${t}.toLowerCase())`;
      // The smallest visible match, so "Save" picks the button and not the form around it.
      return `[...document.querySelectorAll(${tag})].filter(e => { const s = (e.innerText || e.value || e.getAttribute("aria-label") || "").trim(); const r = e.getBoundingClientRect(); return ${test} && r.width > 0 && r.height > 0; }).sort((a, b) => a.innerText.length - b.innerText.length)[0]`;
    }
    throw new Error("recorder: a target is a selector string, { text } or { js }");
  };
  const boxOf = (target) => ev(`(() => { const el = ${resolveTarget(target)}; if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, vw: innerWidth, vh: innerHeight }; })()`);

  const waitFor = async (expression, ms = 60000) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) { if (await ev(expression)) return true; await sleep(250); }
    log("  (waitFor gave up)", expression.slice(0, 100));
    return false;
  };

  // A move that took far longer than asked means the page stopped painting: the footage will jump.
  const took = (t0, ms, what) => { const real = Date.now() - t0; if (state.on && real > ms * 1.6 + 400) { state.stalls = (state.stalls ?? 0) + 1; log(`  (stall: ${what} asked ${ms} ms, took ${real} ms)`); } };
  const nudge = () => ev(`window.__xpv && window.__xpv.nudge && window.__xpv.nudge()`);

  const rec = {
    viewport: vp,
    frameSize: { width: Math.round(vp.width * vp.scale), height: Math.round(vp.height * vp.scale) },
    errors,
    log,
    sleep,
    ev,
    send,
    waitFor,
    boxOf,

    /** Navigate. A path is joined to baseUrl. Waits for load, fonts and a quiet moment. */
    async go(url, { settle = 1200, timeout = 45000 } = {}) {
      const full = /^[a-z]+:/i.test(url) ? url : baseUrl.replace(/\/$/, "") + url;
      await send("Page.navigate", { url: full });
      await waitFor(`document.readyState === "complete"`, timeout);
      await ev(`document.fonts && document.fonts.ready.then(() => true)`, 15000);
      await ev(`${CURSOR}; true`);
      await sleep(settle);
      log("go", full);
    },

    /** Record one shot. Everything awaited inside fn is on film, except what runs inside rec.cut(). */
    async shot(id, fn, { tail = 500 } = {}) {
      state.id = id;
      state.dir = path.join(outDir, "frames", id);
      fs.rmSync(state.dir, { recursive: true, force: true });
      fs.mkdirSync(state.dir, { recursive: true });
      state.frames = [];
      state.marks = [];
      state.cutNext = false;
      state.size = rec.frameSize;
      await ev(`${CURSOR}; true`);
      await send("Page.startScreencast", { format: "jpeg", quality, everyNthFrame: 1, maxWidth: state.size.width, maxHeight: state.size.height });
      state.on = true;
      // The screencast takes a moment to deliver its first frame; the shot starts when it does.
      const asked = Date.now();
      for (let i = 0; i < 300 && !state.frames.length; i++) { await nudge(); await sleep(100); }
      if (Date.now() - asked > 3000) log(`  (${id}: first frame took ${Date.now() - asked} ms: Chrome is painting slowly; if you passed gpu: true, drop it, otherwise free some memory)`);
      state.stalls = 0;
      let failed = null;
      if (!state.frames.length) failed = new Error("no frames arrived in 30 s: Chrome is starved (close other apps) or the page is frozen");
      else
      try { await fn(rec); } catch (e) { failed = e; }
      if (failed) log(`  ${id}: FAILED ${failed.message}`);
      await sleep(tail);
      await nudge();
      await sleep(120);
      state.on = false;
      await send("Page.stopScreencast");
      // Frame times come from Chrome's clock, marks from this process's: line them up. The smallest
      // gap between a frame's own time and its arrival here is the offset between the two clocks.
      const offset = state.frames.length ? Math.min(...state.frames.map((f) => f.a - f.t)) : 0;
      const end = Date.now() / 1000 - offset;
      const marks = state.marks.map((m) => ({ ...m, t: m.t - offset }));
      const frames = state.frames.map(({ file, t, cut }) => ({ file, t, cut }));
      const meta = { id, viewport: { ...vp }, size: state.size, frames, marks, end, clockOffset: offset, timeScale, stalls: state.stalls, failed: failed?.message ?? null };
      fs.writeFileSync(path.join(state.dir, "frames.json"), JSON.stringify(meta));
      const raw = state.frames.length ? end - state.frames[0].t : 0;
      log(`  ${id}: ${state.frames.length} frames, ${raw.toFixed(1)}s raw, ${state.marks.length} marks${state.stalls ? `, ${state.stalls} STALLS (record it again)` : ""}`);
      state.dir = null;
      if (failed) throw failed;
      return meta;
    },

    /** Run fn off camera (a server wait, a login, seeding data). The film jumps straight to what follows. */
    async cut(fn) {
      const was = state.on;
      state.on = false;
      try { return await fn(rec); } finally {
        if (was) { state.cutNext = true; state.on = true; await nudge(); await sleep(150); }
      }
    },

    /** Name this instant, and optionally the box of an element, for captions and camera moves. */
    async mark(name, target = null) {
      const box = target ? await boxOf(target) : null;
      const m = { name, t: Date.now() / 1000 };
      // box: fractions of the frame (0-1). px: the same box in a 1920-wide composition.
      if (box) {
        const r = (n) => +n.toFixed(4), k = 1920 / box.vw;
        m.box = { x: r(box.x / box.vw), y: r(box.y / box.vh), w: r(box.w / box.vw), h: r(box.h / box.vh) };
        m.px = { x: Math.round(box.x * k), y: Math.round(box.y * k), w: Math.round(box.w * k), h: Math.round(box.h * k) };
      }
      else if (target) log(`  (mark ${name}: target not found)`);
      state.marks.push(m);
      return m;
    },

    hold: (ms) => sleep(ms * timeScale),

    /** Scroll to a pixel offset or to a target, eased. Speed is yours to judge: about 500-900 px/s reads well. */
    async scrollTo(target, { ms = 1800, ease = "inOutCubic", container = null, align = "start", offset = 0 } = {}) {
      ms *= timeScale;
      const c = container ? resolveTarget(container) : "null";
      const dest = typeof target === "number"
        ? String(target)
        : `(() => { const el = ${resolveTarget(target)}; if (!el) return null; const r = el.getBoundingClientRect(); const view = c ? c.clientHeight : innerHeight; const top = c ? c.getBoundingClientRect().top : 0; const base = (c ? c.scrollTop : scrollY) + r.top - top; return ${JSON.stringify(align)} === "center" ? base - (view - r.height) / 2 : base; })()`;
      const t0 = Date.now();
      const ok = await ev(`(async () => {
        const c = ${c};
        let to = ${dest}; if (to == null) return false; to += ${offset};
        const max = (c ? c.scrollHeight - c.clientHeight : document.documentElement.scrollHeight - innerHeight);
        to = Math.max(0, Math.min(max, to));
        const from = c ? c.scrollTop : scrollY, t0 = performance.now();
        const set = (y) => { if (c) c.scrollTop = y; else scrollTo({ top: y, behavior: "instant" }); };
        await new Promise((res) => { const step = (t) => { const p = Math.min(1, (t - t0) / ${ms}); const e = ${EASES[ease] ?? EASES.inOutCubic}; set(from + (to - from) * e); if (p < 1) requestAnimationFrame(step); else res(); }; requestAnimationFrame(step); });
        return true;
      })()`, ms + 30000);
      if (!ok) log("  (scrollTo: target not found)", JSON.stringify(target));
      else took(t0, ms, "scrollTo");
      return !!ok;
    },
    async scrollBy(px, opts = {}) {
      const c = opts.container ? resolveTarget(opts.container) : null;
      const from = await ev(c ? `(${c}).scrollTop` : "scrollY");
      return rec.scrollTo((from ?? 0) + px, opts);
    },

    /** Glide the cursor to a target (real mouse-move events, so hover states show). */
    async moveTo(target, { ms = 700, at = [0.5, 0.5], reveal = true, scaled = false } = {}) {
      if (!scaled) ms *= timeScale;
      if (reveal) {
        const b0 = await boxOf(target);
        if (!b0) { log("  (moveTo: target not found)", JSON.stringify(target)); return null; }
        if (b0.y < 60 || b0.y + b0.h > b0.vh - 60) await rec.scrollTo(target, { ms: 900, align: "center" });
      }
      const b = await boxOf(target);
      if (!b) { log("  (moveTo: target not found)", JSON.stringify(target)); return null; }
      const x = b.x + b.w * at[0], y = b.y + b.h * at[1];
      const from = await ev(`({ x: window.__xpv.x, y: window.__xpv.y })`);
      const glide = ev(`window.__xpv.move(${x}, ${y}, ${ms})`);
      const steps = Math.max(2, Math.round(ms / 40));
      for (let i = 1; i <= steps; i++) {
        const p = i / steps, e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
        void send("Input.dispatchMouseEvent", { type: "mouseMoved", x: from.x + (x - from.x) * e, y: from.y + (y - from.y) * e });
        await sleep(ms / steps);
      }
      const g0 = Date.now() - ms;
      await glide;
      took(g0, ms, "moveTo");
      return { x, y };
    },
    hover: (target, opts = {}) => rec.moveTo(target, opts),

    /** Move to a target and click it with a real mouse event. */
    async click(target, { ms = 700, pause = 180, after = 350, at, reveal = true } = {}) {
      const p = await rec.moveTo(target, { ms, reveal, ...(at ? { at } : {}) });
      if (!p) return false;
      pause *= timeScale; after *= timeScale;
      await sleep(pause);
      await ev(`window.__xpv.press(true)`);
      await send("Input.dispatchMouseEvent", { type: "mousePressed", x: p.x, y: p.y, button: "left", clickCount: 1 });
      await sleep(90);
      await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: p.x, y: p.y, button: "left", clickCount: 1 });
      await ev(`window.__xpv && window.__xpv.press(false)`);
      await sleep(after);
      return true;
    },

    /** Type into the focused field, one key at a time, with a slightly uneven human rhythm. */
    async type(text, { perChar = 55, jitter = 0.35 } = {}) {
      let n = 0;
      for (const ch of text) {
        await send("Input.insertText", { text: ch });
        // Deterministic jitter: the same text always types the same way.
        const r = ((n++ * 9301 + 49297) % 233280) / 233280;
        await sleep(timeScale * (perChar * (1 - jitter + 2 * jitter * r) + (ch === " " ? perChar * 0.4 : 0)));
      }
    },

    /** Press a key: "Enter", "Tab", "Escape", "ArrowDown", "Backspace"... */
    async press(key) {
      const codes = { Enter: 13, Tab: 9, Escape: 27, Backspace: 8, ArrowDown: 40, ArrowUp: 38, ArrowLeft: 37, ArrowRight: 39, " ": 32 };
      const base = { key, code: key === " " ? "Space" : key, windowsVirtualKeyCode: codes[key] ?? 0, nativeVirtualKeyCode: codes[key] ?? 0 };
      await send("Input.dispatchKeyEvent", { type: "keyDown", ...base, ...(key === "Enter" ? { text: "\r" } : {}) });
      await send("Input.dispatchKeyEvent", { type: "keyUp", ...base });
      await sleep(120);
    },

    /** Clear a field the way a user would not need to see (select all, delete). */
    async clear(target) {
      await ev(`(() => { const el = ${resolveTarget(target)}; if (!el) return; el.focus(); if (el.select) el.select(); })()`);
      await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Backspace", code: "Backspace", windowsVirtualKeyCode: 8 });
      await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Backspace", code: "Backspace", windowsVirtualKeyCode: 8 });
    },

    showCursor: (on = true) => ev(`window.__xpv && window.__xpv.show(${on ? "true" : "false"})`),

    /**
     * Switch viewport between shots (never inside one): a preset name or { width, height, scale }.
     * A different scale restarts Chrome: cookies and the current address carry over, in-page state
     * does not. Group shots by viewport to restart as little as possible.
     */
    async setViewport(v) {
      const next = typeof v === "string" ? VIEWPORTS[v] : v;
      if (!next) throw new Error(`setViewport: unknown viewport "${v}"`);
      const rescale = next.scale !== vp.scale;
      Object.assign(vp, { mobile: false }, next);
      rec.frameSize = { width: Math.round(vp.width * vp.scale), height: Math.round(vp.height * vp.scale) };
      if (!rescale) {
        await send("Emulation.setDeviceMetricsOverride", { width: vp.width, height: vp.height, deviceScaleFactor: 0, mobile: !!vp.mobile });
        await sleep(600);
        return;
      }
      const cookies = (await send("Network.getAllCookies"))?.result?.cookies ?? [];
      const url = await ev("location.href");
      try { ws.close(); } catch {}
      chrome.kill();
      await sleep(800);
      await launch();
      await setupPage();
      if (cookies.length) await send("Network.setCookies", { cookies });
      if (url && !url.startsWith("about:")) await rec.go(url);
      log("viewport", JSON.stringify(vp), "(Chrome restarted)");
    },

    /** Hide things that must not be filmed (a dev overlay, a cookie banner, a chat widget). CSS only. */
    async hide(selectors) {
      const sel = [].concat(selectors).join(",");
      hidden.push(sel);
      await send("Page.addScriptToEvaluateOnNewDocument", { source: hideSource(sel) });
      await ev(hideSource(sel));
    },

    /** A still of the current view, for inspection and review (not part of the film). */
    async screenshot(file) {
      const r = await send("Page.captureScreenshot", { format: file.endsWith(".png") ? "png" : "jpeg", quality: 90 });
      if (r.result?.data) fs.writeFileSync(file, Buffer.from(r.result.data, "base64"));
      return file;
    },

    setCookies: (cookies) => send("Network.setCookies", { cookies }),

    async close() {
      try { ws.close(); } catch {}
      chrome.kill();
      await sleep(400);
      try { fs.rmSync(profile, { recursive: true, force: true }); } catch {}
      if (errors.length) log(`page errors: ${errors.length}; first: ${errors[0]}`);
    },
  };
  return rec;
}
