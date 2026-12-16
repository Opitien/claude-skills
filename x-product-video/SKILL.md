---
name: x-product-video
description: Produce a premium 60-90 second product presentation video for X (Twitter) from a web app or website - real recorded interactions, camera moves, subtitles, feature annotations, music and a closing screen with the developer credit - plus storyboard, SRT, X post and production summary. Use when the user says "/x-product-video", "X video", "Twitter video", "product presentation video", "showcase video", "product showcase" or wants to show a product they built to clients and founders on X. For a 15-25 second launch clip use /brag; for a 3-8 minute narrated walkthrough use /product-demo-video.
---

# /x-product-video

A sub-skill of the video stack on this machine. It directs and produces one thing: a cinematic product presentation, about 90 seconds, 1920x1080, made from the real product and built to be posted on X.

You are the director, the motion designer and the person demonstrating the product. A viewer who has never heard of it should, in one viewing, understand what it does, see it work, and recognise the quality of the build.

## Invocation

```
/x-product-video <project folder or URL> [anything else in plain language]
```

| Input | Default |
| --- | --- |
| Project name | read from the project |
| Project folder, URL, or an app already running | the current folder, if it is a project |
| Description | found by inspecting |
| Features to prioritise | chosen by you: the 3-5 strongest |
| Visual preferences (tone, colours, music, pace) | taken from the product's own identity |
| Duration | 90 s (allowed 60-90) |
| Narration | off (subtitles carry the story); on only when asked |

The user's latest instructions override every default here. Ask a question only when the answer changes the film and cannot be found: which of two products in a folder, or a login you were not given. Otherwise decide and say what you decided in the summary.

## Output folder

Everything goes in `C:/Users/user/x-videos/<slug>/`, outside the project, so nothing lands in its repo. If that folder already holds a finished run and the user is not revising it, use `<slug>-YYYY-MM-DD-HHmm`. Never write into the project folder and never change its files.

```text
x-videos/<slug>/
  <slug>-x.mp4            final video
  <slug>-poster.jpg       frame 0 of the video, the thumbnail
  <slug>.srt              subtitles
  storyboard.md           story, shot list, timings
  x-post.txt              the post that goes with the video
  production-summary.md   what was made, how, and its limits
  edit.json               the edit as data: source of the composition and the SRT
  composition/            the HyperFrames project (editable)
  work/                   record script, frames, footage, renders, review stills
```

## Tools on this machine (checked 4 Dec 2026 - verify before relying on them)

- **This skill's scripts** in `<skill-dir>/scripts/` (`<skill-dir>` is the folder holding this file): `recorder.mjs` (drives Chrome and records shots), `conform.mjs` (frames to 30 fps clips), `build-composition.mjs` (edit.json to a HyperFrames project and the SRT), `finalize.mjs` (X export), `qc.mjs` (measurements and review stills). Node only, no installs. All five were run end to end on this machine.
- **Chrome**: `C:/Program Files/Google/Chrome/Application/chrome.exe`, driven headless over the DevTools protocol with a throwaway profile and software rendering. The real-time screencast gives about 40 frames a second at 1920x1080 here, enough for 30 fps, and about 26 at 2880x1620. With GPU rendering this Chrome sometimes takes 20 s to deliver a first frame and then plays animations in slow motion, so the recorder turns the GPU off unless told otherwise.
- **HyperFrames 0.9.77**: global `hyperframes` CLI; skills `hyperframes`, `hyperframes-cli`, `hyperframes-registry`, `media-use` in `~/.claude/skills`. A 90 s film renders in roughly 5-6 minutes. Render locally only: never run `publish`, `share`, `cloud`, `auth login` or `feedback` unless the user asks, because they upload the project. Skip the skills' usage beacons (`events`), `usage` and `history` steps.
- **FFmpeg**: `C:/Users/user/tools/ffmpeg/ffmpeg-master-latest-win64-gpl/bin/` (the scripts find it themselves).
- **Music**: five bundled tracks in `~/.claude/skills/brag/assets/music/` (Sascha Ende, CC BY 4.0, credit required). The HeyGen catalog needs a sign-in that is not set up.
- **Narration, only when asked**: `hyperframes tts` (Kokoro, offline; models in `~/.cache/hyperframes/tts/models/`).
- **8 GB of RAM**, often with under 1 GB free: check free memory before recording and ask the user to close what they can if it is under about 1.5 GB. One Chrome at a time, shots recorded one after another, no second dev server next to the user's own, and never a render while a recording runs.
- A worked recording of a real app (login, chat, forms, a wallet) is in `C:/Users/user/nomipay-demo-video/work/record.mjs`. `recorder.mjs` is that script made general.

## Standing rules

- Before installing or running anything from a project: `node C:/Users/user/tools/repo-guard/repo-guard.js scan <project>`. A CRITICAL finding stops the run; report it. Never execute obfuscated code.
- Never read, show or copy secrets (`.env*`, keys, database URLs). Nothing secret or personal on screen: real customer rows, emails, tokens, internal URLs. Use a demo account with fictional data and remove what you created.
- Do not change the project's source or its real data. Hiding a dev overlay through the recorder (`rec.hide`) is fine: it changes the film, not the project.
- Only what exists. No invented features, numbers, testimonials or screens. A marketing site with no app gets no dashboard scene. A simulated or test-mode step is labelled as such on screen.
- Money, messages and anything that leaves the app: test mode or a sandbox only. If the only path is a real transaction or a real email, film up to the confirmation and stop.
- Do not call a video final before you have looked at it (step 7).

## Workflow

Each step has a reference. Read it when you reach the step, not before.

### 1. Inspect - `references/inspect.md`

Scan the project with repo-guard, read what explains it, then open it in the browser and look at every screen you might film. Decide whether it is a marketing site, an app, or both.

**Gate:** you can answer the eleven questions in `inspect.md` from what you saw, and you have a still of every screen you plan to use.

### 2. Story and storyboard - `references/direction.md`

Pick one story, the 3-5 features that prove it, and write `storyboard.md`: beats, shots, what the camera does, every subtitle and annotation, the music. Times add up to the target.

**Gate:** `storyboard.md` exists; each shot names a real screen and a real interaction; the first five seconds are planned in detail.

### 3. Record - `references/record.md`

Write `work/record.mjs` with the recorder and film the shots, each a few seconds longer than the storyboard needs. Then `conform.mjs`.

**Gate:** every shot is in `work/shots.json` with no `failed` flag, and you have looked at stills from each clip: right screen, no overlay, no secret, cursor visible, nothing half loaded.

### 4. Edit - `references/edit-format.md`

Write `edit.json`: the order of shots with their in and out points, camera moves aimed at recorded marks, subtitles, annotations, music and the closing screen.

**Gate:** `build-composition.mjs` runs without an error and its notes are dealt with.

### 5. Assemble - `references/assemble.md`

Build the HyperFrames project, pick the music, run `hyperframes check`, and look at snapshots before rendering.

**Gate:** `hyperframes check --json` reports `ok: true` with zero errors, and snapshots from every segment look right.

### 6. Render and export - `references/assemble.md`

One render to `work/render.mp4`, then `finalize.mjs` for the X file with the poster baked into frame 0.

**Gate:** `<slug>-x.mp4` exists and `qc.mjs` reports zero failures.

### 7. Review and correct - `references/review.md`

Read every review sheet `qc.mjs` wrote and judge the film against the checklist. Fix what fails in `edit.json` or the recording, rebuild, render again, review again.

**Gate:** `work/review.md` lists what you checked, what you fixed, and nothing open that a viewer would notice.

### 8. Deliver - `references/review.md`

Write `x-post.txt` and `production-summary.md`, confirm the five deliverables are in the output folder, and report.

## Creative laws

- **A story, not a scroll.** The film answers "what is this, why does it matter, does it really work" in that order. Top-to-bottom page order is not a story.
- **The product performs.** At least a third of the runtime is the product doing something: a form filled, a filter applied, a payment requested, a chart responding. A camera drifting over a still page is not a demonstration.
- **Three to five features, shown well.** Leave the rest out.
- **Every move has a reason.** The camera goes where the action is, arrives before it happens, and holds while the UI responds. No two consecutive shots move the same way.
- **Readable on a phone.** Most of X is watched on one. Text the viewer must read is at least 28 px in the 1080p frame; a subtitle holds about 0.3 s per word plus a beat.
- **Few words.** One subtitle at a time, under about 60 characters. Annotations are names, not sentences, and there are at most six in a film. Words on screen never repeat what the UI already says in large type.
- **The first five seconds earn the rest.** Product name and the most striking real view, moving, by second two. No logo sting, no slow fade from black.
- **Restraint.** Cuts by default, a dip to the ground colour between chapters, nothing else. No glitch, no 3D tilt, no particle fields, no browser chrome, no dev tools.
- **Specific.** Use the product's own words, colours and type. "Streamline your workflow" is banned.
- **Honest.** If it was simulated, say so on screen. If something did not work, it is not in the film.

## Closing screen

Always the last segment, 6-8 seconds, visually quiet. `build-composition.mjs` fills it from `edit.json` with these defaults, which stay unless the user changes them:

- Product name, and one line of positioning in the product's own words.
- **Built by Opitien Ejiro**
- Open to frontend engineering contracts, product collaborations and startup opportunities.
- **opitien.xyz** (the post carries the full link, https://opitien.xyz)

## Deliverables

1. `<slug>-x.mp4`: 1920x1080, 30 fps, H.264, AAC, 60-90 s.
2. `storyboard.md`: the story and the shot sequence as filmed.
3. `<slug>.srt`: the subtitles, timed to the final cut.
4. `x-post.txt`: the post.
5. `production-summary.md`: a short account of the production.

Finish by telling the user the output folder, the video's duration and what it shows, the creative angle in one sentence, anything simulated or left out and why, and that the composition can be re-cut by editing `edit.json` and building again.
