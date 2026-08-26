$ErrorActionPreference = 'Continue'

function Write-Log($message, $level = "INFO") {
    $timestamp = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
    Write-Host "[$timestamp] [$level] $message"
}

function Test-Port($port) {
    try {
        $client = New-Object Net.Sockets.TcpClient("127.0.0.1", $port)
        $client.Close()
        return $true
    } catch {
        return $false
    }
}

if ($PSScriptRoot) { $project_root = $PSScriptRoot } else { $project_root = (Get-Location).Path }

Write-Log "Starting development servers..."
Write-Log "Next.js will be available at http://localhost:6174"
Write-Log "FastAPI will be available at http://localhost:8000"

if (Test-Port 6174) {
    Write-Log "Port 6174 (Next.js) is already in use" "WARN"
} else {
    Write-Log "Port 6174 (Next.js) is available"
}
if (Test-Port 8000) {
    Write-Log "Port 8000 (FastAPI) is already in use" "WARN"
} else {
    Write-Log "Port 8000 (FastAPI) is available"
}

# Start backend with uvicorn
Write-Log "Starting FastAPI backend..."
$venv_python = "$project_root\backend\venv\Scripts\python.exe"
$python_exe = if (Test-Path $venv_python) { $venv_python } else { "python" }
$backend_proc = Start-Process -WindowStyle Hidden -FilePath $python_exe -ArgumentList "-m", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--reload" -WorkingDirectory (Join-Path $project_root "backend") -PassThru

Start-Sleep -Seconds 3

# Start frontend with Next.js
Write-Log "Starting Next.js frontend..."
$frontend_proc = Start-Process -WindowStyle Hidden -FilePath "cmd.exe" -ArgumentList "/c", "npm", "run", "dev" -WorkingDirectory (Join-Path $project_root "frontend") -PassThru

Write-Log ""
Write-Log "Servers starting..."
Write-Log "Frontend: http://localhost:6174"
Write-Log "Backend:  http://localhost:8000"

while ($true) {
    Start-Sleep -Seconds 1
}
