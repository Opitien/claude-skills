# repo-guard

A small, dependency-free scanner for a malware implant that hides in developer repos. It looks for auto-running VS Code tasks, disguised script files, package scripts that download code, and `eval(fetch(...))` loaders. It never runs the code it scans.

## Set it up on Windows

1. Copy this `repo-guard` folder to a permanent place, for example `C:\Users\<you>\tools\repo-guard`.
2. Open PowerShell in that folder and run:
   ```
   powershell -ExecutionPolicy Bypass -File install.ps1
   ```
   Check the paths in `install.ps1` first. It sets the global git hooks and the daily scan.
3. In VS Code (and other VS Code-based IDEs), keep these settings:
   - `task.allowAutomaticTasks`: off
   - Workspace Trust: on
   `harden-ide.js` can set these for you: `node harden-ide.js`.

Node.js is the only requirement. Check it with `node --version`.

## Check a repo

Run this before `npm install`, `npm start`, any build, or opening a folder in VS Code for the first time:

```
node repo-guard.js scan .
```

- **No CRITICAL finding:** safe to continue.
- **CRITICAL finding:** do not run the project. Run `node repo-guard.js scan . --fix` first. It moves the bad files to `%LOCALAPPDATA%\repo-guard\quarantine` and repairs the scripts.
- **Never run quarantined code to see what it does.** Read it, don't execute it.

## Rules for a shared repo

- Never commit `.env`. Commit `.env.example` with names only, no values.
- Check every clone and pull with the scan before you run it.

## Where it runs automatically

- **Global git hooks:** warn after clone, checkout and pull, and block a commit that contains an implant.
- **Daily sweep:** a Windows scheduled task at 09:30 that scans your profile folder. The log is at `%LOCALAPPDATA%\repo-guard\repo-guard.log`.
