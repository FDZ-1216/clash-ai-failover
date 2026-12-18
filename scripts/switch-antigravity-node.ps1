<#
.SYNOPSIS
    Switch the active Antigravity node via Clash Verge Rev's local Mihomo named pipe
    and close only stale Google / Antigravity connections.
.PARAMETER Status
    Show the current selected entry and resolved exit node without switching.
.PARAMETER ResetAuto
    Switch back to the automatic fallback group (Antigravity auto-fallback).
.PARAMETER SelectGroup
    Optional override for the Antigravity select group name.
.PARAMETER FallbackGroup
    Optional override for the Antigravity fallback group name.
#>
param(
    [switch]$ResetAuto,
    [switch]$Status,
    [string]$SelectGroup = "",
    [string]$FallbackGroup = ""
)

$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

# Pure-ASCII construction of default Chinese group names so PowerShell 5.1 never garbles UTF-8 without BOM
$DefaultSelectGroup   = "Antigravity " + (-join [char[]]@(0x8282, 0x70B9))
$DefaultFallbackGroup = "Antigravity " + (-join [char[]]@(0x81EA, 0x52A8, 0x5907, 0x7528))
$RegionalSuffix       = (-join [char[]]@(0x8282, 0x70B9)) # CJK suffix for regional sub-groups

if ([string]::IsNullOrWhiteSpace($SelectGroup))   { $SelectGroup   = $DefaultSelectGroup }
if ([string]::IsNullOrWhiteSpace($FallbackGroup)) { $FallbackGroup = $DefaultFallbackGroup }

function Get-MihomoPipeName {
    $p = Get-ChildItem "\\.\pipe\" -ErrorAction SilentlyContinue |
        Where-Object { $_.Name -like "verge-mihomo-*" } |
        Select-Object -First 1
    if (-not $p) {
        throw "Running Clash Verge (verge-mihomo) named pipe not found. Please make sure Clash Verge Rev is running."
    }
    return $p.Name
}

function Get-MihomoSecret {
    $candidates = @(
        (Join-Path $env:APPDATA "io.github.clash-verge-rev.clash-verge-rev\config.yaml"),
        (Join-Path $env:APPDATA "clash-verge\config.yaml")
    )
    foreach ($cfgPath in $candidates) {
        if (Test-Path $cfgPath) {
            $m = Select-String -Path $cfgPath -Pattern '^\s*secret:\s*(.+)$' | Select-Object -First 1
            if ($m) {
                return $m.Matches[0].Groups[1].Value.Trim().Trim("'`"")
            }
        }
    }
    return ""
}

function Invoke-MihomoApi {
    param(
        [string]$Method = "GET",
        [string]$Path,
        [string]$JsonBody = $null,
        [string]$PipeName,
        [string]$Secret
    )
    $pipe = New-Object System.IO.Pipes.NamedPipeClientStream(".", $PipeName, [System.IO.Pipes.PipeDirection]::InOut)
    $pipe.Connect(3000)
    try {
        $bodyBytes = if ($null -ne $JsonBody) { [System.Text.Encoding]::UTF8.GetBytes($JsonBody) } else { [byte[]]@() }
        $sb = New-Object System.Text.StringBuilder
        [void]$sb.Append("$Method $Path HTTP/1.1`r`n")
        [void]$sb.Append("Host: localhost`r`n")
        if ($Secret) { [void]$sb.Append("Authorization: Bearer $Secret`r`n") }
        if ($bodyBytes.Length -gt 0) {
            [void]$sb.Append("Content-Type: application/json; charset=utf-8`r`n")
            [void]$sb.Append("Content-Length: $($bodyBytes.Length)`r`n")
        }
        [void]$sb.Append("Connection: close`r`n`r`n")
        $headBytes = [System.Text.Encoding]::ASCII.GetBytes($sb.ToString())
        $pipe.Write($headBytes, 0, $headBytes.Length)
        if ($bodyBytes.Length -gt 0) {
            $pipe.Write($bodyBytes, 0, $bodyBytes.Length)
        }
        $pipe.Flush()

        $ms = New-Object System.IO.MemoryStream
        $buf = New-Object byte[] 65536
        while (($n = $pipe.Read($buf, 0, $buf.Length)) -gt 0) {
            $ms.Write($buf, 0, $n)
        }
        $raw = $ms.ToArray()
    } finally {
        $pipe.Close()
    }

    # Find \r\n\r\n separator in raw bytes
    $sep = -1
    for ($i = 0; $i -le $raw.Length - 4; $i++) {
        if ($raw[$i] -eq 13 -and $raw[$i+1] -eq 10 -and $raw[$i+2] -eq 13 -and $raw[$i+3] -eq 10) {
            $sep = $i; break
        }
    }
    if ($sep -lt 0) { throw "Invalid HTTP response from Mihomo named pipe." }

    $headerText = [System.Text.Encoding]::ASCII.GetString($raw, 0, $sep)
    $statusLine = ($headerText -split "`r`n")[0]
    $statusCode = 0
    if ($statusLine -match "HTTP/\d\.\d\s+(\d+)") { $statusCode = [int]$Matches[1] }

    $bodyStart = $sep + 4
    $bodyLen = $raw.Length - $bodyStart
    if ($headerText -match "(?i)Transfer-Encoding:\s*chunked") {
        $outMs = New-Object System.IO.MemoryStream
        $pos = $bodyStart
        while ($pos -lt $raw.Length) {
            $crlf = -1
            for ($k = $pos; $k -le $raw.Length - 2; $k++) {
                if ($raw[$k] -eq 13 -and $raw[$k+1] -eq 10) { $crlf = $k; break }
            }
            if ($crlf -lt 0) { break }
            $hex = [System.Text.Encoding]::ASCII.GetString($raw, $pos, $crlf - $pos).Trim()
            if (-not $hex) { break }
            $chunkSize = [Convert]::ToInt32($hex, 16)
            if ($chunkSize -eq 0) { break }
            $dataPos = $crlf + 2
            $outMs.Write($raw, $dataPos, [Math]::Min($chunkSize, $raw.Length - $dataPos))
            $pos = $dataPos + $chunkSize + 2
        }
        $bodyText = [System.Text.Encoding]::UTF8.GetString($outMs.ToArray())
    } else {
        $bodyText = if ($bodyLen -gt 0) { [System.Text.Encoding]::UTF8.GetString($raw, $bodyStart, $bodyLen) } else { "" }
    }

    return [PSCustomObject]@{
        StatusCode = $statusCode
        Body       = $bodyText
    }
}

function Close-GoogleConnections {
    param([string]$PipeName, [string]$Secret)
    $resp = Invoke-MihomoApi -Method "GET" -Path "/connections" -PipeName $PipeName -Secret $Secret
    if ($resp.StatusCode -ne 200 -or -not $resp.Body) { return 0 }
    $data = $resp.Body | ConvertFrom-Json
    if (-not $data.connections) { return 0 }

    $closed = 0
    foreach ($conn in $data.connections) {
        $connHost = $conn.metadata.host
        $chains = ($conn.chains -join ",")
        if (($connHost -match "googleapis\.com$|google\.com$") -or ($chains -match "Antigravity")) {
            $del = Invoke-MihomoApi -Method "DELETE" -Path "/connections/$($conn.id)" -PipeName $PipeName -Secret $Secret
            if ($del.StatusCode -in @(200, 204)) { $closed++ }
        }
    }
    return $closed
}

$pipeName = Get-MihomoPipeName
$secret = Get-MihomoSecret

$encSelect = [System.Uri]::EscapeDataString($SelectGroup)
$encFallback = [System.Uri]::EscapeDataString($FallbackGroup)

$gResp = Invoke-MihomoApi -Method "GET" -Path "/proxies/$encSelect" -PipeName $pipeName -Secret $secret
if ($gResp.StatusCode -ne 200) {
    throw "Proxy group '$SelectGroup' not found (HTTP $($gResp.StatusCode)). Reload your Clash Verge profile first."
}
$group = $gResp.Body | ConvertFrom-Json
$currentSel = $group.now
$actualNode = $currentSel

if ($currentSel -eq $FallbackGroup) {
    $fbResp = Invoke-MihomoApi -Method "GET" -Path "/proxies/$encFallback" -PipeName $pipeName -Secret $secret
    if ($fbResp.StatusCode -eq 200) {
        $actualNode = ($fbResp.Body | ConvertFrom-Json).now
    }
}

if ($Status) {
    Write-Output "Select Group : $SelectGroup"
    Write-Output "Selected     : $currentSel"
    Write-Output "Active Exit  : $actualNode"
    exit 0
}

if ($ResetAuto) {
    $payload = (@{ name = $FallbackGroup } | ConvertTo-Json -Compress)
    $put = Invoke-MihomoApi -Method "PUT" -Path "/proxies/$encSelect" -JsonBody $payload -PipeName $pipeName -Secret $secret
    if ($put.StatusCode -notin @(200, 204)) {
        throw "Failed to reset to '$FallbackGroup': HTTP $($put.StatusCode) $($put.Body)"
    }
    $closed = Close-GoogleConnections -PipeName $pipeName -Secret $secret
    Write-Output "[OK] Reset to '$FallbackGroup' and closed $closed stale Google/Antigravity connection(s)."
    exit 0
}

# Build concrete candidate node list (skip fallback wrapper and regional sub-groups)
$candidates = @($group.all | Where-Object {
    $_ -ne $FallbackGroup -and -not $_.EndsWith($RegionalSuffix)
})
if ($candidates.Count -lt 2) {
    throw "Not enough candidate nodes found ($($candidates.Count))."
}

$curIdx = [Array]::IndexOf($candidates, $actualNode)
$nextIdx = if ($curIdx -ge 0) { ($curIdx + 1) % $candidates.Count } else { 0 }
$nextNode = $candidates[$nextIdx]

$payload = (@{ name = $nextNode } | ConvertTo-Json -Compress)
$put = Invoke-MihomoApi -Method "PUT" -Path "/proxies/$encSelect" -JsonBody $payload -PipeName $pipeName -Secret $secret
if ($put.StatusCode -notin @(200, 204)) {
    throw "Failed to switch node: HTTP $($put.StatusCode) $($put.Body)"
}

$closed = Close-GoogleConnections -PipeName $pipeName -Secret $secret
Write-Output "[OK] Switched node: $actualNode ==> $nextNode"
Write-Output "[OK] Closed $closed stale Google/Antigravity connection(s). Retry your request now."
