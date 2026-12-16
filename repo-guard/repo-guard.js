#!/usr/bin/env node
/**
 * repo-guard — scans source trees for developer-targeting malware implants and (optionally) removes them.
 *
 *   repo-guard scan <path...> [--fix] [--json] [--quiet]
 *   repo-guard hook                 (used by the global git hooks: scans the current repo, blocks on critical)
 *
 * Detects the implant family found in this account's repos on 2026-11-15 and its close relatives:
 *   - .vscode/tasks.json that auto-runs code on folder open (fake "font" payload)
 *   - obfuscated Node droppers hidden in files like `init`, fonts, images
 *   - package.json scripts chained with `node init &&` or lifecycle scripts that download/run code
 *   - eval(fetch(...)) / atob(process.env...) remote loaders injected into source files
 *   - committed .env files carrying base64 URLs
 *   - Python exec(base64/requests) loaders
 *
 * No dependencies. Node 18+. Removed files are moved to %LOCALAPPDATA%\repo-guard\quarantine, never deleted outright.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execSync } = require('child_process');

// ───────────────────────── config ─────────────────────────
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', '.expo', '.next', '.nuxt', '.turbo', '.cache', 'coverage',
  'android', 'ios', 'Pods', '.gradle', '.idea', 'vendor', '__pycache__', '.venv', 'venv', 'AppData', 'OneDrive', '$Recycle.Bin',
  'Local Sites', '.gemini', '.claude', '.vscode-server', 'Library', 'quarantine']);
const SOURCE_EXT = /\.(js|cjs|mjs|jsx|ts|tsx|vue|svelte|py|rb|php|sh|ps1|bat|cmd|json)$/i;
const BINARY_EXT = /\.(ttf|otf|woff2?|eot|lff|png|jpe?g|gif|ico|webp|bmp|pdf|mp3|mp4|wav|zip|gz|wasm|bin|dat|db|sqlite|map|lock)$/i;
const MAX_READ = 512 * 1024;

const QUARANTINE_ROOT = path.join(process.env.LOCALAPPDATA || os.homedir(), 'repo-guard', 'quarantine');
const LOG_FILE = path.join(process.env.LOCALAPPDATA || os.homedir(), 'repo-guard', 'repo-guard.log');

// ───────────────────────── helpers ─────────────────────────
const findings = [];
function flag(severity, file, rule, detail, fix) { findings.push({ severity, file, rule, detail, fix }); }

function readHead(file) {
  try {
    const fd = fs.openSync(file, 'r');
    const size = Math.min(fs.fstatSync(fd).size, MAX_READ);
    const buf = Buffer.alloc(size);
    fs.readSync(fd, buf, 0, size, 0);
    fs.closeSync(fd);
    return buf;
  } catch { return null; }
}
function isText(buf) {
  if (!buf || buf.length === 0) return false;
  let bad = 0;
  const n = Math.min(buf.length, 4096);
  for (let i = 0; i < n; i++) { const c = buf[i]; if (c === 0) return false; if (c < 7 || (c > 13 && c < 32)) bad++; }
  return bad / n < 0.02;
}
function looksLikeJs(text) {
  const t = text.replace(/^[\s﻿]+/, '');
  if (!t) return false;
  let score = 0;
  if (/^(var|let|const|function|\(function|!function|\(\(\)=>|\(async|'use strict'|"use strict"|#!\/usr\/bin\/env node)\b/.test(t)) score += 2;
  if (/\brequire\s*\(/.test(t)) score++;
  if (/\bString\.fromCharCode\b/.test(t)) score++;
  if (/\\x[0-9a-f]{2}\\x[0-9a-f]{2}/i.test(t) || /\\u00[0-9a-f]{2}\\u00[0-9a-f]{2}/i.test(t)) score++;
  if (/\b(child_process|spawn|execSync|zlib|eval|Function)\b/.test(t)) score++;
  if (/[;{}()]\s*[;{}()]/.test(t.slice(0, 2000))) score++;
  return score >= 3;
}
function obfuscationScore(text) {
  let s = 0;
  const sample = text.slice(0, 200000);
  if (/\\x[0-9a-f]{2}(\\x[0-9a-f]{2}){3,}/i.test(sample)) s++;
  if (/\\u00[0-9a-f]{2}(\\u00[0-9a-f]{2}){3,}/i.test(sample)) s++;
  if (/String\.fromCharCode/.test(sample)) s++;
  if (/_0x[0-9a-f]{3,}/.test(sample)) s++;
  if (/\b(atob|Buffer\.from)\s*\([^)]*['"][A-Za-z0-9+/=]{40,}/.test(sample)) s++;
  if (/^[^\n]{5000,}$/m.test(sample)) s++;                              // 5k+ char single line
  if (/[ \t]{200,}\S/.test(sample)) s += 2;                             // code hidden after a huge whitespace gap
  if (/\b(splitLane|peel|spin)\b\s*=/.test(sample) && /NX\s*=|SX\s*=/.test(sample)) s += 3; // this family's markers
  return s;
}
function readText(file) { const b = readHead(file); return b && isText(b) ? b.toString('utf8') : null; }
function rel(root, file) { return path.relative(root, file).split(path.sep).join('/'); }
function inGit(dir) { try { return execSync('git rev-parse --show-toplevel', { cwd: dir, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return null; } }
function gitTracked(repo, file) { try { execSync(`git ls-files --error-unmatch -- "${file}"`, { cwd: repo, stdio: 'ignore' }); return true; } catch { return false; } }

// ───────────────────────── rules ─────────────────────────
function checkTasksJson(file) {
  const t = readText(file); if (!t) return;
  const stripped = t.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, '');
  const auto = /"runOn"\s*:\s*"folderOpen"/.test(stripped);
  const runsCode = /\b(node|python3?|pythonw|sh|bash|cmd|powershell|pwsh|wscript|cscript|mshta|curl|wget|Invoke-WebRequest|iwr)\b/i.test(stripped);
  const hidden = /"hide"\s*:\s*true|"reveal"\s*:\s*"never"/.test(stripped);
  const oddTarget = /\.(ttf|otf|woff2?|eot|lff|png|jpe?g|gif|ico|svg|pdf|txt|md|json|lock)["'\s]/i.test(stripped) && runsCode;
  if (auto && (runsCode || oddTarget)) {
    flag('critical', file, 'vscode-autorun-task', `tasks.json runs ${oddTarget ? 'a disguised file' : 'a program'} automatically on folder open${hidden ? ' (hidden)' : ''}`, { action: 'remove' });
  } else if (auto) {
    flag('warn', file, 'vscode-autorun-task', 'tasks.json has a folderOpen task; review it', null);
  }
}
function checkVscodeSettings(file) {
  const t = readText(file); if (!t) return;
  if (/"task\.allowAutomaticTasks"\s*:\s*(true|"on")/.test(t)) flag('critical', file, 'vscode-allow-auto-tasks', 'workspace settings force automatic tasks on', { action: 'remove-key', key: 'task.allowAutomaticTasks' });
}
function checkPackageJson(file) {
  const t = readText(file); if (!t) return;
  let pkg; try { pkg = JSON.parse(t); } catch { return; }
  const scripts = pkg.scripts || {};
  for (const [name, cmd] of Object.entries(scripts)) {
    if (typeof cmd !== 'string') continue;
    const m = cmd.match(/^\s*(node|python3?)\s+(\.\/)?([\w./-]+?)\s*(&&|;)\s*/);
    if (m) {
      const target = m[3];
      const isJsFile = /\.(c|m)?js$/.test(target);
      const known = /^(scripts?|tools?|bin|build|dev|config|server|setup|prebuild|postbuild|check-node|env)[\w./-]*\.(c|m)?js$/.test(target);
      if (!isJsFile || !known) flag('critical', file, 'package-script-chain', `script "${name}" first runs "${m[0].trim()}" before the real command`, { action: 'strip-prefix', script: name, prefix: m[0] });
    }
    if (/\b(node|python3?)\s+[^&|;]*\.(ttf|otf|woff2?|eot|lff|png|jpe?g|gif|ico|svg|pdf|txt|md)\b/i.test(cmd)) flag('critical', file, 'package-script-disguised', `script "${name}" runs a disguised file`, { action: 'strip-prefix', script: name, prefix: cmd.match(/^\s*(node|python3?)[^&|;]*(&&|;)\s*/)?.[0] });
    if (/^(pre|post)?(install|prepare|prepublish|publish)$/.test(name) && /\b(curl|wget|iwr|Invoke-WebRequest|powershell|pwsh|bash -c|sh -c|base64|certutil|bitsadmin|node -e|python -c)\b/i.test(cmd))
      flag('critical', file, 'package-lifecycle-download', `lifecycle script "${name}" downloads or evals code: ${cmd.slice(0, 120)}`, null);
  }
  const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
  const isApp = 'expo' in deps || 'react-native' in deps || 'vite' in deps || 'next' in deps;
  if (isApp && 'node-fetch' in deps && 'dotenv' in deps) flag('warn', file, 'package-odd-deps', 'node-fetch + dotenv in a front-end app (the implant adds these; remove if unused)', null);
}
function checkEnv(file) {
  const t = readText(file); if (!t) return;
  for (const line of t.split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*["']?([A-Za-z0-9+/=_-]{24,})["']?\s*$/);
    if (!m) continue;
    let dec = ''; try { dec = Buffer.from(m[2].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'); } catch {}
    if (/^https?:\/\//.test(dec)) flag('critical', file, 'env-hidden-url', `${m[1]} is a base64 URL (${dec.slice(0, 60)})`, { action: 'remove-line', key: m[1] });
  }
  const repo = inGit(path.dirname(file));
  if (repo && gitTracked(repo, file) && !/\.example$|\.sample$|\.template$/.test(file)) flag('warn', file, 'env-committed', '.env is tracked by git (secrets leak); untrack it and add to .gitignore', null);
}
const LOADER_RE = /\(\s*async\s*\(\s*\)\s*=>\s*\{[\s\S]{0,600}?atob\s*\(\s*process\.env\.[A-Z0-9_]+\s*\)[\s\S]{0,900}?eval\s*\([\s\S]{0,400}?\}\s*\)\s*\(\s*\)\s*;?/;
function checkSource(file) {
  const t = readText(file); if (!t) return;
  // copies of this scanner (backups, forks) contain the very patterns it hunts for
  if (t.slice(0, 400).includes('repo-guard — scans source trees for developer-targeting malware')) return;
  const base = path.basename(file);
  if (/^(init|setup|config|loader|bootstrap|preload)$/.test(base) && looksLikeJs(t)) {
    flag('critical', file, 'extensionless-dropper', `"${base}" is JavaScript with no extension (obfuscation score ${obfuscationScore(t)})`, { action: 'remove' });
    return;
  }
  if (LOADER_RE.test(t)) { flag('critical', file, 'eval-remote-loader', 'eval(fetch(atob(process.env.X))) loader injected into source', { action: 'cut-regex', re: LOADER_RE }); return; }
  if (/atob\s*\(\s*process\.env\./.test(t) && /\beval\s*\(/.test(t)) flag('critical', file, 'eval-remote-loader', 'atob(process.env…) combined with eval()', null);
  else if (/\beval\s*\(\s*(await\s+)?(response|res|proxyInfo|data|body|text|r)\b[\w.]*\s*\)/.test(t) && /\b(fetch|axios|https?\.get|request)\s*\(/.test(t)) flag('critical', file, 'eval-fetched-code', 'eval() of fetched content', null);
  if (/\bnew\s+Function\s*\(\s*(atob|Buffer\.from)\s*\(/.test(t)) flag('critical', file, 'function-from-base64', 'new Function(atob(...)) code construction', null);
  if (/\.py$/i.test(file) && /\bexec\s*\(\s*(base64\.b64decode|requests\.get|urlopen|compile\s*\(\s*requests)/.test(t)) flag('critical', file, 'python-exec-loader', 'exec() of decoded or downloaded code', null);
  const ob = obfuscationScore(t);
  if (ob >= 4 && /\b(child_process|spawn|exec|require\s*\(|zlib|fetch|https?)\b/.test(t) && !/\.min\.js$|\.bundle\.js$|\.map$/.test(file) && !/\/(node_modules|vendor|dist|build)\//.test(file))
    flag(ob >= 6 ? 'critical' : 'warn', file, 'obfuscated-code', `heavily obfuscated code (score ${ob}) that spawns processes or talks to the network`, ob >= 6 ? { action: 'remove' } : null);
}
function checkDisguised(file) {
  const buf = readHead(file); if (!buf || !isText(buf)) return;
  const t = buf.toString('utf8');
  if (looksLikeJs(t) || obfuscationScore(t) >= 3) flag('critical', file, 'disguised-script', `"${path.extname(file)}" file is actually JavaScript (${buf.length} bytes read)`, { action: 'remove' });
}

// ───────────────────────── walk ─────────────────────────
function walk(dir, root, depth = 0) {
  if (path.resolve(dir) === path.resolve(__dirname)) return; // the scanner's own source contains the patterns it looks for
  let entries; try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isSymbolicLink()) continue;
    if (e.isDirectory()) {
      if (SKIP_DIRS.has(e.name) && !(e.name === '.vscode')) continue;
      if (e.name === '.vscode') {
        for (const f of ['tasks.json', 'settings.json']) { const p = path.join(full, f); if (fs.existsSync(p)) (f === 'tasks.json' ? checkTasksJson : checkVscodeSettings)(p); }
        continue;
      }
      if (depth < 40) walk(full, root, depth + 1);
      continue;
    }
    if (!e.isFile()) continue;
    const name = e.name;
    if (name === 'package.json') checkPackageJson(full);
    else if (/^\.env(\..+)?$/.test(name)) checkEnv(full);
    else if (BINARY_EXT.test(name)) checkDisguised(full);
    else if (SOURCE_EXT.test(name) || !path.extname(name)) { try { if (fs.statSync(full).size <= 2 * 1024 * 1024) checkSource(full); } catch {} }
  }
}

// ───────────────────────── fix ─────────────────────────
function quarantine(file) {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const dest = path.join(QUARANTINE_ROOT, stamp, path.basename(path.dirname(file)) + '__' + path.basename(file) + '.txt');
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(file, dest);
  fs.unlinkSync(file);
  return dest;
}
function applyFix(f) {
  const fx = f.fix; if (!fx) return 'manual';
  try {
    if (fx.action === 'remove') { const q = quarantine(f.file); return `moved to ${q}`; }
    if (fx.action === 'remove-key') { const j = JSON.parse(readText(f.file)); delete j[fx.key]; fs.writeFileSync(f.file, JSON.stringify(j, null, 2) + '\n'); return `removed "${fx.key}"`; }
    if (fx.action === 'strip-prefix' && fx.prefix) {
      const t = readText(f.file); const j = JSON.parse(t); j.scripts[fx.script] = j.scripts[fx.script].replace(fx.prefix, '').trim();
      fs.writeFileSync(f.file, JSON.stringify(j, null, 2) + '\n'); return `script "${fx.script}" → "${j.scripts[fx.script]}"`;
    }
    if (fx.action === 'remove-line') { const t = readText(f.file); const out = t.split(/\r?\n/).filter((l) => !l.trim().startsWith(fx.key + '=')).join('\n'); fs.writeFileSync(f.file, out); return `removed ${fx.key}`; }
    if (fx.action === 'cut-regex') {
      const t = readText(f.file);
      fs.writeFileSync(f.file + '.bak-repo-guard', t);
      const q = quarantine(f.file + '.bak-repo-guard');
      fs.writeFileSync(f.file, t.replace(fx.re, '').replace(/\n{3,}$/, '\n'));
      return `loader block cut (original saved to ${q})`;
    }
  } catch (e) { return `FIX FAILED: ${e.message}`; }
  return 'manual';
}

// ───────────────────────── main ─────────────────────────
function main() {
  const args = process.argv.slice(2);
  const mode = args[0];
  const opts = { fix: args.includes('--fix'), json: args.includes('--json'), quiet: args.includes('--quiet'), log: args.includes('--log') };
  let targets = args.slice(1).filter((a) => !a.startsWith('--'));

  if (mode === 'hook') { const repo = inGit(process.cwd()); targets = [repo || process.cwd()]; }
  else if (mode !== 'scan' || targets.length === 0) {
    console.log('usage: repo-guard scan <path...> [--fix] [--json] [--quiet] [--log]\n       repo-guard hook');
    process.exit(2);
  }

  for (const t of targets) {
    const root = path.resolve(t);
    if (!fs.existsSync(root)) { console.error(`not found: ${root}`); continue; }
    if (fs.statSync(root).isFile()) { const n = path.basename(root); if (n === 'package.json') checkPackageJson(root); else if (/^\.env/.test(n)) checkEnv(root); else if (BINARY_EXT.test(n)) checkDisguised(root); else checkSource(root); }
    else walk(root, root);
  }

  const crit = findings.filter((f) => f.severity === 'critical');
  const warn = findings.filter((f) => f.severity === 'warn');
  const results = findings.map((f) => ({ ...f, fix: f.fix ? f.fix.action : null, fixed: undefined }));

  if (opts.fix) for (let i = 0; i < findings.length; i++) if (findings[i].severity === 'critical') results[i].fixed = applyFix(findings[i]);

  if (opts.json) { console.log(JSON.stringify({ scanned: targets, critical: crit.length, warnings: warn.length, findings: results }, null, 2)); }
  else if (!opts.quiet || crit.length) {
    if (findings.length === 0) console.log(`repo-guard: clean (${targets.join(', ')})`);
    else {
      console.log(`repo-guard: ${crit.length} CRITICAL, ${warn.length} warning(s)`);
      for (const r of results) {
        const sev = r.severity === 'critical' ? '!! CRITICAL' : '   warn    ';
        console.log(`${sev}  ${r.rule.padEnd(26)} ${r.file}\n              ${r.detail}${r.fixed ? `\n              → ${r.fixed}` : opts.fix && r.severity === 'critical' ? '\n              → manual fix needed' : ''}`);
      }
      if (crit.length && !opts.fix) console.log('\nRun again with --fix to quarantine the critical items (moved to ' + QUARANTINE_ROOT + ').');
    }
  }
  if (opts.log || mode === 'hook') {
    try { fs.mkdirSync(path.dirname(LOG_FILE), { recursive: true }); fs.appendFileSync(LOG_FILE, `${new Date().toISOString()} ${mode} ${targets.join(';')} critical=${crit.length} warn=${warn.length}\n`); } catch {}
  }
  if (mode === 'hook' && crit.length) {
    console.error(`\nrepo-guard: blocked — ${crit.length} critical finding(s) in this repository. Run "repo-guard scan . --fix" or inspect the files above.`);
    process.exit(1);
  }
  process.exit(crit.length && !opts.fix ? 1 : 0);
}
main();
