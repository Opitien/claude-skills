// Turns off automatic tasks and keeps Workspace Trust on in every VS Code-based IDE on this machine.
// Automatic tasks were the entry point of the fake-font implant (.vscode/tasks.json with runOn: folderOpen).
'use strict';
const fs = require('fs');
const path = require('path');
const roaming = process.env.APPDATA;
const ides = ['Code', 'Code - Insiders', 'VSCodium', 'Cursor', 'Windsurf', 'Antigravity', 'Antigravity IDE'];
for (const ide of ides) {
  const file = path.join(roaming, ide, 'User', 'settings.json');
  if (!fs.existsSync(path.dirname(file))) continue;
  let text = '{}';
  try { text = fs.readFileSync(file, 'utf8'); } catch {}
  let json;
  try { json = JSON.parse(text.replace(/^﻿/, '').replace(/\/\/[^\n]*/g, '').replace(/,\s*([}\]])/g, '$1')); }
  catch (e) {
    // settings.json is JSON-with-comments and may hold odd characters; fall back to a textual insert.
    const wanted = { 'task.allowAutomaticTasks': '"off"', 'security.workspace.trust.enabled': 'true', 'security.workspace.trust.startupPrompt': '"always"' };
    let out = text, changed = false;
    for (const [k, v] of Object.entries(wanted)) {
      const re = new RegExp(`"${k.replace(/\./g, '\\.')}"\\s*:\\s*[^,\\n}]+`);
      if (re.test(out)) { const next = out.replace(re, `"${k}": ${v}`); changed = changed || next !== out; out = next; }
      else { out = out.replace(/\{/, `{\n  "${k}": ${v},`); changed = true; }
    }
    if (changed) { fs.copyFileSync(file, file + '.before-repo-guard'); fs.writeFileSync(file, out); console.log(`${ide}: automatic tasks OFF, workspace trust ON (text edit; backup: settings.json.before-repo-guard)`); }
    else console.log(`${ide}: already hardened`);
    continue;
  }
  const before = JSON.stringify([json['task.allowAutomaticTasks'], json['security.workspace.trust.enabled'], json['security.workspace.trust.startupPrompt']]);
  json['task.allowAutomaticTasks'] = 'off';
  json['security.workspace.trust.enabled'] = true;
  json['security.workspace.trust.startupPrompt'] = 'always';
  json['security.workspace.trust.untrustedFiles'] = 'prompt';
  const after = JSON.stringify([json['task.allowAutomaticTasks'], json['security.workspace.trust.enabled'], json['security.workspace.trust.startupPrompt']]);
  if (before !== after) {
    fs.copyFileSync(file, file + '.before-repo-guard');
    fs.writeFileSync(file, JSON.stringify(json, null, 2) + '\n');
    console.log(`${ide}: automatic tasks OFF, workspace trust ON (backup: settings.json.before-repo-guard)`);
  } else console.log(`${ide}: already hardened`);
}
