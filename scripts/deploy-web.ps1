#Requires -Version 7.2
[CmdletBinding()]
param(
    [switch]$DryRun,
    [string]$AssetBaseUrl = 'https://static.dsircity.top',
    [switch]$SkipAssetSync
)

$ErrorActionPreference = 'Stop'
$frontendRoot = Split-Path $PSScriptRoot -Parent
$SiteUrl = [uri]'https://www.lyraora.com'
$normalizedAssetOrigin = ''
if ($AssetBaseUrl) {
    $parsed = [uri]$AssetBaseUrl
    if ($parsed.Scheme -ne 'https' -or $parsed.AbsoluteUri -ne "$($parsed.GetLeftPart([System.UriPartial]::Authority))/") {
        throw "AssetBaseUrl must be a bare HTTPS origin: $AssetBaseUrl"
    }
    $normalizedAssetOrigin = $parsed.GetLeftPart([System.UriPartial]::Authority)
}
Get-Command node, pnpm -ErrorAction Stop | Out-Null

function Invoke-CheckedCommand {
    param([string]$Command, [string[]]$Arguments)
    & $Command @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$Command failed (exit $LASTEXITCODE). Deployment stopped." }
}

$client = $null
$previousAssetBaseUrl = $env:VITE_ASSET_BASE_URL
Push-Location $frontendRoot
try {
    if ($normalizedAssetOrigin) {
        $env:VITE_ASSET_BASE_URL = $normalizedAssetOrigin
    } else {
        Remove-Item Env:VITE_ASSET_BASE_URL -ErrorAction SilentlyContinue
    }
    Write-Host 'Deploying the current working tree, including any uncommitted changes:'
    if ($normalizedAssetOrigin) {
        Write-Host "Asset CDN origin: $normalizedAssetOrigin"
    }
    Invoke-CheckedCommand git @('status', '--short')
    Invoke-CheckedCommand git @('log', '-1', '--oneline')
    Invoke-CheckedCommand pnpm @('run', 'check:architecture')
    Invoke-CheckedCommand pnpm @('run', 'check:i18n')
    if ($DryRun) {
        Invoke-CheckedCommand pnpm @('run', 'deploy:pages:dry-run', '--verify-build')
        return
    }
    if ($normalizedAssetOrigin -and -not $SkipAssetSync) {
        # Build first, upload assets to dxd, then publish HTML to Pages so new references never 404.
        Invoke-CheckedCommand node @('scripts/deploy-pages.mjs', '--build-only')
        & (Join-Path $PSScriptRoot 'sync-static-assets.ps1') -AssetOrigin $normalizedAssetOrigin -AllowedOrigin $SiteUrl.AbsoluteUri.TrimEnd('/')
        Invoke-CheckedCommand node @('scripts/deploy-pages.mjs', '--skip-build')
    } else {
        Invoke-CheckedCommand pnpm @('run', 'deploy:pages')
    }
    $dist = Join-Path $frontendRoot 'dist-client'
    $version = (Get-Content (Join-Path $dist 'version.json') -Raw | ConvertFrom-Json).version
    if (!$version) { throw 'Build did not produce a version.' }
    foreach ($file in @('index.html', '_headers', '_redirects')) {
        if (!(Test-Path -LiteralPath (Join-Path $dist $file))) { throw "Missing build artifact: $file" }
    }
    # Verify the custom production domain, not just the temporary deployment URL.
    $client = [System.Net.Http.HttpClient]::new()
    $client.Timeout = [TimeSpan]::FromSeconds(20)
    $client.DefaultRequestHeaders.UserAgent.ParseAdd('Mozilla/5.0 WebDeploymentVerifier')
    $origin = $SiteUrl.AbsoluteUri.TrimEnd('/')
    $assetHostOrigin = if ($normalizedAssetOrigin) { $normalizedAssetOrigin } else { $origin }
    $verified = $false
    for ($attempt = 1; $attempt -le 6; $attempt++) {
        try {
            $remote = $client.GetStringAsync("$origin/version.json?verify=$version-$attempt").GetAwaiter().GetResult() | ConvertFrom-Json
            if ($remote.version -ne $version) { throw "Production version is still $($remote.version); expected $version." }
            $html = $client.GetStringAsync("$origin/workspace/agent").GetAwaiter().GetResult()
            $localHtml = Get-Content (Join-Path $dist 'index.html') -Raw
            $assetPrefix = if ($normalizedAssetOrigin) { [regex]::Escape($normalizedAssetOrigin) } else { '' }
            $assets = [regex]::Matches($localHtml, "(?:src|href)=`"($assetPrefix/assets/[^`" ]+\.(?:js|css))`"")
            if (!$assets.Count) { throw 'No entry assets in the build.' }
            foreach ($asset in $assets) {
                if (!$html.Contains($asset.Groups[1].Value)) { throw "Production HTML has stale entry asset: $($asset.Groups[1].Value)" }
            }
            $chat = @(Get-ChildItem (Join-Path $dist 'assets/WorkspaceAgentChat-*.js'))
            if ($chat.Count -ne 1) { throw 'Expected one workspace chat bundle.' }
            $chatUrl = "$assetHostOrigin/assets/$($chat[0].Name)"
            $bytes = $client.GetByteArrayAsync($chatUrl).GetAwaiter().GetResult()
            $actualHash = [Convert]::ToHexString([System.Security.Cryptography.SHA256]::HashData($bytes))
            if ($actualHash -ne (Get-FileHash $chat[0].FullName -Algorithm SHA256).Hash) {
                throw "Production chat bundle differs from the local build: $chatUrl"
            }
            $verified = $true
            break
        } catch {
            Write-Warning "Verification $attempt/6: $($_.Exception.Message)"
            if ($attempt -lt 6) { Start-Sleep -Seconds 5 }
        }
    }
    if (!$verified) { throw 'Upload completed, but production verification failed. Check Pages deployment status before deploying again.' }
    Write-Host "Production verified: $origin (version $version, assets $assetHostOrigin)"
} finally {
    if ($null -eq $previousAssetBaseUrl) {
        Remove-Item Env:VITE_ASSET_BASE_URL -ErrorAction SilentlyContinue
    } else {
        $env:VITE_ASSET_BASE_URL = $previousAssetBaseUrl
    }
    if ($client) { $client.Dispose() }
    Pop-Location
}
