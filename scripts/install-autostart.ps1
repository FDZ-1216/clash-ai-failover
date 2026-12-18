<#
.SYNOPSIS
    Create Windows shortcuts for one-click Antigravity node switching (Desktop)
    and silent background auto-fix guard (Startup folder).
.PARAMETER NoDesktop
    Skip creating the Desktop shortcut.
.PARAMETER NoStartup
    Skip creating the Windows Startup shortcut.
.PARAMETER StartNow
    Start the hidden auto-fix guard immediately after installing shortcuts.
.PARAMETER Uninstall
    Remove the Desktop and Startup shortcuts created by this script.
.PARAMETER DryRun
    Preview actions without modifying shortcuts.
#>
param(
    [switch]$NoDesktop,
    [switch]$NoStartup,
    [switch]$StartNow,
    [switch]$Uninstall,
    [switch]$DryRun
)

$ErrorActionPreference = "Stop"

$desktopDir = [Environment]::GetFolderPath("Desktop")
$startupDir = [Environment]::GetFolderPath("Startup")
$desktopLnk = Join-Path $desktopDir "Switch Antigravity Node.lnk"
$startupLnk = Join-Path $startupDir "Antigravity Auto-Fix Guard.lnk"

$switchScript = Join-Path $PSScriptRoot "switch-antigravity-node.ps1"
$hiddenVbs    = Join-Path $PSScriptRoot "start-auto-fix-hidden.vbs"

if ($Uninstall) {
    foreach ($lnk in @($desktopLnk, $startupLnk)) {
        if (Test-Path $lnk) {
            if ($DryRun) {
                Write-Host "[DryRun] Would remove: $lnk" -ForegroundColor Yellow
            } else {
                Remove-Item -Path $lnk -Force
                Write-Host "Removed: $lnk" -ForegroundColor Green
            }
        }
    }
    exit 0
}

$wsh = New-Object -ComObject WScript.Shell

if (-not $NoDesktop) {
    if ($DryRun) {
        Write-Host "[DryRun] Would create Desktop shortcut: $desktopLnk" -ForegroundColor Yellow
    } else {
        $sc = $wsh.CreateShortcut($desktopLnk)
        $sc.TargetPath = "powershell.exe"
        $sc.Arguments = "-NoProfile -ExecutionPolicy Bypass -Command `"& '$switchScript'; Pause`""
        $sc.WorkingDirectory = $PSScriptRoot
        $sc.Description = "Switch Clash Verge Antigravity node and close stale Google connections"
        $sc.Save()
        Write-Host "Created Desktop shortcut: $desktopLnk" -ForegroundColor Green
    }
}

if (-not $NoStartup) {
    if ($DryRun) {
        Write-Host "[DryRun] Would create Startup shortcut: $startupLnk" -ForegroundColor Yellow
    } else {
        $sc = $wsh.CreateShortcut($startupLnk)
        $sc.TargetPath = "wscript.exe"
        $sc.Arguments = "`"$hiddenVbs`""
        $sc.WorkingDirectory = $PSScriptRoot
        $sc.Description = "Silent background guard for Antigravity region-block auto-recovery"
        $sc.Save()
        Write-Host "Created Startup shortcut: $startupLnk" -ForegroundColor Green
    }
}

if ($StartNow) {
    if ($DryRun) {
        Write-Host "[DryRun] Would launch: wscript.exe `"$hiddenVbs`"" -ForegroundColor Yellow
    } else {
        Start-Process -FilePath "wscript.exe" -ArgumentList "`"$hiddenVbs`""
        Write-Host "Launched background auto-fix guard." -ForegroundColor Green
    }
}
