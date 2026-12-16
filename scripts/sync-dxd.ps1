#Requires -Version 5.1
<#
  Publishes dist-client to the domestic entry server (ssh alias "dxd") so that
  https://dinqor.cn serves static files locally instead of proxying to Cloudflare Pages.

  Atomic: upload -> extract to a sibling directory -> rename swap (previous release kept as .prev).
  The nginx container bind-mounts the parent directory read-only, so no reload is needed for file changes.
#>
[CmdletBinding()]
param(
    [string]$SshHost = 'dxd',
    [string]$RemoteRoot = '/opt/aural/app/deploy/selfhost/assets/dinqor-web',
    [string]$Site = 'https://dinqor.cn',
    [switch]$SkipVerify
)

$ErrorActionPreference = 'Stop'
$frontendRoot = Split-Path $PSScriptRoot -Parent
$dist = Join-Path $frontendRoot 'dist-client'
if (!(Test-Path -LiteralPath (Join-Path $dist 'index.html'))) { throw 'dist-client is missing. Run pnpm run build:client first.' }
$version = (Get-Content (Join-Path $dist 'version.json') -Raw | ConvertFrom-Json).version
if (!$version) { throw 'dist-client/version.json has no version.' }

function Invoke-Checked([string]$Command, [string[]]$Arguments) {
    & $Command @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$Command failed (exit $LASTEXITCODE)." }
}

$archive = Join-Path ([System.IO.Path]::GetTempPath()) "dinqor-web-$version.tar.gz"
try {
    Invoke-Checked tar @('-czf', $archive, '-C', $dist, '.')
    Invoke-Checked scp @('-q', $archive, "${SshHost}:/tmp/dinqor-web.tar.gz")
    $remote = @"
set -e
root='$RemoteRoot'
rm -rf "`$root.new"; mkdir -p "`$root.new"
tar -xzf /tmp/dinqor-web.tar.gz -C "`$root.new"
test -f "`$root.new/index.html"
chmod -R a+rX "`$root.new"
rm -rf "`$root.prev"
if [ -d "`$root" ]; then mv "`$root" "`$root.prev"; fi
mv "`$root.new" "`$root"
rm -f /tmp/dinqor-web.tar.gz
echo "deployed `$(cat "`$root/version.json")"
"@
    # Leading comment line absorbs the UTF-8 BOM that Windows PowerShell prepends when piping to ssh.
    $remote = "# remote`n" + ($remote -replace "`r", '')
    $remote | ssh $SshHost 'bash -s'
    if ($LASTEXITCODE -ne 0) { throw 'Remote swap failed.' }
} finally {
    Remove-Item -LiteralPath $archive -ErrorAction SilentlyContinue
}

if (-not $SkipVerify) {
    $live = Invoke-RestMethod "$Site/version.json?verify=$version" -TimeoutSec 20
    if ($live.version -ne $version) { throw "dxd serves version $($live.version); expected $version." }
    Write-Host "dxd verified: $Site (version $version)"
}
