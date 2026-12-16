# repo-guard installer — run once (and again after reinstalling Git or Node).
#   powershell -ExecutionPolicy Bypass -File <path-to-repo-guard>\install.ps1
$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$hooks = Join-Path $here 'git-hooks'

# 1. Global git hooks: every clone, checkout, pull/merge and commit is scanned.
#    (A repo that sets its own core.hooksPath, e.g. husky, keeps its own hooks; run `repo-guard scan .` there by hand.)
git config --global core.hooksPath ($hooks -replace '\\', '/')
Write-Output "git: core.hooksPath -> $hooks"

# 2. Daily sweep of the whole profile at 09:30 (skips node_modules and app data); findings go to the log and a toast.
$node = (Get-Command node).Source
$script = Join-Path $here 'repo-guard.js'
$taskAction = New-ScheduledTaskAction -Execute $node -Argument "`"$script`" scan `"$env:USERPROFILE`" --quiet --log"
$trigger = New-ScheduledTaskTrigger -Daily -At 09:30
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Hours 2) -Hidden
Register-ScheduledTask -TaskName 'repo-guard daily scan' -Action $taskAction -Trigger $trigger -Settings $settings -Force | Out-Null
Write-Output "task: 'repo-guard daily scan' at 09:30 daily"

# 3. Harden the IDEs (automatic tasks off, workspace trust on).
& $node (Join-Path $here 'harden-ide.js')

# 4. PATH so `repo-guard` works in any terminal.
$p = [Environment]::GetEnvironmentVariable('Path', 'User')
if ($p -notlike "*$here*") { [Environment]::SetEnvironmentVariable('Path', "$p;$here", 'User'); Write-Output "PATH: added $here (open a new terminal)" }

Write-Output ""
Write-Output "Installed. Usage:"
Write-Output "  repo-guard scan <folder>          report"
Write-Output "  repo-guard scan <folder> --fix    quarantine critical items to %LOCALAPPDATA%\repo-guard\quarantine"
Write-Output "  log: %LOCALAPPDATA%\repo-guard\repo-guard.log"
