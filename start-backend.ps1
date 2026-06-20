$ErrorActionPreference = "Stop"

$BundledPython = "$env:USERPROFILE\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe"
if (Test-Path $BundledPython) {
  $Python = $BundledPython
} else {
  $Python = "py"
}

Set-Location "$PSScriptRoot\backend"
& $Python -m pip install -r requirements.txt
$env:PYTHONPATH = "."
& $Python -m uvicorn app.main:app --host 0.0.0.0 --port 8000
