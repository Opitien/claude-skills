# Step 4: The edit file

`<output>/edit.json` is the film as data. `build-composition.mjs` turns it into the HyperFrames project and the SRT, so the subtitles in the video and in the file can never disagree. Change the film by changing this file and building again.

```bash
node <skill-dir>/scripts/build-composition.mjs --edit <output>/edit.json
```

## Example

```json
{
  "product": { "name": "Divvy", "tagline": "Split any payment, settle in one tap.", "logo": "work/assets/logo.svg" },
  "look": { "ground": "#0b0b12", "ink": "#ffffff", "accent": "#6e3ffa", "font": "Inter" },
  "music": { "file": "work/assets/music.mp3", "volume": 0.42, "start": 0, "fadeOut": 3, "credit": "Music: Sascha Ende, ende.app (CC BY 4.0)" },
  "timeline": [
    { "type": "shot", "shot": "s01-hero", "from": 0.8, "to": 11.5 },
    { "type": "shot", "shot": "s02-features", "from": 1.0, "to": 19.0, "transition": "dip",
      "camera": [
        { "at": { "mark": "split-card", "offset": -0.4 }, "to": { "mark": "split-card", "fit": 0.7 }, "duration": 0.9 },
        { "at": 12.5, "to": "wide", "duration": 0.8 }
      ] },
    { "type": "shot", "shot": "s04-request", "from": 0.5, "to": 17.0, "transition": "dip",
      "frame": { "mark": "form", "zoom": 1.3 },
      "camera": [ { "at": { "mark": "toast", "offset": -0.3 }, "to": "wide", "duration": 0.9 } ] },
    { "type": "end", "duration": 7 }
  ],
  "captions": [
    { "at": 0.6, "text": "Divvy splits any payment across your team." },
    { "at": { "shot": "s02-features", "mark": "split-card" }, "text": "Every share is tracked. Nobody chases anybody." },
    { "at": { "shot": "s04-request", "mark": "form", "offset": 0.3 }, "text": "Create a request in seconds." }
  ],
  "labels": [
    { "at": { "shot": "s04-request", "mark": "new-button" }, "text": "Split payments", "corner": "top-right" }
  ],
  "end": { "line": "Split any payment, settle in one tap." }
}
```

Paths are relative to the output folder (or absolute). Files are copied into `composition/assets/`.

## Fields

**`product`**: `name` (required), `tagline`, `logo` (the product's own file: SVG or PNG; never redrawn).

**`look`**: `ground`, `ink`, `muted`, `accent` (CSS colours), `font` (a family HyperFrames bundles: Inter, Montserrat, Outfit, Nunito, Oswald, Poppins, Roboto, Open Sans, Lato, Space Mono, IBM Plex Mono, JetBrains Mono, EB Garamond, Playfair Display and a few more), `radius`.

**`captionStyle`** (optional): `size` (46), `bottom` (84, px from the bottom edge), `background`, `color`, `weight`.

**`music`**: `file`, `volume` (0.35-0.5 without voice), `start` (seconds into the track: skip a quiet intro), `fadeIn`, `fadeOut`, `credit` (printed small on the closing screen; required for the bundled tracks).

**`timeline`**: the segments in order. The film's length is their sum.

| Segment | Fields |
| --- | --- |
| `{ "type": "shot" }` | `shot` (an id in `work/shots.json`), `from` and `to` (seconds in the clip; default the whole clip), `speed` (default 1; 1.15-1.5 to tighten a long scroll, never on typing), `frame` (where the camera starts: a camera target, default `"wide"`), `camera` (moves, below), `transition` (`"dip"`: rise from the ground colour over 0.3 s; default is a cut), `out` (`"dip"`: fade to the ground at the end), `as` (a second name, when one shot is used twice) |
| `{ "type": "title" }` | `duration` (2.6), `title` (default: the product name), `subtitle`, `kicker`, `logo: false`, `size`, `background` |
| `{ "type": "end" }` | `duration` (7). The closing screen; always last. |

**Camera moves**, inside a shot: `{ "at", "to", "duration", "ease" }`.

- `at`: a number is a time in the clip, the same clock as `from`, `to` and the marks in `shots.json`. Or `{ "mark": "name", "offset": -0.3 }`: relative to a mark. Start a push about 0.3 s before the action it frames.
- `to`: `"wide"`, or `{ "mark": "name", "zoom": 1.35 }` (centre on a marked element), or `{ "mark": "name", "fit": 0.7 }` (zoom until the element fills 70% of the frame), or `{ "x": 0.3, "y": 0.5, "zoom": 1.3 }` (a point, as fractions of the frame).
- `duration` 0.7-1.1 s, `ease` `"power2.inOut"` by default.
- The camera never shows the picture's edge, so a target near a border is framed as close to centre as the frame allows.
- Zoom is capped where the footage would go soft: 1.25x for `standard`, `compact` and `wide` shots, about 1.68x for `detail` shots. The build prints a note when it caps a move: record that shot with `detail`, or accept the smaller push.

**`captions`**: the subtitles. `{ "at", "text", "duration" }`.

- `at`: a number is a time in the film. `{ "shot": "s04-request", "mark": "form", "offset": 0.3 }` or `{ "shot": "s04-request", "t": 6.2 }` ties it to the footage, so it stays in sync when you retime the edit. `{ "segment": "seg03", "t": 1 }` addresses a title or end segment by position.
- `duration`: leave it out and the build gives 0.9 s plus 0.33 s per word. A line is shortened if the next one arrives, and the build fails if that leaves it under a second.
- The build prints a note for a line that is too long for a phone or too short to read. Fix the line; do not ignore the note.

**`labels`**: feature annotations. `{ "at", "text", "duration" (3.2), "corner" }` with `corner` one of `top-left`, `top-right`, `bottom-left`, `bottom-right`. Choose the corner the UI leaves empty in that shot.

**`end`**: `name` (default: the product name), `line` (default: the tagline), and the standing lines `credit` ("Built by Opitien Ejiro"), `availability` ("Open to frontend engineering contracts, product collaborations and startup opportunities."), `url` ("https://opitien.xyz"). Leave the standing lines out unless the user asks for different wording.

## Working out the times

1. Read `work/shots.json`: each shot's `duration`, its `marks` (name and time) and its `cuts`.
2. Set `from` just before the shot's first meaningful frame and `to` 0.8-1.5 s after its last result settles. A recorded shot starts with up to a second of stillness; trim it.
3. Add the segments up and compare with the target. Too long: tighten holds first, then drop the weakest shot. Do not speed footage up to make everything fit.
4. Aim subtitles and labels at marks, not at film times, wherever the footage decides the moment.
5. Build. It prints the total, the share of the film under subtitles, and its notes, and writes `work/timeline.json` with every absolute time.

## After building

`composition/` is an ordinary HyperFrames project and can be edited by hand or in the HyperFrames desktop app: a custom overlay, a different title treatment, a second audio lane. Building again overwrites `index.html` and `compositions/*.html`, so make structural changes in `edit.json` first and hand edits last, and list any hand edits in the production summary. If you hand-edit a subtitle, change `edit.json` too or the SRT goes stale.
