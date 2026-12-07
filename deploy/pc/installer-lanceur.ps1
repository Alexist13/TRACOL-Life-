# Installe le lanceur d'Ollama de TRACOL Life sur le PC (à lancer UNE fois, PowerShell en administrateur).
#   1. copie lanceur-ollama.ps1 dans %LOCALAPPDATA%\TRACOL
#   2. crée la tâche planifiée « TRACOL lanceur Ollama » (à l'ouverture de ta session, fenêtre cachée)
#   3. ouvre le port 11435 dans le pare-feu, pour le NAS seulement
# Retour arrière : desinstaller-lanceur.ps1
$ErrorActionPreference = "Stop"
$estAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $estAdmin) { Write-Host "Relance PowerShell en administrateur (clic droit > Exécuter en tant qu'administrateur)." -ForegroundColor Red; exit 1 }

$dossier = Join-Path $env:LOCALAPPDATA "TRACOL"
New-Item -ItemType Directory -Force -Path $dossier | Out-Null
$script = Join-Path $dossier "lanceur-ollama.ps1"
Invoke-WebRequest -UseBasicParsing -Uri "https://raw.githubusercontent.com/Alexist13/TRACOL-Life-/main/deploy/pc/lanceur-ollama.ps1" -OutFile $script

$utilisateur = "$env:USERDOMAIN\$env:USERNAME"
$action = New-ScheduledTaskAction -Execute "powershell.exe" -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$script`""
$declencheur = New-ScheduledTaskTrigger -AtLogOn -User $utilisateur
$principal = New-ScheduledTaskPrincipal -UserId $utilisateur -LogonType Interactive -RunLevel Limited
$reglages = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 99 -RestartInterval (New-TimeSpan -Minutes 1)
Register-ScheduledTask -TaskName "TRACOL lanceur Ollama" -Action $action -Trigger $declencheur -Principal $principal -Settings $reglages -Force | Out-Null

Get-NetFirewallRule -DisplayName "TRACOL lanceur Ollama" -ErrorAction SilentlyContinue | Remove-NetFirewallRule
New-NetFirewallRule -DisplayName "TRACOL lanceur Ollama" -Direction Inbound -Protocol TCP -LocalPort 11435 -RemoteAddress 192.168.1.31,100.77.166.58 -Action Allow | Out-Null

Start-ScheduledTask -TaskName "TRACOL lanceur Ollama"
Start-Sleep -Seconds 3
try {
  $r = Invoke-RestMethod -Uri "http://127.0.0.1:11435/etat" -TimeoutSec 5
  Write-Host "OK : lanceur installé (Ollama $(if ($r.ollama) { 'allumé' } else { 'arrêté' }))." -ForegroundColor Green
} catch {
  Write-Host "Le lanceur ne répond pas : voir $dossier\lanceur.log" -ForegroundColor Red
}
