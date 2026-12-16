// Turns the render into the file that goes on X: 1920x1080, 30 fps, H.264 (High, yuv420p), AAC stereo
// 48 kHz, loudness around -14 LUFS, fast start. Optionally bakes a poster as frame 0, the frame X shows
// before the video plays.
//
//   node <skill-dir>/scripts/finalize.mjs --in <output>/work/render.mp4 --out <output>/<slug>-x.mp4
//        [--poster-at 3.2]   time of the strongest settled frame; it replaces frame 0 (no frame is added)
//        [--poster <output>/<slug>-poster.jpg]   where to save that frame (default: next to --out)
//        [--lufs -14] [--crf 18]
import fs from "node:fs";
import path from "node:path";
import { args, ffmpeg, probe } from "./lib.mjs";

const a = args();
if (!a.in || !a.out) { console.error("usage: finalize.mjs --in render.mp4 --out final.mp4 [--poster-at <s>] [--poster file.jpg] [--lufs -14] [--crf 18]"); process.exit(2); }
const IN = path.resolve(a.in), OUT = path.resolve(a.out);
const LUFS = Number(a.lufs ?? -14);
const info = probe(IN);
const hasAudio = info.streams.some((s) => s.codec_type === "audio");
const duration = Number(info.format.duration);

// Loudness: measure first, then apply the measured values, so the level is set without pumping.
let audioFilter = null;
if (hasAudio) {
  const log = ffmpeg(["-i", IN, "-vn", "-af", `loudnorm=I=${LUFS}:TP=-1.5:LRA=11:print_format=json`, "-f", "null", "-"], { capture: true });
  const m = log.match(/\{[\s\S]*?"input_i"[\s\S]*?\}/);
  if (m) {
    const j = JSON.parse(m[0]);
    audioFilter = Number.isFinite(Number(j.input_i))
      ? `loudnorm=I=${LUFS}:TP=-1.5:LRA=11:measured_I=${j.input_i}:measured_TP=${j.input_tp}:measured_LRA=${j.input_lra}:measured_thresh=${j.input_thresh}:offset=${j.target_offset}:linear=true,aresample=48000`
      : null; // silence measures as -inf: leave it alone
  }
}

const poster = a["poster-at"] !== undefined ? Number(a["poster-at"]) : null;
const posterFile = path.resolve(a.poster ?? OUT.replace(/\.mp4$/i, "-poster.jpg"));
const video = [];
let vf = "fps=30,scale=1920:1080:flags=lanczos,setsar=1,format=yuv420p";
if (poster !== null) {
  if (!(poster >= 0 && poster < duration)) { console.error(`--poster-at ${poster} is outside the video (${duration.toFixed(2)}s)`); process.exit(1); }
  ffmpeg(["-ss", String(poster), "-i", IN, "-frames:v", "1", "-q:v", "2", "-update", "1", posterFile]);
  // Frame 0 becomes the poster; every other frame and the audio stay where they were.
  video.push("-i", posterFile);
  vf = `[1:v]scale=1920:1080:flags=lanczos,setsar=1,format=yuv420p[p];[0:v]${vf}[v];[v][p]overlay=enable='eq(n,0)'[out]`;
}

ffmpeg([
  "-i", IN, ...video,
  ...(poster !== null ? ["-filter_complex", vf, "-map", "[out]"] : ["-vf", vf, "-map", "0:v:0"]),
  ...(hasAudio ? ["-map", "0:a:0", ...(audioFilter ? ["-af", audioFilter] : []), "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2"] : ["-an"]),
  "-c:v", "libx264", "-profile:v", "high", "-level", "4.2", "-preset", "slow", "-crf", String(a.crf ?? 18),
  "-maxrate", "12M", "-bufsize", "24M", "-g", "60", "-r", "30",
  "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
  "-movflags", "+faststart", "-t", duration.toFixed(3), OUT,
]);
const out = probe(OUT);
const v = out.streams.find((s) => s.codec_type === "video");
console.log(`${OUT}`);
console.log(`${v.width}x${v.height} ${v.codec_name} ${v.r_frame_rate} fps, ${Number(out.format.duration).toFixed(2)}s, ${(fs.statSync(OUT).size / 1048576).toFixed(1)} MB, audio ${hasAudio ? "aac" : "NONE"}${poster !== null ? `, poster from ${poster}s -> ${posterFile}` : ""}`);
