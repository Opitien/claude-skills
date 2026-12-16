// Turns the recorder's frames into constant 30 fps clips the composition can use.
//
//   node <skill-dir>/scripts/conform.mjs --work <output>/work [--only s03-pay] [--fps 30] [--crf 14]
//
// For every <work>/frames/<shot>/frames.json it writes <work>/footage/<shot>.mp4 (silent H.264, real
// timing, off-camera waits removed) and updates <work>/shots.json:
//   { "<shot>": { file, duration, frames, width, height, marks: [{ name, t, box?, px? }], cuts: [t...] } }
// Mark and cut times are seconds from the start of the clip, so they can be used as they are.
import fs from "node:fs";
import path from "node:path";
import { args, ffmpeg, listPath, probe } from "./lib.mjs";

const a = args();
if (!a.work) { console.error("usage: conform.mjs --work <output>/work [--only <shot>] [--fps 30] [--crf 14]"); process.exit(2); }
const WORK = path.resolve(a.work);
const FPS = Number(a.fps ?? 30);
const CRF = String(a.crf ?? 14);
const CUT = 1 / FPS; // a cut shows its last frame for one frame, then jumps
const framesRoot = path.join(WORK, "frames");
const outDir = path.join(WORK, "footage");
fs.mkdirSync(outDir, { recursive: true });
const indexFile = path.join(WORK, "shots.json");
const index = fs.existsSync(indexFile) ? JSON.parse(fs.readFileSync(indexFile, "utf8")) : {};

const shots = fs.readdirSync(framesRoot).filter((d) => fs.existsSync(path.join(framesRoot, d, "frames.json")) && (!a.only || a.only === d)).sort();
if (!shots.length) { console.error(`no recorded shots under ${framesRoot}`); process.exit(1); }

for (const id of shots) {
  const dir = path.join(framesRoot, id);
  const meta = JSON.parse(fs.readFileSync(path.join(dir, "frames.json"), "utf8"));
  const { frames, end } = meta;
  const TS = meta.timeScale ?? 1; // recorded in slow motion: play it back that much faster
  if (frames.length < 2) { console.error(`${id}: only ${frames.length} frame(s); record it again`); process.exitCode = 1; continue; }

  // Each frame shows until the next one arrives. Across a cut the wait collapses to one frame.
  const starts = []; // edited start time of every frame
  const cuts = [];
  let at = 0;
  let list = "";
  frames.forEach((f, i) => {
    const next = frames[i + 1];
    const d = next ? (next.cut ? CUT : Math.max(0.001, (next.t - f.t) / TS)) : Math.max(CUT, Math.min(2, (end - f.t) / TS));
    starts.push(at);
    if (next?.cut) cuts.push(+(at + d).toFixed(3));
    at += d;
    list += `file '${listPath(path.join(dir, f.file))}'\nduration ${d.toFixed(5)}\n`;
  });
  list += `file '${listPath(path.join(dir, frames.at(-1).file))}'\n`; // the last duration needs a following entry
  const listFile = path.join(outDir, `${id}.txt`);
  fs.writeFileSync(listFile, list);

  // Raw clock time -> edited clip time.
  const toClip = (t) => {
    let i = frames.length - 1;
    while (i > 0 && frames[i].t > t) i--;
    const next = frames[i + 1];
    const span = next ? (next.cut ? 0 : next.t - frames[i].t) : end - frames[i].t;
    return +Math.max(0, starts[i] + Math.min(Math.max(0, t - frames[i].t), Math.max(0, span)) / TS).toFixed(3);
  };

  const w = meta.size.width - (meta.size.width % 2);
  const h = meta.size.height - (meta.size.height % 2);
  const file = path.join(outDir, `${id}.mp4`);
  ffmpeg([
    "-f", "concat", "-safe", "0", "-i", listFile,
    "-vf", `fps=${FPS},scale=${w}:${h}:flags=lanczos,setsar=1,format=yuv420p`,
    "-c:v", "libx264", "-preset", "medium", "-crf", CRF, "-g", String(FPS / 2), "-bf", "0",
    "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
    "-an", "-movflags", "+faststart", file,
  ]);
  const v = probe(file).streams.find((s) => s.codec_type === "video");
  const duration = +Number(v.duration ?? probe(file).format.duration).toFixed(3);

  // How smooth was the capture? Long gaps while something moves show up as judder.
  const gaps = frames.slice(1).map((f, i) => (f.cut ? 0 : (f.t - frames[i].t) / TS));
  const slow = gaps.filter((g) => g > 0.07 && g < 0.4).length; // 70-400 ms: likely a dropped frame, not a hold
  index[id] = {
    file: `footage/${id}.mp4`, duration, frames: Number(v.nb_frames ?? Math.round(duration * FPS)),
    width: v.width, height: v.height, viewport: meta.viewport,
    marks: meta.marks.map((m) => ({ ...m, t: toClip(m.t) })), cuts,
    capture: { frames: frames.length, timeScale: TS, slowGaps: slow, stalls: meta.stalls ?? 0 }, failed: meta.failed ?? null,
  };
  console.log(`${id.padEnd(22)} ${duration.toFixed(2).padStart(6)}s  ${v.width}x${v.height}  ${frames.length} captured, ${slow} slow gaps, ${cuts.length} cuts, ${meta.marks.length} marks${meta.stalls ? `  ${meta.stalls} STALLS: record it again` : ""}${meta.failed ? "  FAILED: " + meta.failed : ""}`);
}
fs.writeFileSync(indexFile, JSON.stringify(index, null, 2));
console.log(`wrote ${indexFile}`);
