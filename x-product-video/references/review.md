# Steps 7 and 8: Review, correct, deliver

A render that exits cleanly proves nothing about the film. Nothing is final until you have looked at the exported file itself.

## What you can and cannot check

You can read frames and measurements. You cannot watch motion or hear sound. So:

- Judge stills from `work/qc/` (they come from the exported MP4, not from the composition).
- Judge motion from numbers: move durations, scroll speeds, hold lengths, and pairs of frames close together.
- Judge sound from measurements: loudness, peak, silence.
- Say in the summary that the film was reviewed from frames and measurements, and ask the user to watch it once with sound before posting.

## The review

Run `qc.mjs` (see `assemble.md`), then read every image it wrote, in this order.

**1. `first-5s.jpg`: the opening, every half second.**
- Frame 0 is the poster: the product, its name readable, nothing mid-animation.
- Something real is moving by 0.5 s. The name has been on screen long enough to read by 2 s.
- The first subtitle is in by 3 s and says what the product is.
- Would this stop a thumb in a feed with the sound off?

**2. `sheet-NN.jpg`: the whole film, one frame every 2 s.**
- The story reads from the sheet alone: what it is, it working, the depth, the close.
- No two neighbouring frames are the same view doing nothing (a dead stretch). No black frames, no blank or half-loaded page.
- Every frame is the right product screen. No dev tools, browser UI, overlay, cookie banner, error toast or console.
- No secret, real name, email or internal URL anywhere. Read small text for this, not just the layout.
- The camera: after each push the subject is centred and whole; nothing important is cropped by the frame.
- The cursor is visible in interaction shots and not sitting on top of the thing being shown.
- At least a third of the frames show the product responding to an action.
- Shrink a sheet in your mind to a phone: can the main text of each frame still be read?

**3. `captions-NN.jpg`: one frame per subtitle, in SRT order.**
- The text on the frame matches the SRT line with that number, word for word.
- Each subtitle describes what is on screen in that frame, not the shot before or after.
- It does not cover the control in use, the result, or the product's own key text. It is inside the frame with margin.
- Spelling, product name capitalisation, punctuation.

**4. `seams.jpg`: either side of every cut.**
- No flash frame, no black frame, no leftover subtitle or label from the previous shot.
- The page size does not jump between shots that should match.

**5. `qc.json` and the printed lines.**
- Zero failures.
- `nothing moves from…`: a hold over 2.5 s outside the closing screen. Trim it, add a move, or accept it only if the frame needs the reading time.
- `black from…`: only acceptable inside a dip, and under half a second. (A product with a near-black background triggers this falsely; check the sheet.)
- Loudness near -14 LUFS, peak under -1 dBTP, no silence inside the film.
- `subtitle N shows…`: too short to read.
- Duration within 60-90 s unless the user asked otherwise.

**6. The closing screen** (the last frames of the last sheet).
- Product name, positioning line, "Built by Opitien Ejiro", the availability line, opitien.xyz, and the music credit if a bundled track was used. All spelled right, none clipped.
- It holds at least 4 s after the last line lands.

**7. Truth.** Compare the film with the inspection notes: every feature shown exists and behaved as shown; anything simulated or in test mode says so on screen.

## Correcting

| Problem | Fix |
| --- | --- |
| Wrong moment, dead stretch, pacing | `from`, `to`, `speed`, segment order in `edit.json` |
| Camera framing | The move's `to` (use `fit`, or another mark); record the shot with `detail` if soft |
| Subtitle wording, timing, overlap | `captions` in `edit.json` (never the composition alone: the SRT comes from this file) |
| Something wrong inside the footage | Record that shot again: `node record.mjs <id>`, `conform.mjs --only <id>` |
| Sound level | `music.volume`, then `finalize.mjs` again |
| Poster | `finalize.mjs --poster-at <another time>` (no new render needed) |

Then build, check, render, finalize and run `qc.mjs` again, and review the new stills. A text or timing change needs a new render; a poster or loudness change needs only `finalize.mjs`. Budget for one correction pass: it is normal. Stop when a fresh viewer would notice nothing wrong, not when it is perfect to the frame.

Write `work/review.md`: what you checked, what you found, what you changed, and what you chose to leave.

## x-post.txt

The post that goes with the video. Written as Opitien, first person, to founders, engineering teams and people who hire.

- The first line says what the product is or does, concretely. It is what shows above the video.
- Then one or two things worth noticing in the build: an interaction, a workflow, a technical choice visible in the film.
- Then availability, plainly, and the link.
- Under 280 characters for the main version. No "excited to share", "thrilled", "game-changer", no emoji walls, at most two hashtags, and none is fine.
- Only claims the film shows. No numbers that are not real.

Give three things in the file:

```text
POST (≤280)
Built Divvy: split any payment across a team and settle in one tap.

Requests, live share tracking and a dashboard that updates as people pay. Next.js, TypeScript, Stripe test mode.

Open to frontend contracts and product collaborations → https://opitien.xyz

ALTERNATIVE (shorter, link in a reply)
…

REPLY
Built by me, design to deploy. Portfolio and contact: https://opitien.xyz
Music: Sascha Ende, ende.app (CC BY 4.0)

ALT TEXT
A 90-second walkthrough of Divvy: the landing page, creating a split payment request, and the live dashboard.
```

Count the characters of the main post (a link counts as 23) and write the count beside it.

## production-summary.md

One page:

```markdown
# <Product>: X presentation video

**Output:** C:/Users/user/x-videos/<slug>/<slug>-x.mp4 · 1920x1080 · 30 fps · H.264/AAC · 87.4 s · 41 MB · -14.1 LUFS
**Story:** one sentence.
**Shown:** the features and workflows, in order.
**Recorded from:** http://localhost:3000 (production build) with a demo account; data fictional.
**Simulated or test mode:** … (or "nothing")
**Left out, and why:** …
**Music:** track and credit.
**Review:** frames and measurements checked on <date>; fixes made; what remains. Not watched or heard by a person yet.
**To change it:** edit `edit.json`, then build, render, finalize (commands).
**Files:** the five deliverables.
```

## Before you report

- The five deliverables are in the output folder, and `storyboard.md` matches the film as delivered.
- The `.srt` was written by the same build as the render you exported.
- The dev server you started is stopped, the recording Chrome is closed, demo data you created is removed.
- Nothing was written into the project folder.

Tell the user: the folder, the duration and what the film shows, the angle in one sentence, what was simulated or left out, that it should be watched once with sound before posting, and how to re-cut it.
