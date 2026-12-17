<#
.SYNOPSIS
    Verify connectivity for AI tools (OpenAI/Codex, Gemini, Antigravity, Trae),
    domestic apps (QQ, WeChat), and general web browsing through Clash Verge.
.PARAMETER ProxyUrl
    Local Clash mixed-port HTTP proxy URL (default: http://127.0.0.1:7897).
.PARAMETER TimeoutSeconds
    Per-request timeout in seconds (default: 10).
#>
param(
    [string]$ProxyUrl = "http://127.0.0.1:7897",
    [int]$TimeoutSeconds = 10
)

$ErrorActionPreference = "Continue"

$Targets = @(
    @{ Name = "OpenAI / Codex";      Url = "https://chatgpt.com/api/auth/session";        Expected = @(200) },
    @{ Name = "Gemini Web";          Url = "https://gemini.google.com/app";               Expected = @(200, 301, 302) },
    @{ Name = "Antigravity API";     Url = "https://daily-cloudcode-pa.googleapis.com/";  Expected = @(200, 401, 403, 404) },
    @{ Name = "Trae";                Url = "https://www.trae.ai";                         Expected = @(200, 301, 302, 307, 308) },
    @{ Name = "Domestic (QQ)";       Url = "https://im.qq.com";                           Expected = @(200, 301, 302) },
    @{ Name = "Domestic (WeChat)";   Url = "https://weixin.qq.com";                       Expected = @(200, 301, 302) },
    @{ Name = "Browser (Google)";    Url = "https://www.google.com/generate_204";         Expected = @(204, 200) },
    @{ Name = "Browser (GitHub)";    Url = "https://github.com";                          Expected = @(200, 301, 302) }
)

Write-Host "Testing connectivity via proxy: $ProxyUrl" -ForegroundColor Cyan
Write-Host ("-" * 72)

$Results = @()
foreach ($t in $Targets) {
    $raw = & curl.exe -sS -o NUL -w "%{http_code} %{time_total}" --proxy $ProxyUrl --max-time $TimeoutSeconds $t.Url 2>$null
    $exitCode = $LASTEXITCODE

    $httpCode = 0
    $latencyMs = "-"
    $status = "FAIL"

    if ($exitCode -eq 0 -and $raw) {
        $parts = $raw.Trim().Split(" ")
        if ($parts.Length -ge 2) {
            [int]::TryParse($parts[0], [ref]$httpCode) | Out-Null
            $sec = 0.0
            if ([double]::TryParse($parts[1], [ref]$sec)) {
                $latencyMs = "$([math]::Round($sec * 1000)) ms"
            }
            if ($t.Expected -contains $httpCode) {
                $status = "OK"
            }
        }
    }

    $color = if ($status -eq "OK") { "Green" } else { "Red" }
    Write-Host ("[{0,-4}] {1,-20} HTTP {2,-4} {3,-10} {4}" -f $status, $t.Name, $httpCode, $latencyMs, $t.Url) -ForegroundColor $color

    $Results += [PSCustomObject]@{
        Service = $t.Name
        Status  = $status
        HTTP    = $httpCode
        Latency = $latencyMs
        Url     = $t.Url
    }
}

Write-Host ("-" * 72)
$Failed = ($Results | Where-Object { $_.Status -ne "OK" }).Count
if ($Failed -eq 0) {
    Write-Host "All $($Results.Count) connectivity checks passed." -ForegroundColor Green
    exit 0
} else {
    Write-Host "$Failed of $($Results.Count) checks failed." -ForegroundColor Yellow
    exit 1
}
