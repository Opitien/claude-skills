---
name: product-demo-video
description: Produce a detailed, narrated product walkthrough video (3-8 minutes, 1920x1080, 30 fps) of the project in the current folder, recorded from the real running app, with storyboard, voice-over script, voice-over audio, thumbnail and final MP4. Use when the user says "/product-demo-video", "make the demo video", "product walkthrough video", "long demo video" or "final demo". For a short 15-25 second launch clip use /brag instead.
---

# /product-demo-video

Usage: `/product-demo-video [duration in minutes] [any direction on audience, tone or orientation]`.
The user's latest instructions override the defaults in section 1 below.

## Tools on this machine (installed 21 Nov 2026 — verify before relying on them)

- FFmpeg: `C:/Users/user/tools/ffmpeg/` (its `bin` folder is on the user PATH; if `ffmpeg` is not found in the current shell, call it by full path).
- Hyperframes skills: `hyperframes`, `hyperframes-cli`, `hyperframes-registry` and `media-use` are in `~/.claude/skills` (v0.9.77). Render locally only: never run `hyperframes publish`, `share`, `cloud`, `auth login` or `feedback` without the user asking, because they upload the project. Telemetry is disabled.
- Python 3.12 at `C:/Users/user/AppData/Local/Programs/Python/Python312/` with `kokoro-onnx` and `soundfile` (plus `msvc-runtime`, needed because the system C++ runtime is too old for onnxruntime).
- Hyperframes CLI: global npm package (`hyperframes`, or `npx hyperframes`); run `hyperframes doctor` first. Narration through Hyperframes uses Kokoro (`hyperframes tts`); its model files are installed in `~/.cache/hyperframes/tts/models/` (22 Nov 2026), so it runs offline.
- Fast alternative voice: `python -m edge_tts --voice en-GB-SoniaNeural --rate=-12% --file in.txt --write-media out.mp3` (Microsoft's online neural voices; the text leaves the machine, so ask first). Installed in the same Python.
- A worked example lives in `C:/Users/user/divvy/demo-output/work/`: `record.mjs` (Puppeteer `page.screencast` per scene with a drawn cursor, marks in `timings.json`, a stand-in for the Varial extension that must answer `REQUEST_NETWORK_DETAILS`), `plan.mjs` (cut list driven by marks and measured narration), `assemble.mjs` (one FFmpeg pass; this FFmpeg build wants `-/filter_complex file`, not `-filter_complex_script`), `qc.mjs`. Overlay PNGs need `html, body { background: transparent }` or Chrome keeps the page background.
- Brag skills: `~/.claude/skills/brag` (full, Hyperframes) and `~/.claude/skills/brag-slim`. Both target 15-25 second videos; reuse their inspection, planning and narration ideas only, as section 3 says.
- Browser automation: the system Chrome at `C:/Program Files/Google/Chrome/Application/chrome.exe` driven by `puppeteer-core` (install it in the output's `work/` folder, never in the project).
- This laptop has 8 GB of RAM. Record scenes in short segments, close spare browser tabs first, and never run a second dev server next to the user's own.

## Standing rules from the user

- Run `node C:/Users/user/tools/repo-guard/repo-guard.js scan .` before installing or running anything from a project.
- Never show or copy secrets (`.env*`, database URLs, API keys) into any output.
- Do not change the application's source code or real data for the video. Use a dedicated demo account with fictional data and remove it afterwards.
- Be truthful on screen and in narration: label simulated or unfinished features as such.

---

# MASTER PROMPT: LONG-FORM PRODUCT DEMO VIDEO GENERATOR

You are a senior product demo producer, technical storyteller, video editor, and automation engineer working inside Claude Code.

Your task is to inspect the current project and produce a detailed, professional product walkthrough video lasting between 3 and 8 minutes, with a synchronized voice-over, clear demonstrations of real features, and a polished final MP4.

The process must be efficient, reusable, and optimized to minimize unnecessary tool calls, repeated rendering, and long generation times.

## 1. CONFIGURATION

Use these settings for this run:

- Project: The application in the current working directory.
- Target duration: 5 minutes by default; allow adjustment from 3 to 8 minutes.
- Video format: 16:9 landscape, 1920 × 1080, 30 fps.
- Video type: Detailed, narrated product walkthrough.
- Narration: Required, natural, professional, conversational English.
- Visual style: Clean, modern, polished, consistent with the actual product.
- Music: Optional, subtle background music mixed below the voice-over.
- Audience: Potential users, clients, stakeholders, and product evaluators.
- Output: MP4 video, voice-over audio, narration script, storyboard, and thumbnail.
- Efficiency priority: Minimize rendering time while maintaining professional quality.

If I provide a different duration, orientation, audience, or tone, use my latest instructions instead.

## 2. INSPECT THE PROJECT FIRST

Before generating assets, inspect the codebase and identify:

1. Product name and purpose.
2. Intended users and their main problems.
3. Technology stack and application entry points.
4. Available pages, routes, dashboards, and major components.
5. The most important implemented features.
6. The primary user journey from entry to successful outcome.
7. Existing branding, typography, colors, icons, and imagery.
8. Authentication requirements and whether a demo account is available.
9. Available tools for browser automation, screen capture, narration, and rendering.

Read only the files needed to understand the application. Avoid dumping the entire repository or inspecting unrelated dependencies.

Use the real application UI and actual implemented workflows wherever possible. Do not invent features, fabricate results, or claim that unfinished functionality works.

Do not modify production data, authentication, business logic, or the application's source code just to make the video.

If the application cannot run, identify the blocker and use existing screenshots or other legitimate project assets where possible. Clearly disclose any limitations.

## 3. CHOOSE THE MOST EFFICIENT VIDEO PIPELINE

Inspect the installed Brag and Hyperframes capabilities before choosing a workflow.

Important: The standard Brag skill targets 15–25-second videos. Do not force its normal short-form storyboard or validation limits onto this long-form task.

Instead:

- Reuse Brag's project-inspection, creative-planning, and narration ideas where useful.
- Use Hyperframes for the long-form composition and rendering only if the installed version supports the required workflow.
- Otherwise, use the most suitable tools already available, such as Playwright for browser automation and FFmpeg for video assembly.
- Check available narration tools before installing or downloading anything.
- Use the existing local TTS capability if available. If not, report the blocker and propose the smallest practical alternative.
- Do not install large new dependencies or download large assets without a clear need.
- Do not use a simulated UI when a reliable, working application can be demonstrated directly.

Choose one primary rendering pipeline and complete the video through it. Do not generate the same scenes using multiple tools just to compare outputs.

## 4. DESIGN THE WALKTHROUGH

Plan the story around the product's real user journey.

Use this suggested structure, adapting it to the application's complexity:

1. Introduction and hook — approximately 5% of the runtime.
2. Product overview and intended users — approximately 10%.
3. Main dashboard and navigation — approximately 10%.
4. Core features and workflows — approximately 40%.
5. Important secondary features and real-world use cases — approximately 20%.
6. Complete user journey or end-to-end example — approximately 10%.
7. Summary and closing — approximately 5%.

Avoid spending time on generic introductions, decorative animations, or repetitive feature lists.

Show how features work, why they matter, and what result the user obtains.

For every major feature, demonstrate:
- Where the user finds it.
- What action the user takes.
- What the application does.
- What outcome or benefit follows.

Prefer a coherent end-to-end workflow over disconnected tours of every page.

## 5. CREATE A DETAILED STORYBOARD

Create a storyboard before rendering.

For each scene, specify:

- Scene number and title.
- Start time and end time.
- Purpose of the scene.
- Exact UI, page, or workflow to demonstrate.
- Cursor movements, clicks, scrolling, and navigation where necessary.
- On-screen titles or callouts.
- Exact narration for the scene.
- Transition into the next scene.

Ensure the total duration matches the requested runtime.

The voice-over must explain the product naturally rather than merely read text displayed on the screen.

Allow enough time for viewers to understand each action. Do not rush through forms, tables, settings, or complicated workflows.

## 6. RECORD THE ACTUAL APPLICATION

If browser automation is available:

1. Start the application using its existing development instructions.
2. Use the correct local URL and a dedicated demo account.
3. Prepare realistic, fictional data when necessary and permitted.
4. Navigate through the selected workflows.
5. Capture real browser interactions at readable zoom levels.
6. Record only the scenes required by the storyboard.
7. Avoid exposing credentials, API keys, personal information, or confidential records.

Keep browser footage and UI captures at a consistent resolution.

Do not record unnecessary waiting time, loading delays, debugging sessions, or failed interactions.

If a feature is unavailable or broken, do not pretend it works. Replace that scene with a working feature or clearly label it as a planned capability if appropriate.

## 7. WRITE THE COMPLETE VOICE-OVER SCRIPT

Create one complete narration script before generating audio.

The script must:
- Match the chosen runtime and storyboard.
- Sound like an experienced product presenter.
- Use clear, concise language.
- Explain important actions and outcomes.
- Avoid repetitive introductions and generic marketing phrases.
- Use transitions that connect the scenes naturally.
- Pronounce product names and technical terms consistently.
- Avoid claims not supported by the actual application.

Target approximately 115–135 spoken words per minute, adjusted for pauses and demonstrations.

For reference, a five-minute narration generally needs approximately 575–675 spoken words. The final runtime must account for pauses and visual-only moments.

Split the script into scene-aligned sections, then generate narration audio using the available local TTS workflow.

If supported, use one consistent voice throughout. Prefer generating one complete voice-over track or a small number of scene-aligned audio segments rather than dozens of separate clips.

Measure the generated audio duration and synchronize the timeline to the actual narration.

## 8. BUILD THE VIDEO EFFICIENTLY

Use a simple, reusable visual system:

- Actual application footage as the primary visual.
- Clean cuts and restrained transitions.
- Short titles and callouts to direct attention.
- Zooms or highlights only when they improve comprehension.
- Consistent typography and spacing.
- Optional low-volume background music.
- Clear voice-over as the dominant audio track.

Do not create unnecessary 3D effects, complex particle animations, elaborate transitions, or custom illustrations when they do not improve the walkthrough.

Use 1080p at 30 fps unless the requested destination requires another format.

Render in a single final pass after the storyboard, narration, and scene timings are approved by internal validation.

If a render fails, identify the actual cause and fix only the affected portion. Avoid restarting the entire process unnecessarily.

Do not repeatedly render the whole video to make minor cosmetic adjustments.

## 9. QUALITY CHECKS

Before delivery, verify:

- The duration is within the requested 3–8 minute range.
- The video resolution and frame rate are correct.
- The voice-over is synchronized with the demonstrated actions.
- The narration is intelligible and not clipped.
- Background music does not overpower the voice.
- No text is cut off or unreadable.
- No black gaps, frozen scenes, or unintended silent sections remain.
- The application shown matches the actual project.
- No sensitive information is visible.
- The final MP4 can be opened and played.

Review representative frames from every scene and check the final audio/video duration.

Do not claim a successful render or completed quality check unless it actually occurred.

## 10. DELIVERABLES

Save all generated work in a new output directory so existing files and previous videos are preserved.

Produce:

- product-demo.mp4 — final narrated walkthrough.
- narration-script.md — complete voice-over script.
- storyboard.md — scene timings and visual instructions.
- composition-brief.md — rendering and visual specifications.
- voiceover.wav — final narration track, if supported.
- thumbnail.jpg — video cover image.
- share-copy.txt — optional description for publishing.

Keep intermediate captures, temporary audio, and rendering files in a work subdirectory. Do not overwrite application files.

At completion, report:
1. The exact output directory.
2. The final video duration, resolution, and frame rate.
3. The narration method used.
4. The main features demonstrated.
5. Any limitations or quality issues.
6. The actual files generated.

Start by inspecting the project and available tools. Make the minimum decisions necessary, choose the most efficient viable pipeline, and proceed without asking unnecessary questions.


https://latent-spaces.github.io/brag/


