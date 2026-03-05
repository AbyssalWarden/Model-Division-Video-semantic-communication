# Start-dev helper: activates the existing venv under data/ and starts the backend in DEV mode
# Usage: .\scripts\start-dev.ps1

$venvActivate = Join-Path $PSScriptRoot "..\data\Scripts\Activate.ps1"
if (Test-Path $venvActivate) {
    Write-Output "Activating venv: $venvActivate"
    . $venvActivate
} else {
    Write-Output "No venv activate script found at $venvActivate. Ensure you have a Python venv at ./data"
}

# Ensure env var is set for this session
$env:MDVSC_DEV_MODE = '1'
Write-Output "Starting backend in DEV mode (MDVSC_DEV_MODE=1)"
python ..\backend\app.py
