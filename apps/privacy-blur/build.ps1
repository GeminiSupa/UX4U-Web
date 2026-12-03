# Builds dist\UX4U-Privacy-Blur.exe (and a .zip next to it) from source.
# Usage (from this folder):  powershell -ExecutionPolicy Bypass -File build.ps1
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

if (-not (Test-Path ".venv")) {
    python -m venv .venv
}
& .\.venv\Scripts\python.exe -m pip install --quiet --upgrade pip
& .\.venv\Scripts\python.exe -m pip install --quiet -r requirements.txt -r requirements-dev.txt

& .\.venv\Scripts\python.exe -m pytest -q tests
if ($LASTEXITCODE -ne 0) { throw "Tests failed, not building." }

& .\.venv\Scripts\python.exe -m PyInstaller --noconfirm --clean privacy_blur.spec
if ($LASTEXITCODE -ne 0) { throw "PyInstaller failed." }

$exe = "dist\UX4U-Privacy-Blur.exe"
$zip = "dist\UX4U-Privacy-Blur-win64.zip"
if (Test-Path $zip) { Remove-Item $zip }
Compress-Archive -Path $exe, "README.md", "THIRD_PARTY_NOTICES.md" -DestinationPath $zip

Get-Item $exe, $zip | ForEach-Object {
    $hash = (Get-FileHash $_.FullName -Algorithm SHA256).Hash
    "{0}  {1:N1} MB  SHA256 {2}" -f $_.Name, ($_.Length / 1MB), $hash
}
