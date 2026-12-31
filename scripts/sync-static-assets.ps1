#Requires -Version 5.1
<#
  Incrementally publishes dist-client/assets/ to the domestic server (ssh alias "dxd")
  for https://static.dsircity.top/assets/*.

  Additive: keeps previously uploaded hashed assets for RetainDays so in-flight pages
  never hit 404 during a rollout. No nginx reload is required.
#>
[CmdletBinding()]
param(
    [string]$SshHost = 'dxd',
    [string]$RemoteRoot = '/opt/aural/app/deploy/selfhost/assets/lyraora-assets',
    [string]$AssetOrigin = 'https://static.dsircity.top',
    [int]$RetainDays = 30,
    [string]$AllowedOrigin = 'https://www.lyraora.com',
    [switch]$SkipVerify
)

$ErrorActionPreference = 'Stop'
$frontendRoot = Split-Path $PSScriptRoot -Parent
$assetsDir = Join-Path $frontendRoot 'dist-client/assets'
if (!(Test-Path -LiteralPath $assetsDir)) { throw 'dist-client/assets is missing. Run pnpm run build:client first.' }
$versionPath = Join-Path $frontendRoot 'dist-client/version.json'
$version = (Get-Content -LiteralPath $versionPath -Raw | ConvertFrom-Json).version
if (!$version) { throw 'dist-client/version.json has no version.' }

function Invoke-Checked([string]$Command, [string[]]$Arguments) {
    & $Command @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$Command failed (exit $LASTEXITCODE)." }
}

$archive = Join-Path ([System.IO.Path]::GetTempPath()) "lyraora-assets-$version.tar.gz"
try {
    Invoke-Checked tar @('-czf', $archive, '-C', (Join-Path $frontendRoot 'dist-client'), 'assets')
    Invoke-Checked scp @('-q', $archive, "${SshHost}:/tmp/lyraora-assets-$version.tar.gz")
    $remote = @"
set -euo pipefail
root='$RemoteRoot'
tmp='/tmp/lyraora-assets-$version.tar.gz'
mkdir -p "`$root/assets"
# -m updates mtime only on files belonging to this release, so stale hashes age out after RetainDays.
tar -xzmf "`$tmp" --no-same-owner -C "`$root"
rm -f "`$tmp"
chmod -R a+rX "`$root/assets"
if [ '$RetainDays' -gt 0 ]; then
  find "`$root/assets" -type f -mtime +$RetainDays -delete 2>/dev/null || true
fi
echo "synced `$root/assets (`$(find "`$root/assets" -type f | wc -l) files)"
"@
    $bytes = [System.Text.Encoding]::UTF8.GetBytes(($remote -replace "`r", ''))
    $b64 = [Convert]::ToBase64String($bytes)
    Invoke-Checked ssh @('-o', 'BatchMode=yes', $SshHost, "echo $b64 | base64 -d | bash -s")
} finally {
    Remove-Item -LiteralPath $archive -ErrorAction SilentlyContinue
}

if (-not $SkipVerify) {
    Add-Type -AssemblyName System.Net.Http
    $chat = @(Get-ChildItem (Join-Path $assetsDir 'WorkspaceAgentChat-*.js'))
    if ($chat.Count -ne 1) { throw 'Expected one workspace chat bundle.' }
    $origin = $AssetOrigin.TrimEnd('/')
    $assetUrl = "$origin/assets/$($chat[0].Name)"
    $client = [System.Net.Http.HttpClient]::new()
    try {
        $client.Timeout = [TimeSpan]::FromSeconds(20)
        $req = [System.Net.Http.HttpRequestMessage]::new([System.Net.Http.HttpMethod]::Get, $assetUrl)
        $req.Headers.TryAddWithoutValidation('Origin', $AllowedOrigin) | Out-Null
        $resp = $client.SendAsync($req).GetAwaiter().GetResult()
        if ([int]$resp.StatusCode -ne 200) {
            throw "Asset verification failed: HTTP $([int]$resp.StatusCode) for $assetUrl"
        }
        $cors = $null
        if ($resp.Headers.TryGetValues('Access-Control-Allow-Origin', [ref]$cors)) {
            $corsVal = ($cors | Select-Object -First 1)
            if ($corsVal -ne $AllowedOrigin) {
                throw "Unexpected CORS header '$corsVal' for $assetUrl (expected '$AllowedOrigin')."
            }
        } else {
            throw "Missing Access-Control-Allow-Origin header for $assetUrl"
        }
        $bytes = $resp.Content.ReadAsByteArrayAsync().GetAwaiter().GetResult()
        $sha = [System.Security.Cryptography.SHA256]::Create()
        try {
            $actualHash = [System.BitConverter]::ToString($sha.ComputeHash($bytes)).Replace('-', '')
        } finally {
            $sha.Dispose()
        }
        if ($actualHash -ne (Get-FileHash $chat[0].FullName -Algorithm SHA256).Hash) {
            throw "Uploaded bundle differs from local build: $assetUrl"
        }
        Write-Host "Static assets verified: $assetUrl (CORS OK, SHA-256 OK)"
    } finally {
        $client.Dispose()
    }
}
