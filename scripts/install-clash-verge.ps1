<#
.SYNOPSIS
    Install clash-ai-failover.js as Clash Verge Rev's Global Extended Script (Script.js).
.DESCRIPTION
    Automatically detects Clash Verge Rev's profiles directory on Windows, creates a
    timestamped backup of any existing Script.js, and installs clash-ai-failover.js.
.PARAMETER TargetDir
    Optional custom path to Clash Verge Rev's profiles directory.
.PARAMETER DryRun
    Preview actions without modifying any files.
#>
param(
    [string]$TargetDir = "",
    [switch]$DryRun
)

$ErrorActionPreference = "Stop"

$RepoRoot = Split-Path -Parent $PSScriptRoot
$SourceScript = Join-Path $RepoRoot "clash-ai-failover.js"

if (-not (Test-Path $SourceScript)) {
    Write-Error "Cannot find source script: $SourceScript"
    exit 1
}

if ([string]::IsNullOrWhiteSpace($TargetDir)) {
    $Candidates = @(
        (Join-Path $env:APPDATA "io.github.clash-verge-rev.clash-verge-rev\profiles"),
        (Join-Path $env:APPDATA "clash-verge\profiles")
    )
    foreach ($dir in $Candidates) {
        if (Test-Path $dir) {
            $TargetDir = $dir
            break
        }
    }
}

if ([string]::IsNullOrWhiteSpace($TargetDir) -or -not (Test-Path $TargetDir)) {
    Write-Error "Clash Verge Rev profiles directory not found. Pass -TargetDir '<path-to-profiles>' explicitly."
    exit 1
}

$TargetFile = Join-Path $TargetDir "Script.js"

Write-Host "Source : $SourceScript" -ForegroundColor Cyan
Write-Host "Target : $TargetFile" -ForegroundColor Cyan

if (Test-Path $TargetFile) {
    $Timestamp = Get-Date -Format "yyyyMMdd-HHmmss"
    $BackupFile = Join-Path $TargetDir "Script.js.bak.$Timestamp"
    if ($DryRun) {
        Write-Host "[DryRun] Would back up existing Script.js to: $BackupFile" -ForegroundColor Yellow
    } else {
        Copy-Item -Path $TargetFile -Destination $BackupFile -Force
        Write-Host "Backed up existing Script.js -> $BackupFile" -ForegroundColor Green
    }
}

if ($DryRun) {
    Write-Host "[DryRun] Would copy $SourceScript -> $TargetFile" -ForegroundColor Yellow
} else {
    Copy-Item -Path $SourceScript -Destination $TargetFile -Force
    Write-Host "Installed clash-ai-failover.js -> $TargetFile" -ForegroundColor Green
    Write-Host ""
    Write-Host "Next steps in Clash Verge Rev:" -ForegroundColor Cyan
    Write-Host "  1. Open Clash Verge Rev -> Profiles"
    Write-Host "  2. Click 'Refresh' or re-select your active profile to trigger Script.js"
    Write-Host "  3. Confirm Rule Mode + System Proxy / TUN Mode are enabled"
    Write-Host "  4. Check Proxies for the new AI failover groups (OpenAI / Gemini / Antigravity / Trae)"
}
