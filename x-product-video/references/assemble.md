# Steps 5 and 6: Assemble, render, export

The film is assembled in HyperFrames: recorded clips as `<video>` elements, each inside a wrapper the timeline scales and moves (the camera), with subtitles, annotations, title cards and the closing screen as sub-compositions, and the music as one `<audio>`.

This skill is its own workflow. From the HyperFrames skills use the contract (`hyperframes/SKILL.md`), `references/format.md` and `references/motion.md` when you hand-edit, and the CLI. Skip their storyline, `SPEC.md`, `usage`, `history`, `feedback`, `events` and sign-in steps: the storyboard and `edit.json` replace the planning, and nothing is uploaded.

## Music

Choose it before building, in this order:

1. **The user's track**, as given.
2. **The HeyGen catalog** only if `hyperframes auth status` says signed in. It is not set up here; do not start a sign-in. Mention it once in the summary as an option.
3. **A bundled track** from `~/.claude/skills/brag/assets/music/` ("Happy Beats / Business Moves" by Sascha Ende, CC BY 4.0):

| File (`happy-beats-business-moves-…`) | Length | Fits |
| --- | --- | --- |
| `vol-1-by-ende-dot-app.mp3` | 2:44 | any length |
| `vol-12-by-ende-dot-app.mp3` | 1:58 | any length |
| `vol-9-by-ende-dot-app.mp3` | 1:54 | any length |
| `vol-11-by-ende-dot-app.mp3` | 1:28 | films up to about 85 s |
| `vol-10-by-ende-dot-app.mp3` | 1:00 | 60 s films only |

Copy the chosen file to `work/assets/music.mp3` and set `music.credit` to `"Music: Sascha Ende, ende.app (CC BY 4.0)"`: the licence requires the credit, and the closing screen prints it. Repeat it in the production summary.

Which bundled track: you cannot hear them, so measure. `hyperframes beats <file> --json` gives tempo and strong beats, and each track has a cue sheet in `brag/assets/music/cues/`. Prefer the calmer tempo for a serious product. If a track has a quiet intro, set `music.start` to its first strong bar. Where it costs nothing, let a chapter cut land within 0.15 s of a strong beat; never bend the story to the beat.

Do not synthesise music in code, and do not deliver silent without saying so.

Level: `volume` 0.35-0.5 with no voice, about 0.14 under narration. `finalize.mjs` sets the overall loudness to -14 LUFS.

## Build and check

```bash
node <skill-dir>/scripts/build-composition.mjs --edit <output>/edit.json
cd <output>/composition
hyperframes check --json > ../work/check.json 2> ../work/check.log
```

Read `work/check.json`: `ok` must be `true`. Fix every error. Weigh every warning:

| Warning | What to do |
| --- | --- |
| `first_frame_empty` | Expected when the film opens on a title card or a fade: `finalize.mjs --poster-at` puts a poster on frame 0. |
| `line_unread` | A line leaves before it can be read: lengthen it or shorten the text. |
| `text_below_floor` | Text under 28 px: raise it. |
| `text_occluded`, overlap findings | A subtitle or label sits on something: move it in time or to another corner. |
| contrast findings | Use the `suggestedColor`, or the scrim. |

Do not pipe `check` or `render` through `head` or `tail`: closing the pipe kills the run. Send output to a file.

## Look before rendering

Snapshots cost seconds; a render costs minutes.

```bash
hyperframes snapshot --at 0.5,2,5,12,20,33,47,58,70,84
```

The PNGs land in `composition/.hyperframes/artifacts/snapshots/`. Take the times from `work/timeline.json`: the middle of every segment, a moment inside every camera move and at its end, every subtitle, every label, and the closing screen once everything is in. Read them all and fix what is wrong now:

- A camera push that crops the thing it was meant to show, or lands on empty space.
- A subtitle over the control being used; a label over the UI.
- Soft footage after a push (record that shot with `detail`).
- The closing screen: every line present, nothing clipped, the URL readable.

## Render

One render, in the background, with its output in a log:

```bash
cd <output>/composition
hyperframes render --quality looks -o ../work/render.mp4 > ../work/render.log 2>&1
```

Run it as a background command and wait for `Render complete` (or `Render failed`) in `work/render.log`. On this machine a 90 s film takes about 5-6 minutes, and the CLI can stay open for a few minutes after the file is written: once the log says complete and `ffprobe` reads the file, carry on.

Use `--quality draft` only for a look at motion you cannot judge from stills. If a render fails, read the log, fix the cause, and render again; do not fall back to a different pipeline halfway.

Nothing else should be running: close the recording Chrome and stop the dev server first.

## Export for X

```bash
node <skill-dir>/scripts/finalize.mjs --in <output>/work/render.mp4 --out <output>/<slug>-x.mp4 --poster-at <t> --poster <output>/<slug>-poster.jpg
```

`--poster-at` is the time of the strongest settled frame: the product's best view with the name readable, usually a second or two in. It replaces frame 0 (no frame is added, sync is unchanged) and is saved to `--poster`.

The file it writes:

| | |
| --- | --- |
| Container | MP4, fast start |
| Video | H.264 High, yuv420p, 1920x1080, 30 fps, CRF 18 capped at 12 Mbps |
| Audio | AAC, stereo, 48 kHz, 192 kbps, about -14 LUFS, true peak under -1.5 dB |
| Limits | X accepts up to 512 MB and 2:20 for standard accounts; a 90 s film is around 20-60 MB |

Then:

```bash
node <skill-dir>/scripts/qc.mjs --video <output>/<slug>-x.mp4 --timeline <output>/work/timeline.json --out <output>/work/qc
```

Zero failures is the gate. The warnings and the stills are the material for the review.

## Hand edits and extras

When the film needs something `edit.json` cannot express, edit the composition after the last build:

- **A different camera path** (a pan across a wide dashboard): add tweens on `#cam-segNN` in `index.html`'s timeline. Animate the wrapper, never the `<video>`.
- **A highlight on a control**: add a clip to `compositions/labels.html` positioned from the mark's `px` box in `shots.json` (already in 1920x1080 pixels; multiply through the camera's scale and offset if the shot is pushed in). A thin outline or a soft spotlight; no pulsing rings.
- **Ready-made pieces**: `hyperframes catalog --json` (`/hyperframes-registry`) before hand-building any named effect.
- **Narration**: `hyperframes tts`, one `<audio id="voice">` on its own lane, the music at 0.14, and subtitles retimed to the spoken words (`hyperframes/references/captions.md`).

Follow the contract: timed elements have `class="clip"`, `data-start`, `data-duration`; use `fromTo`; no CSS `transform` on an element GSAP moves; every `<audio>` has an `id`. Run `check` again after any hand edit.
