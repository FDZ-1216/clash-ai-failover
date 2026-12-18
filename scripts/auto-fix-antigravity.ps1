<#
.SYNOPSIS
    Background guard that watches Antigravity's language_server.log for Google region-block
    errors ("User location is not supported" / "LOCATION_NOT_ELIGIBLE") and automatically
    switches the Clash Verge Antigravity node while closing stale connections.
.PARAMETER CooldownSeconds
    Minimum seconds between automatic switches (default: 15).
.PARAMETER LogPath
    Optional custom path to Antigravity's language_server.log.
#>
param(
    [int]$CooldownSeconds = 15,
    [string]$LogPath = ""
)

[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

if ([string]::IsNullOrWhiteSpace($LogPath)) {
    $LogPath = Join-Path $env:APPDATA "Antigravity\logs\language_server.log"
}

$switchScript = Join-Path $PSScriptRoot "switch-antigravity-node.ps1"
$guardLog = Join-Path $PSScriptRoot "auto-fix.log"

function Write-GuardLog {
    param([string]$Msg)
    $line = "[$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')] $Msg"
    Write-Output $line
    Add-Content -Path $guardLog -Value $line -Encoding UTF8
}

# Single-instance mutex so duplicate watchers never pile up
$createdNew = $false
$mutex = New-Object System.Threading.Mutex($true, "Global\ClashAiFailoverAntigravityGuardMutex", [ref]$createdNew)
if (-not $createdNew) {
    Write-GuardLog "Guard instance is already running; exiting duplicate."
    exit 0
}

try {
    Write-GuardLog "Antigravity anti-region-block guard started (cooldown: ${CooldownSeconds}s, log: $LogPath)."
    $lastSwitch = [DateTime]::MinValue

    while ($true) {
        if (-not (Test-Path $LogPath)) {
            Start-Sleep -Seconds 2
            continue
        }
        $fs = [System.IO.File]::Open($LogPath, 'Open', 'Read', 'ReadWrite')
        $fs.Seek(0, 'End') | Out-Null
        $sr = New-Object System.IO.StreamReader($fs)
        $lastLen = $fs.Length
        try {
            while ($true) {
                $line = $sr.ReadLine()
                if ($null -eq $line) {
                    if ((Test-Path $LogPath) -and (Get-Item $LogPath).Length -lt $lastLen) {
                        break
                    }
                    $lastLen = $fs.Length
                    Start-Sleep -Milliseconds 500
                    continue
                }
                if ($line -match "User location is not supported|LOCATION_NOT_ELIGIBLE") {
                    $now = Get-Date
                    if (($now - $lastSwitch).TotalSeconds -ge $CooldownSeconds) {
                        $lastSwitch = $now
                        Write-GuardLog "Region-block error detected; switching Antigravity node..."
                        try {
                            $out = & $switchScript 2>&1 | Out-String
                            Write-GuardLog ($out.Trim())
                        } catch {
                            Write-GuardLog "[ERROR] Auto-switch failed: $_"
                        }
                    }
                }
            }
        } finally {
            $sr.Close()
            $fs.Close()
        }
    }
} finally {
    $mutex.ReleaseMutex() | Out-Null
    $mutex.Dispose()
}
