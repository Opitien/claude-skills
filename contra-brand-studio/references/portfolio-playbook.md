# Portfolio playbook

How to write and art-direct a Contra project. The reader is a founder or a prospective client who may know nothing about software. The impression to leave: this person builds interesting, polished digital products.

## Project page template

Write every project to this shape in `portfolio-projects.md`. Keep the whole page short enough to read in about a minute.

```markdown
## <Project name>

**One line:** <memorable, concrete, under about 12 words>

**Overview:** <2-3 sentences: what it is and why it exists>

**What it does:** <3-5 short bullets, each something a user can do>

**Who it is for:** <one sentence>

**The need:** <the problem, in the user's terms, 1-2 sentences>

**Highlights:** <the 3-4 most interesting features, each one line>

**What makes it distinctive:** <1-2 sentences on the experience, not the code>

**My role:** <accurate; only what is established>

**Status:** <Live / Beta / In development / Test mode, with a date>

**Links:** <live site, store listing, demo>

**Media, in upload order:**
1. cover - <file>
2. motion - <file> - <what it shows>
3. shot 1 - <file> - <caption>
4. shot 2 ...

**Contra fields:** <roles, tools, tags to select; see contra-platform.md>
```

"Tools" and tags are the one place on a project where technology names belong, because Contra uses them for search. Keep them out of the prose.

### Writing the one-liner

It should let a stranger picture the product. Name what it is and the benefit, in ordinary words. Test: could it describe a competitor just as well? If yes, it is too generic; add the specific thing.

### Writing "My role"

State what the user did, at the level that is established: for example "Designed and built the web app" only when both are true. If others contributed, say what the user's part was. If it is not established, ask before publishing and leave a visible `TODO: confirm role` in the draft.

### Status wording

Say it plainly and without apology: "Live", "In private beta", "In active development; the screens shown are from the working build", "Runs on Stellar testnet". An honest status line reads as confidence.

## The asset kit

Per project, in `assets/<project>/`:

| File | What it is |
| --- | --- |
| `cover.png` | The project cover: the image that has to stop the scroll |
| `thumb.png` | Thumbnail crop that still reads at small size |
| `motion.mp4` | One very short clip, about 6-10 seconds, loopable, no audio needed |
| `shot-01.png` to `shot-04.png` | Four selected screenshots |
| `source/` | Raw captures, untouched |
| `build/` | HTML/CSS/SVG compositions and scripts used to make the above |

Check `contra-platform.md` for the current cover and media specifications before exporting. As of December 2026 Contra recommends 1600 x 1200 (4:3): build masters at 3200 x 2400 and downscale, and frame screenshots on the same 4:3 canvas so the project page reads as a set. Keep the untouched captures in `source/`.

### Covers

The cover has one job: make someone stop and open the project. One strong idea per cover.

- Lead with the real product: a real screen, a real component, or the product's own mark. Decoration supports it and never competes.
- One focal point. Product name set with intent. A lot of quiet space.
- Colour, type and mood come from the product's own identity, pushed further than the product itself would dare.
- It must still read as a small card in a grid. Check it at about 400 px wide before calling it done.

### Screenshots

Four per project, chosen as a set that tells the product's story: usually the first impression, the core action, the richest screen, and one detail that shows care. Not four views of the same page.

- Real captures only, from the live product or the working build, with realistic content on screen. Empty states and lorem ipsum undersell the work; if the product needs data to look alive, use its own demo or seed data and say so in the inventory.
- Capture at high density (2x or 3x). Desktop around 1440-1920 wide; mobile at a current phone viewport.
- Presentation framing (a background, a device or browser frame, a caption) is allowed. Altering what the interface shows is not.
- Hide anything personal or secret: emails, keys, real customer data.

### The motion clip

Use motion where it adds value: an interaction, a transition, a flow that a still cannot show. If a product has nothing that moves well, a slow, considered pan across real screens is better than invented animation.

- 6 to 10 seconds, loops cleanly, makes sense muted.
- One idea. A single flow or a single moment, not a tour.
- Built from real recorded interaction or real screens.
- The video skills on this machine do the heavy lifting: read `hyperframes` first for the render contract, use the recorder approach from `x-product-video` for real interaction capture, and `media-use` if any media is needed. Keep it far shorter and quieter than those skills' defaults; this is a portfolio loop, not a launch film.
- Export MP4 (H.264), and a GIF or WebM only if `contra-platform.md` says the project page needs it.

## Art direction

The four projects are a set made by one person with taste, and four different products. Hold both.

**What stays constant (the system):** the quality bar, generous spacing, restraint, the way screenshots are framed and captioned, export sizes, and the order of media. Record these in `visual-guidelines.md`.

**What changes (the personality):** palette, typography, composition, rhythm and motion style, each taken from the product itself.

| Product | Starting point for the personality (confirm against the real brand) |
| --- | --- |
| Payce | Energy and momentum. Bold, physical, consumer. Motion should feel like movement. |
| Encirco | Clarity and trust. Calm, orderly, reassuring; a process made simple. |
| Domayne | Precision and depth. Technical elegance, dense information made calm. |
| Aforapay | Confidence and flow. Clean fintech; money moving without friction. |

These are directions to test against what the products really look like. If a product's actual identity points elsewhere, follow the product.

The feel to aim for across all of it: premium, modern, minimal but expressive, editorial. The feel to avoid: generic device-mockup templates, stock gradients, busy collages, anything that looks auto-generated.

### Making and checking visuals

Compositions are built as HTML/CSS/SVG and rendered to PNG with a headless browser, so they are reproducible and editable; keep the sources in `build/`. Image generation may be used for abstract backgrounds or textures only, never for anything resembling an interface.

Look at every exported image before reporting it done. Open the file, check it at full size and at thumbnail size, and fix what is weak. A cover that has not been looked at is not finished.

## Order on the profile

Decided in Stage 2 and recorded in `brand-direction.md`. Default logic: lead with the project that is both the most finished and the most striking; put the second strongest last, since first and last are remembered; make sure neighbours contrast in colour and type of product.
