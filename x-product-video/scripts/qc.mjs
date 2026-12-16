// Checks a rendered film against the X spec and produces the stills a review needs. It measures and
// lays frames out; judging them is the reviewer's job (references/review.md).
//
//   node <skill-dir>/scripts/qc.mjs --video <output>/<slug>-x.mp4 [--timeline <output>/work/timeline.json] [--out <output>/work/qc]
//
// Writes into --out:
//   sheet-NN.jpg        contact sheets, one frame every ~2 s, each stamped with its time
//   captions-NN.jpg     one frame per subtitle, taken while it is on screen, in SRT order
//   first-5s.jpg        the opening, one frame every 0.5 s
//   seams.jpg           the frames either side of every cut between segments
//   qc.json             every measurement below
// Exit code 1 when a hard requirement fails.
import fs from "node:fs";
import path from "node:path";
import { args, ffmpeg, probe } from "./lib.mjs";

const a = args();
if (!a.video) { console.error("usage: qc.mjs --video final.mp4 [--timeline work/timeline.json] [--out work/qc]"); process.exit(2); }
const VIDEO = path.resolve(a.video);
const OUT = path.resolve(a.out ?? path.join(path.dirname(VIDEO), "work", "qc"));
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
const timeline = a.timeline && fs.existsSync(a.timeline) ? JSON.parse(fs.readFileSync(a.timeline, "utf8")) : null;

const info = probe(VIDEO);
const v = info.streams.find((s) => s.codec_type === "video");
const au = info.streams.find((s) => s.codec_type === "audio");
const duration = Number(info.format.duration);
const [fn, fd] = v.r_frame_rate.split("/").map(Number);
const fps = fn / fd;
const sizeMb = fs.statSync(VIDEO).size / 1048576;
const fails = [], warns = [];
const need = (ok, msg) => { if (!ok) fails.push(msg); };
const want = (ok, msg) => { if (!ok) warns.push(msg); };

need(v.width === 1920 && v.height === 1080, `resolution is ${v.width}x${v.height}, not 1920x1080`);
need(v.codec_name === "h264", `video codec is ${v.codec_name}, not H.264`);
need(v.pix_fmt === "yuv420p", `pixel format is ${v.pix_fmt}, not yuv420p`);
need(Math.abs(fps - 30) < 0.01, `frame rate is ${fps.toFixed(3)}, not 30`);
need(!!au, "no audio stream");
if (au) need(au.codec_name === "aac", `audio codec is ${au.codec_name}, not AAC`);
need(/mp4|mov/.test(info.format.format_name), `container is ${info.format.format_name}`);
need(duration <= 140, `duration ${duration.toFixed(1)}s is past X's 2:20 limit for standard accounts`);
want(duration >= 55 && duration <= 95, `duration ${duration.toFixed(1)}s is outside the 60-90 s target`);
need(sizeMb <= 512, `file is ${sizeMb.toFixed(0)} MB, over X's 512 MB limit`);
const frames = Number(v.nb_frames);
if (frames) want(Math.abs(frames - Math.round(duration * fps)) <= 2, `frame count ${frames} does not match duration x fps (${Math.round(duration * fps)}): frames were dropped or added`);

// ---- Picture: black stretches and frozen stretches ----------------------------------------------------
const pic = ffmpeg(["-i", VIDEO, "-an", "-vf", "blackdetect=d=0.4:pix_th=0.06,freezedetect=n=-55dB:d=2.5", "-f", "null", "-"], { capture: true });
const black = [...pic.matchAll(/black_start:([\d.]+) black_end:([\d.]+)/g)].map((m) => ({ start: +m[1], end: +m[2] }));
const fStart = [...pic.matchAll(/freeze_start: ([\d.]+)/g)].map((m) => +m[1]);
const fEnd = [...pic.matchAll(/freeze_end: ([\d.]+)/g)].map((m) => +m[1]);
const frozen = fStart.map((s, i) => ({ start: s, end: fEnd[i] ?? duration })).filter((f) => f.end - f.start >= 2.5);
for (const b of black) warns.push(`black from ${b.start.toFixed(2)}s to ${b.end.toFixed(2)}s`);
// The closing screen is meant to hold; anything else that stands still for 2.5 s+ is a dead stretch.
const endStart = timeline?.segments.find((s) => s.type === "end")?.start ?? duration - 6;
for (const f of frozen) if (f.start < endStart - 0.5) warns.push(`nothing moves from ${f.start.toFixed(1)}s to ${f.end.toFixed(1)}s (${(f.end - f.start).toFixed(1)}s): add a camera move, trim it, or cut`);

// ---- Sound: loudness, peak, silence -------------------------------------------------------------------
let loud = null, silences = [];
if (au) {
  const log = ffmpeg(["-i", VIDEO, "-vn", "-af", "loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json", "-f", "null", "-"], { capture: true });
  const m = log.match(/\{[\s\S]*?"input_i"[\s\S]*?\}/);
  if (m) { const j = JSON.parse(m[0]); loud = { lufs: Number(j.input_i), truePeak: Number(j.input_tp), range: Number(j.input_lra) }; }
  const sil = ffmpeg(["-i", VIDEO, "-vn", "-af", "silencedetect=noise=-45dB:d=1.5", "-f", "null", "-"], { capture: true });
  const sS = [...sil.matchAll(/silence_start: ([\d.]+)/g)].map((x) => +x[1]);
  const sE = [...sil.matchAll(/silence_end: ([\d.]+)/g)].map((x) => +x[1]);
  silences = sS.map((s, i) => ({ start: s, end: sE[i] ?? duration }));
  if (loud) {
    want(Number.isFinite(loud.lufs), "the audio track is silent");
    if (Number.isFinite(loud.lufs)) {
      want(loud.lufs >= -17 && loud.lufs <= -12.5, `loudness is ${loud.lufs} LUFS; aim for about -14 (run finalize.mjs)`);
      want(loud.truePeak <= -0.9, `true peak is ${loud.truePeak} dBTP; keep it at -1 or lower`);
    }
  }
  for (const s of silences) if (s.end - s.start > 1.5 && s.start < duration - 1) warns.push(`silence from ${s.start.toFixed(1)}s to ${s.end.toFixed(1)}s`);
}

// ---- Captions: reading time and overlaps --------------------------------------------------------------
if (timeline?.captions?.length) {
  timeline.captions.forEach((c, i) => {
    const words = c.text.split(/\s+/).length, shown = c.end - c.start;
    want(shown >= 0.7 + words * 0.28, `subtitle ${i + 1} "${c.text}" shows ${shown.toFixed(1)}s for ${words} words`);
    const next = timeline.captions[i + 1];
    if (next) need(c.end <= next.start + 0.001, `subtitles ${i + 1} and ${i + 2} overlap`);
    need(c.end <= duration + 0.05, `subtitle ${i + 1} runs past the end of the video`);
  });
  const first = timeline.captions[0].start;
  want(first <= 6, `the first subtitle arrives at ${first.toFixed(1)}s: the opening 5 seconds say nothing`);
} else if (timeline) warns.push("the timeline has no subtitles");

// ---- Stills -------------------------------------------------------------------------------------------
const FONT = ["C:/Windows/Fonts/segoeuib.ttf", "/System/Library/Fonts/Helvetica.ttc", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"].find((f) => fs.existsSync(f));
const tmp = path.join(OUT, "tmp");
fs.mkdirSync(tmp, { recursive: true });
let k = 0;
function still(t, label, width = 640) {
  const file = path.join(tmp, `${String(k++).padStart(4, "0")}.jpg`);
  const tt = Math.max(0, Math.min(duration - 0.05, t));
  const text = `${label ?? tt.toFixed(1) + "s"}`.replace(/[:'\\%]/g, " ");
  const draw = FONT ? `,drawtext=fontfile='${FONT.replace(":", "\\:")}':text='${text}':x=10:y=10:fontsize=22:fontcolor=white:box=1:boxcolor=black@0.7:boxborderw=6` : "";
  ffmpeg(["-ss", tt.toFixed(3), "-i", VIDEO, "-frames:v", "1", "-vf", `scale=${width}:-2${draw}`, "-q:v", "3", "-update", "1", file]);
  return file;
}
function sheet(files, name, cols) {
  const rows = Math.ceil(files.length / cols);
  const list = path.join(tmp, `${name}.txt`);
  fs.writeFileSync(list, files.map((f) => `file '${f.replace(/\\/g, "/")}'\nduration 1`).join("\n"));
  const out = path.join(OUT, `${name}.jpg`);
  ffmpeg(["-f", "concat", "-safe", "0", "-i", list, "-vf", `tile=${cols}x${rows}:padding=6:color=0x202020`, "-frames:v", "1", "-q:v", "3", "-update", "1", out]);
  return out;
}
const sheets = [];
const step = duration > 40 ? 2 : 1;
const times = [];
for (let t = step / 2; t < duration; t += step) times.push(t);
for (let i = 0, p = 1; i < times.length; i += 12, p++) sheets.push(sheet(times.slice(i, i + 12).map((t) => still(t)), `sheet-${String(p).padStart(2, "0")}`, 3));
const opening = [];
for (let t = 0; t < Math.min(5, duration); t += 0.5) opening.push(still(t, undefined, 480));
sheets.push(sheet(opening, "first-5s", 5));
if (timeline?.captions?.length) {
  const caps = timeline.captions.map((c, i) => still(c.start + Math.min(0.9, (c.end - c.start) / 2), `${i + 1}  ${c.start.toFixed(1)}s`, 960));
  for (let i = 0, p = 1; i < caps.length; i += 6, p++) sheets.push(sheet(caps.slice(i, i + 6), `captions-${String(p).padStart(2, "0")}`, 2));
}
if (timeline?.segments?.length > 1) {
  const seams = timeline.segments.slice(1).flatMap((s) => [still(s.start - 2 / fps, `${s.id} -2f`, 480), still(s.start + 1 / fps, `${s.id} +1f`, 480), still(s.start + 0.2, `${s.id} +0.2s`, 480)]);
  for (let i = 0, p = 1; i < seams.length; i += 12, p++) sheets.push(sheet(seams.slice(i, i + 12), `seams${p > 1 ? "-" + p : ""}`, 3));
}
fs.rmSync(tmp, { recursive: true, force: true });

const report = {
  video: VIDEO, duration, width: v.width, height: v.height, fps, videoCodec: v.codec_name, pixFmt: v.pix_fmt,
  audioCodec: au?.codec_name ?? null, sizeMb: +sizeMb.toFixed(1), bitrateMbps: +(Number(info.format.bit_rate) / 1e6).toFixed(2),
  loudness: loud, black, frozen, silences, fails, warns, sheets: sheets.map((s) => path.basename(s)),
};
fs.writeFileSync(path.join(OUT, "qc.json"), JSON.stringify(report, null, 2));
console.log(`${v.width}x${v.height} ${v.codec_name}/${au?.codec_name ?? "no audio"} ${fps} fps, ${duration.toFixed(2)}s, ${sizeMb.toFixed(1)} MB${loud ? `, ${loud.lufs} LUFS, peak ${loud.truePeak} dBTP` : ""}`);
for (const f of fails) console.log(`FAIL  ${f}`);
for (const w of warns) console.log(`warn  ${w}`);
console.log(`${fails.length} failures, ${warns.length} warnings. Stills to read: ${OUT}`);
console.log("Measured, not watched: now read every sheet (references/review.md).");
process.exit(fails.length ? 1 : 0);
