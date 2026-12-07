# Retire le lanceur d'Ollama de TRACOL Life (PowerShell en administrateur).
Stop-ScheduledTask -TaskName "TRACOL lanceur Ollama" -ErrorAction SilentlyContinue
Unregister-ScheduledTask -TaskName "TRACOL lanceur Ollama" -Confirm:$false -ErrorAction SilentlyContinue
Get-NetFirewallRule -DisplayName "TRACOL lanceur Ollama" -ErrorAction SilentlyContinue | Remove-NetFirewallRule
Get-CimInstance Win32_Process -Filter "Name = 'powershell.exe'" | Where-Object { $_.CommandLine -like "*lanceur-ollama.ps1*" } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
Remove-Item -Recurse -Force (Join-Path $env:LOCALAPPDATA "TRACOL") -ErrorAction SilentlyContinue
Write-Host "OK : lanceur retiré." -ForegroundColor Green
