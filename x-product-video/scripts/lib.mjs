// Shared helpers for the /x-product-video scripts.
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

function findTool(name) {
  const env = process.env[name.toUpperCase() + "_PATH"];
  if (env && fs.existsSync(env)) return env;
  const probe = spawnSync(name, ["-version"], { stdio: "ignore" });
  if (!probe.error && probe.status === 0) return name;
  // This machine keeps FFmpeg under C:/Users/user/tools/ffmpeg/<build>/bin.
  const root = "C:/Users/user/tools/ffmpeg";
  if (fs.existsSync(root)) {
    for (const d of fs.readdirSync(root)) {
      const p = path.join(root, d, "bin", name + ".exe");
      if (fs.existsSync(p)) return p;
    }
    const flat = path.join(root, "bin", name + ".exe");
    if (fs.existsSync(flat)) return flat;
  }
  throw new Error(`${name} not found: put it on PATH or set ${name.toUpperCase()}_PATH`);
}

let ffmpegPath, ffprobePath;
export const ffmpegBin = () => (ffmpegPath ??= findTool("ffmpeg"));
export const ffprobeBin = () => (ffprobePath ??= findTool("ffprobe"));

/** Run ffmpeg quietly; throws with its error text. */
export function ffmpeg(args, { capture = false } = {}) {
  const r = spawnSync(ffmpegBin(), ["-hide_banner", "-y", ...(capture ? [] : ["-loglevel", "error"]), ...args], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0 && !capture) throw new Error(`ffmpeg failed: ${(r.stderr || "").trim().split("\n").slice(-4).join(" | ")}`);
  return r.stderr || "";
}

export function probe(file) {
  const out = execFileSync(ffprobeBin(), ["-v", "error", "-print_format", "json", "-show_format", "-show_streams", file], { encoding: "utf8" });
  return JSON.parse(out);
}

/** Parse "--key value" and "--flag" arguments; bare words go to _. */
export function args(argv = process.argv.slice(2)) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const next = argv[i + 1];
      if (next === undefined || next.startsWith("--")) out[a.slice(2)] = true;
      else { out[a.slice(2)] = next; i++; }
    } else out._.push(a);
  }
  return out;
}

/** ffmpeg concat lists want forward slashes and escaped quotes. */
export const listPath = (p) => path.resolve(p).replace(/\\/g, "/").replace(/'/g, "'\\''");
