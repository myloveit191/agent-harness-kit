# Thin wrapper: finds or downloads the source, then runs installer/install.mjs.
[CmdletBinding()]
param(
    [string]$Target = (Get-Location).Path,
    [Alias("Profile")]
    [string]$ProfileName,
    [string]$Clients,
    [switch]$Force,
    [switch]$Yes,
    [switch]$Check,
    [switch]$DryRun
)

$ErrorActionPreference = "Stop"
$RepoUrl = if ($env:AGENT_HARNESS_REPO) { $env:AGENT_HARNESS_REPO } else { "https://github.com/myloveit191/agent-harness-kit" }
# A release tag by default; set AGENT_HARNESS_REF to install a branch or another tag.
$Ref = if ($env:AGENT_HARNESS_REF) { $env:AGENT_HARNESS_REF } else { "v0.2.0" }

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    throw "agent-harness-kit requires Node.js 22 or newer."
}
if ([int]((node --version).TrimStart("v").Split(".")[0]) -lt 22) {
    throw "agent-harness-kit requires Node.js 22 or newer."
}

$installerArgs = @("--target", $Target)
if ($ProfileName) { $installerArgs += @("--profile", $ProfileName) }
if ($Clients) { $installerArgs += @("--clients", $Clients) }
if ($Force) { $installerArgs += "--force" }
if ($Yes) { $installerArgs += "--yes" }
if ($Check) { $installerArgs += "--check" }
if ($DryRun) { $installerArgs += "--dry-run" }

$tempDirectory = $null
try {
    $installer = if ($PSScriptRoot) { Join-Path $PSScriptRoot "installer/install.mjs" } else { $null }
    if (-not $installer -or -not (Test-Path -LiteralPath $installer)) {
        $tempDirectory = Join-Path ([System.IO.Path]::GetTempPath()) ("agent-harness-kit-" + [System.Guid]::NewGuid().ToString("N"))
        New-Item -ItemType Directory -Path $tempDirectory | Out-Null
        $archive = Join-Path $tempDirectory "source.zip"
        Write-Host "Downloading $RepoUrl ($Ref)..."
        Invoke-WebRequest -Uri "$RepoUrl/archive/$Ref.zip" -OutFile $archive
        Expand-Archive -LiteralPath $archive -DestinationPath $tempDirectory
        $sourceDirectory = Get-ChildItem -LiteralPath $tempDirectory -Directory | Select-Object -First 1
        $installer = Join-Path $sourceDirectory.FullName "installer/install.mjs"
        if (-not (Test-Path -LiteralPath $installer)) {
            throw "The downloaded version ($Ref) has no installer/install.mjs."
        }
    }
    & node $installer @installerArgs
    $code = $LASTEXITCODE
}
finally {
    if ($tempDirectory) { Remove-Item -LiteralPath $tempDirectory -Recurse -Force }
}
if ($code -ne 0) { throw "agent-harness-kit installer exited with code $code." }
