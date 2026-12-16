# Step 3: Record the real product

`scripts/recorder.mjs` drives the system Chrome (headless, throwaway profile) and records what the page really does, shot by shot. You write one script per film, `work/record.mjs`, and run it with Node.

## A record script

```js
// <output>/work/record.mjs   run: node record.mjs [shot-id]
import { openRecorder } from "file:///C:/Users/user/.claude/skills/x-product-video/scripts/recorder.mjs";

const OUT = "C:/Users/user/x-videos/<slug>/work";
const only = process.argv[2];                       // record one shot again without redoing the rest
const rec = await openRecorder({ outDir: OUT, baseUrl: "http://localhost:3000", viewport: "standard" });
const shot = (id, fn) => (!only || only === id ? rec.shot(id, fn) : null);

await rec.hide(["nextjs-portal", "#cookie-banner"]); // things that must not be filmed

await rec.go("/");
await shot("s01-hero", async () => {
  await rec.hold(2500);                             // let the hero's own animation play
  await rec.mark("headline", "h1");
  await rec.scrollTo("#how-it-works", { ms: 2400 });
  await rec.mark("steps", "#how-it-works");
  await rec.hold(1800);
});

// Off camera: sign in with the demo account.
await rec.go("/login");
await rec.click("input[type=email]"); await rec.type("demo@example.com", { perChar: 10 });
await rec.click("input[type=password]"); await rec.type(process.env.DEMO_PASSWORD, { perChar: 10 });
await rec.press("Enter");
await rec.waitFor(`location.pathname.startsWith("/app")`);

await rec.setViewport("detail");                    // this shot will be pushed in on
await rec.go("/app/requests");
await shot("s04-request", async () => {
  await rec.hold(900);
  await rec.mark("new-button", { text: "New request" });
  await rec.click({ text: "New request" });
  await rec.mark("form", "form");
  await rec.click("input[name=amount]");
  await rec.type("1,250.00");
  await rec.click({ text: "Add recipient" });
  await rec.type("Ada Okafor");
  await rec.click({ text: "Send request", tag: "button" });
  await rec.cut(() => rec.waitFor(`!!document.querySelector("[role=status]")`)); // the server wait is not filmed
  await rec.mark("toast", "[role=status]");
  await rec.hold(1600);
});

await rec.close();
console.log("page errors:", rec.errors.length);
```

Then:

```bash
node <output>/work/record.mjs
node <skill-dir>/scripts/conform.mjs --work <output>/work
```

`conform.mjs` writes `work/footage/<shot>.mp4` (constant 30 fps, waits removed) and `work/shots.json` with each clip's duration, its marks and its cuts in clip time. To redo one shot: `node record.mjs s04-request`, then `conform.mjs --work ... --only s04-request`.

Passwords and tokens come from an environment variable you set in the shell for that run, or from the user. Never write one into `record.mjs`, and type sign-ins off camera.

## Recorder API

`openRecorder({ outDir, baseUrl, viewport, cursor, cursorColor, cursorSize, quality, reducedMotion, colorScheme, gpu })`

`gpu: true` turns hardware rendering on. Leave it off: on this machine the GPU path stalls. Try it only for a page built on WebGL or heavy canvas work that is too slow in software, and check `record.log` for a slow first frame.

A **target** is a CSS selector string, `{ text: "Sign in", tag?: "button", exact?: true }` (the smallest visible element with that text), or `{ js: "<expression that returns an element>" }`.

| Call | What it does |
| --- | --- |
| `rec.go(url, { settle })` | Navigate (a path joins `baseUrl`), wait for load and fonts, then `settle` ms. |
| `rec.shot(id, async () => { … })` | Record a shot. Everything awaited inside is on film. Ids sort in film order: `s01-hero`, `s02-…`. |
| `rec.cut(async () => { … })` | Run something off camera inside a shot; the film jumps straight to what follows. For server waits and loading. |
| `rec.mark(name, target?)` | Name this instant and, with a target, the element's box. Subtitles, annotations and camera moves are aimed at marks. |
| `rec.hold(ms)` | Wait, on film. |
| `rec.scrollTo(target or px, { ms, ease, align, offset, container })` | Eased scroll to an element or an offset. `align: "center"`; `container` for an inner scroller. Eases: `inOutCubic` (default), `inOutSine`, `inOutQuad`, `outCubic`, `outExpo`, `linear`. |
| `rec.scrollBy(px, opts)` | The same, relative. |
| `rec.moveTo(target, { ms })` / `rec.hover(target)` | Glide the cursor there with real mouse-move events, so hover states show. |
| `rec.click(target, { ms, pause, after })` | Glide, settle, press, release: a real click. |
| `rec.type(text, { perChar })` | Type into the focused field, key by key. |
| `rec.press(key)` | `Enter`, `Tab`, `Escape`, `Backspace`, arrows. |
| `rec.clear(target)` | Empty a field. |
| `rec.waitFor(expression, ms)` | Poll a page expression until true. Use inside `rec.cut` when it is a wait. |
| `rec.ev(expression)` | Evaluate in the page and return the value. |
| `rec.hide([selectors])` | Hide overlays with CSS, on this page and every later one. |
| `rec.setViewport(name)` | Change viewport between shots. A change of scale (`standard` to `detail`) restarts Chrome: cookies and the current address carry over, in-page state (an open dialog, unsaved input, a client-side store) does not. Group shots by viewport. |
| `rec.showCursor(false)` | Hide the drawn cursor for scroll-only shots. |
| `rec.screenshot(file)` | A still for inspection, not for the film. |
| `rec.setCookies([...])` | Restore a session without filming a login. |

A missing target does not throw: the call returns `false` or `null` and writes a line to `work/record.log`. Read the log after every run.

## Viewports

The page lays out at a CSS size and is filmed at a scale. Choose per shot.

| Name | Page size | Frames | Use for |
| --- | --- | --- | --- |
| `standard` | 1440x810 | 1920x1080 | The default. UI a third larger than at 1920, which is what makes it readable on a phone. |
| `compact` | 1280x720 | 1920x1080 | Sparse pages, forms, anything with small type. |
| `wide` | 1920x1080 | 1920x1080 | Dense dashboards that need the room. Check that the text still reads at phone size. |
| `detail` | 1440x810 | 2880x1620 | Any shot the edit will push in on past 1.25x: it stays sharp up to about 1.6x. It records at about 26 frames a second here, so use it for close work (clicks, typing, hovers, a result appearing), not for long scrolls. |
| `mobile` | 390x844 | 780x1688 | A responsive beat. The portrait clip is shown whole, centred on the ground colour. |

Keep one page size through a sequence of shots that cut together (`standard` and `detail` share one), or the layout jumps at the cut.

## Directing a shot

- **Start settled.** `rec.go` before the shot, so loading is not filmed. If the page animates in and that entrance is the shot, start the shot first and navigate inside it.
- **Record long.** Two seconds of stillness at each end gives the edit room. `from` and `to` in `edit.json` trim it.
- **One idea per shot**, 4-15 s of footage. Short shots are cheap to redo.
- **Mark as you go.** Mark an element just before the action on it and the result once it has settled: an element marked while it is still animating in gets the box of that instant, so `rec.hold(400)` first. The edit cannot aim at what was not marked.
- **A shot's first second varies.** The clip can open with up to a second of stillness before the first action. Never time the edit from the start of a clip; use marks.
- **Pace like a person who knows the product.** Cursor glides of 500-900 ms, a beat before each click, typing at 45-70 ms a key. Long values (an address, a paragraph): type the first words on film, fill the rest inside `rec.cut`.
- **Scroll to things, not by amounts.** `rec.scrollTo("#pricing", { ms })` lands where the layout is, whatever the content height. Give long distances more time: about 1 s per 700 px.
- **Cut every wait over about a second**: network, AI responses, uploads, builds. Before the cut keep 0.3-0.6 s of the loading state so the jump reads as "then it finished".
- **Sites with their own smooth scrolling** (Lenis, Locomotive) can fight `scrollTo`. If the page lags or overshoots, turn the library off for the run (`rec.ev` its `destroy()` or `stop()`), or scroll with `rec.send("Input.dispatchMouseEvent", { type: "mouseWheel", x, y, deltaX: 0, deltaY })` in small steps.
- **Hover-only menus**: `rec.hover` the trigger, hold, then `rec.click` the item.
- **A page that never stops moving** is fine. A page that is completely still sends no frames, which is also fine: the clip holds the last one.

## Check the footage

`conform.mjs` prints one line per shot. Then look:

- `slow gaps` above about 5 in a shot with motion means the capture stuttered: close other apps and record that shot again (or use `standard` instead of `detail`).
- `STALLS` means a scroll or cursor glide took far longer than asked, so the page stopped painting for a while. The footage will jump: free some memory and record the shot again.
- `first frame took … ms` in `record.log` is the same trouble arriving early.
- `FAILED` means the shot threw: read `work/record.log`.
- Pull stills and read them. Every shot, at least start, middle and end:

```bash
ffmpeg -loglevel error -y -ss 3 -i work/footage/s04-request.mp4 -frames:v 1 -vf scale=960:-1 work/peek-s04-3s.jpg
```

Look for: the wrong page, a missing click (the UI did not change), a half-loaded image, an overlay, a banner, a real name or email, an empty state, the cursor parked over the thing being shown.

When the footage is right, stop the dev server if you started one, and remove the demo data you created.
