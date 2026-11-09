# Restart helper: uvicorn 0.31.0's --reload on Windows stalls - WatchFiles
# detects changes but never terminates the spawned worker, so edits are served
# from old code. Worse: killing the reloader leaves the multiprocessing worker
# orphaned, still holding :8000 and serving. This script reaps both and starts
# a fresh backend WITHOUT --reload.
#
# Usage:  powershell -ExecutionPolicy Bypass -File backend\start-backend.ps1
#         (press Ctrl+C to stop the server)
#
# NOTE: keep this file pure ASCII and CRLF. Windows PowerShell 5.1 reads
# BOM-less files as ANSI, so an em dash (E2 80 94) decodes to "..." with a
# smart double quote at the end, which the 5.1 parser treats as a string
# opener - it tore this file apart with "missing terminator" parse errors.

$port = 8000

# 1) Free the port (covers a live server).
$old = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
if ($old) {
    $old | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }
}

# 2) Reap orphaned uvicorn workers: multiprocessing-spawned children whose
#    parent reloader no longer exists. They inherit the port socket, so the
#    port can free up only after they die. Parent check keeps live
#    non-uvicorn multiprocessing tasks safe.
Get-CimInstance Win32_Process -Filter "Name='python.exe'" | ForEach-Object {
    $cl = $_.CommandLine
    if ($cl -and
        $cl -match 'from multiprocessing\.spawn import spawn_main' -and
        $cl -match '--multiprocessing-fork' -and
        $cl -match 'parent_pid=(\d+)')
    {
        $parentId = $Matches[1]
        if (-not (Get-Process -Id $parentId -ErrorAction SilentlyContinue)) {
            Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue
        }
    }
}

Start-Sleep -Seconds 3

if (Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue) {
    Write-Warning "Port $port is still held after cleanup - another app may own it."
}

# 3) Start fresh (no --reload: the WatchFiles reloader stalls on Windows).
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
& "$root\venv\Scripts\activate.ps1"
Set-Location $root
python -m uvicorn app.main:app --host 0.0.0.0 --port $port
