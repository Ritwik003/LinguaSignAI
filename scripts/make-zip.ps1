# Builds a shareable archive of SignScribe.
#
# Excludes what the recipient can regenerate locally (node_modules, .venv, the 1 GB dataset)
# and what would not survive the trip anyway: a copied .venv holds absolute paths from this
# machine, and node_modules holds platform-specific binaries.
#
# KEEPS models/ (unreproducible without re-downloading the dataset), ml/data/landmarks.csv
# (so the model can be retrained without it), and public/wasm + public/models (so the only
# network calls needed on the far side are npm install and pip install).
#
# Personal calibration is left out.

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$stage = Join-Path $env:TEMP "signscribe-share"
$out = Join-Path $root "SignScribe.zip"

if (Test-Path $stage) { Remove-Item $stage -Recurse -Force }
if (Test-Path $out) { Remove-Item $out -Force }

robocopy $root $stage /E /NFL /NDL /NJH /NJS /NC /NS /NP `
    /XD node_modules .venv venv .next .git __pycache__ .pytest_cache archive `
        (Join-Path $root "asl_alphabet_test") `
    /XF *.zip calibration.json .env.local | Out-Null

# robocopy uses 0-7 for success; 8+ is a real failure. Clear it so the non-zero "files were
# copied" code does not surface as a script failure.
if ($LASTEXITCODE -ge 8) { throw "robocopy failed with $LASTEXITCODE" }
$global:LASTEXITCODE = 0

Compress-Archive -Path (Join-Path $stage "*") -DestinationPath $out -CompressionLevel Optimal
Remove-Item $stage -Recurse -Force

$size = (Get-Item $out).Length / 1MB
Write-Output ("Created {0} ({1:N1} MB)" -f $out, $size)
