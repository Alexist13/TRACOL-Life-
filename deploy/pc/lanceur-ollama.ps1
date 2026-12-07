# Lanceur d'Ollama pour TRACOL Life (PC Windows).
# Petit service qui écoute sur le port 11435 et ne sait faire que deux choses :
#   GET  /etat   → { "ollama": true|false }   (Ollama répond-il ?)
#   POST /lancer → démarre Ollama s'il ne tourne pas, attend jusqu'à 60 s, répond { "ok": true|false, "message": "…" }
# Aucun mot de passe : l'action est sans danger (au pire, Ollama démarre), et seules les adresses du
# NAS sont acceptées (ici et dans le pare-feu Windows). Installé par installer-lanceur.ps1.
param(
  [int]$Port = 11435,
  [string[]]$Autorises = @("192.168.1.31", "100.77.166.58", "127.0.0.1")
)
$ErrorActionPreference = "Continue"
$journal = Join-Path $env:LOCALAPPDATA "TRACOL\lanceur.log"

function Ecrire($texte) {
  try {
    "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') $texte" | Add-Content -Path $journal -Encoding UTF8
    if ((Get-Item $journal).Length -gt 200KB) { Get-Content $journal -Tail 200 | Set-Content $journal -Encoding UTF8 }
  } catch {}
}

function OllamaRepond {
  try {
    $r = Invoke-WebRequest -Uri "http://127.0.0.1:11434/api/version" -UseBasicParsing -TimeoutSec 3
    return $r.StatusCode -eq 200
  } catch { return $false }
}

function LancerOllama {
  if (OllamaRepond) { return @{ ok = $true; message = "Ollama tournait déjà." } }
  $appli = Join-Path $env:LOCALAPPDATA "Programs\Ollama\ollama app.exe"
  $exe = Join-Path $env:LOCALAPPDATA "Programs\Ollama\ollama.exe"
  try {
    if (Test-Path $appli) {
      # L'appli de la barre des tâches : elle démarre le serveur avec les réglages de l'utilisateur.
      Get-Process -Name "ollama app" -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
      Start-Process -FilePath $appli
    } elseif (Test-Path $exe) {
      Start-Process -FilePath $exe -ArgumentList "serve" -WindowStyle Hidden
    } else {
      $cmd = Get-Command ollama -ErrorAction SilentlyContinue
      if (-not $cmd) { return @{ ok = $false; message = "Ollama n'est pas installé sur le PC." } }
      Start-Process -FilePath $cmd.Source -ArgumentList "serve" -WindowStyle Hidden
    }
  } catch {
    return @{ ok = $false; message = "Démarrage impossible : $($_.Exception.Message)" }
  }
  for ($i = 0; $i -lt 30; $i++) {
    Start-Sleep -Seconds 2
    if (OllamaRepond) { return @{ ok = $true; message = "Ollama est lancé." } }
  }
  return @{ ok = $false; message = "Ollama a été démarré mais ne répond pas après 60 secondes." }
}

function Repondre($flux, [int]$code, $objet) {
  $corps = [System.Text.Encoding]::UTF8.GetBytes(($objet | ConvertTo-Json -Compress))
  $statut = @{ 200 = "OK"; 403 = "Forbidden"; 404 = "Not Found" }[$code]
  $entete = "HTTP/1.1 $code $statut`r`nContent-Type: application/json; charset=utf-8`r`nContent-Length: $($corps.Length)`r`nConnection: close`r`n`r`n"
  $octets = [System.Text.Encoding]::ASCII.GetBytes($entete)
  $flux.Write($octets, 0, $octets.Length)
  $flux.Write($corps, 0, $corps.Length)
  $flux.Flush()
}

# Une seule instance (la tâche planifiée peut se relancer)
$mutex = New-Object System.Threading.Mutex($false, "Local\TRACOL-lanceur-ollama")
if (-not $mutex.WaitOne(0)) { exit 0 }

$ecoute = New-Object System.Net.Sockets.TcpListener([System.Net.IPAddress]::Any, $Port)
$ecoute.Start()
Ecrire "Lanceur démarré sur le port $Port"
while ($true) {
  $client = $ecoute.AcceptTcpClient()
  try {
    $client.ReceiveTimeout = 5000
    $client.SendTimeout = 5000
    $flux = $client.GetStream()
    $ip = $client.Client.RemoteEndPoint.Address
    if ($ip.IsIPv4MappedToIPv6) { $ip = $ip.MapToIPv4() }
    $lecteur = New-Object System.IO.StreamReader($flux, [System.Text.Encoding]::ASCII, $false, 1024, $true)
    $ligne = $lecteur.ReadLine()
    while ($true) { $h = $lecteur.ReadLine(); if ($h -eq $null -or $h -eq "") { break } }
    if ($Autorises -notcontains $ip.ToString()) {
      Ecrire "Refusé : $ip"
      Repondre $flux 403 @{ ok = $false; message = "adresse non autorisée" }
    } elseif ($ligne -match "^GET /etat") {
      Repondre $flux 200 @{ ollama = (OllamaRepond) }
    } elseif ($ligne -match "^POST /lancer") {
      Ecrire "Demande de lancement depuis $ip"
      $res = LancerOllama
      Ecrire $res.message
      Repondre $flux 200 $res
    } else {
      Repondre $flux 404 @{ ok = $false; message = "inconnu" }
    }
  } catch {
    Ecrire "Erreur : $($_.Exception.Message)"
  } finally {
    $client.Close()
  }
}
