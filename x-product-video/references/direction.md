# Step 2: Story, storyboard and direction

## The house style

Every film from this skill looks like it came from the same studio: the product full-frame, a calm confident camera, one line of text at a time, music underneath, and the same closing screen. What changes per product is the palette, the type and the story.

- **Picture.** The real product, full-bleed at 1920x1080. No browser frame, no device mockup, no floating window on a gradient.
- **Colour and type.** The ground colour, accent and typeface of title cards, subtitles and the closing screen come from the product: its darkest or lightest brand surface as the ground, its primary colour as the accent. HyperFrames bundles Inter, Montserrat, Outfit, Poppins, Space Mono, Playfair Display and others by name; use the product's face if it is one of them, otherwise the nearest, or ship the font file (`hyperframes/references/format.md`, Fonts).
- **Motion.** Eased in and out, never linear, never bouncing. Most of the film is the product's own motion; the camera adds emphasis.
- **Text.** Subtitles bottom centre, annotations in a free corner, both in the same face.
- **Sound.** One music track, low. No voice unless asked. No sound effects by default.

## Finding the story

A film that walks the page from top to bottom is a recording. A story has a claim and a proof. Write one sentence before any shot:

> **[Product] lets [who] [do what] without [the pain].**

Then the film is: show the claim, show the product delivering it, show that it is well made, and say who made it. Choose the three to five features that prove the sentence. A beautiful section that does not prove it is left out.

Ways in, pick the one the product earns:

- **The result first.** Open on the finished thing (the paid invoice, the deployed site, the filled dashboard), then show how little it took.
- **One task, start to finish.** Follow a single job through the product. Best for apps with one strong workflow.
- **The promise, then the proof.** Hero claim, then each claim on the landing page demonstrated in the real app. Best for a site plus an app.
- **The craft tour.** For a marketing site or a design-led product: the film is about how it feels, section by section, with the interactions as the events.

## Structure

The default for 90 seconds. Adapt it to the product; do not fill slots that the product does not have.

| Time | Beat | What happens |
| --- | --- | --- |
| 0-5 s | **Open** | Product name and the most striking real view, already moving. |
| 5-15 s | **Promise** | What it does and for whom: the hero, or the product's best screen, with the one-sentence claim as subtitles. |
| 15-45 s | **Position** | The landing page's strongest sections, visual identity, how the product presents itself. Scroll with purpose and stop at what matters. |
| 45-65 s | **Proof** | Real interactions and workflows: two or three features in use, start to result. |
| 65-80 s | **Depth** | The application interface, dashboard or the richest product experience: data, navigation, detail. |
| 80-90 s | **Close** | The closing screen. |

Adjustments:

- **App with no landing page:** Open, Promise (5 s), then Proof and Depth take 60 s between them.
- **Marketing site with no app:** Position grows to about 40 s and Proof is the site's own interactions (navigation, tabs, toggles, forms, a responsive beat with the `mobile` viewport). There is no Depth beat; do not invent one.
- **Under 90 s:** shorten Position first. The closing screen never drops below 6 s.

The film should feel like it gets closer: wide views early, details in the middle, the whole product again before the close.

## The first five seconds

On X a video starts muted in a feed, and most people decide in about two seconds. So:

- Frame 0 is a poster, not black: `finalize.mjs` bakes the strongest settled frame into it.
- By 0.5 s something real is on screen and moving. By 2 s the product name has been read.
- Two openings that work: a **cold open** on the product's best moment (a hero animating, a dashboard filling) with the name as the first subtitle; or a **title card** of at most 2 s (name and one line) that cuts straight into the product. Prefer the cold open when the hero is strong.
- The first subtitle lands before 3 s and says what the product is, not "introducing".

## Demonstrate, do not describe

For each chosen feature, plan the shot as an action with a result:

1. **Where** the user finds it (a glance, not a tour).
2. **The action**: a click, typing, a drag, a selection.
3. **The response**: what the product does.
4. **The result**, held long enough to read.

Worth filming when the product has them: navigation and page transitions, menus and dropdowns, dialogs, forms with live validation, sign-in or onboarding (with a demo account), dashboard navigation, charts that respond to a filter or a hover, payment or transaction flows in test mode, search and filtering, live updates, theme switching, a responsive layout, and micro-interactions that show care.

A payments product shows a payment being requested. An infrastructure product shows a deploy or a configuration being made, if the project can do it. If the action cannot be performed for real, leave it out.

## Camera

Treat the viewport as a camera with three distances:

- **Wide**: the whole view. Establishes where we are. Every chapter starts or ends here.
- **Medium**: one region (a panel, a form, a card row), about 1.2-1.35x.
- **Close**: one component, 1.4-1.5x. Needs a shot recorded with the `detail` viewport to stay sharp.

Rules:

- **Motivated.** Push in because something is about to happen there; pull out because the result affects the whole view. No drift for its own sake.
- **Arrive early, then hold.** The camera lands 0.2-0.4 s before the click and stays still while the UI responds. Never move during typing or while a result is appearing.
- **Speed.** A push or pull takes 0.7-1.1 s, `power2.inOut`. A scroll runs at about 500-900 px/s with ease in and out, and stops at a section, never between two.
- **Variety.** Do not repeat the same move on consecutive shots: alternate scroll, hold, push, cut. A film of identical slow zooms looks generated.
- **Pauses.** After each result, 0.8-1.5 s of stillness so it can be read. Nothing held longer than about 4 s without a change, except the closing screen.
- **Scroll is the page's own.** Record the scroll in the browser (the product's scroll-linked motion plays). The camera (zoom and position) is added in the edit, aimed at marks from the recording.
- **Horizontal movement** comes from the product (carousels, tabs, side panels) or from a camera pan between two regions of a wide dashboard, never from sliding the page off screen.

## Text on screen

**Subtitles** tell the story. With no narration they are the script.

- One line at a time, bottom centre, at most about 60 characters, sentence case, a full stop.
- Each holds 0.9 s plus 0.33 s per word, with at least 0.3 s of clear screen before the next.
- They say what the picture cannot: the benefit, the reason. Not "this is the dashboard".
- Total subtitle time is about 40-60% of the film. Leave stretches where the product speaks for itself.
- They sit over the product, so check each against what is underneath it: if a subtitle would cover the button being clicked, move the subtitle in time, or raise it with `captionStyle.bottom`.

**Annotations** name a feature the moment it appears: "Split payments", "Live deploy logs", "Role-based access". Two to four words, in a corner the UI leaves free, 3 s each, three to six in the whole film. Not on the same beat as a new subtitle.

Examples of the register: "One interface. Everything connected." "Create and manage payment requests." "Monitor deployments in real time." "Split payments across multiple recipients."

Write every line from the product's own copy and behaviour. No "revolutionary", "seamless", "next-generation", "excited to".

## Sound

- **Music**: one track for the whole film, modern and unobtrusive, sitting low (`volume` 0.35-0.5 with no voice). It starts with the picture and fades under the closing screen. Sources and credits are in `assemble.md`.
- **Narration** only when the user asks: under 150 words for 90 s, written to complement the picture, generated with `hyperframes tts`, with the music at about 0.14 under it and subtitles taken from the spoken words.
- **Sound effects**: none by default. If the user wants them, a soft click on real cursor clicks only (`hyperframes/references/sound.md`).

## storyboard.md

Write it before recording, and update it at the end so it matches the film as delivered.

```markdown
# <Product>: X presentation storyboard

**One sentence:** <Product> lets <who> <do what> without <pain>.
**Type:** site + app · **Target:** 90 s · **Audience:** founders, engineering teams, potential clients
**Features shown:** 1. … 2. … 3. …
**Left out, and why:** …

## Inspection notes
(the eleven answers from inspect.md)

## Look
Ground #0b0b12 · accent #6e3ffa · type Inter · music: <track>, <feel>

## Shots

| # | Time | Beat | Shot id | Screen and action | Camera | Subtitle | Annotation |
|---|------|------|---------|-------------------|--------|----------|------------|
| 1 | 0.0-4.5 | Open | s01-hero | Home, hero animates in | wide, hold | "Payments for teams that split everything." | |
| 2 | 4.5-11.0 | Promise | s01-hero | scroll to "How it works" | scroll, stop on the three steps | "Request, split and settle in one place." | |
| 3 | … | Proof | s04-request | /app/requests: New request, fill amount, add two recipients, send | push to the form before typing; pull wide on the toast | "Create a request in seconds." | Split payments |

## Recording notes
Viewport per shot, the account used, data seeded, waits to cut, things to hide.
```
