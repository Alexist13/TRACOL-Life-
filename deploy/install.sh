#!/bin/sh
# Installation (ou réparation) de TRACOL Life sur le NAS Synology.
#
# Lancement, en SSH sur le NAS (une seule commande) :
#   sudo sh -c 'docker run --rm --entrypoint cat ghcr.io/alexist13/tracol-life:latest /installer/install.sh | sh'
#
# Le script peut être relancé sans risque : il ne refait que ce qui manque et garde les données.
# Il ne contient aucun secret ; les mots de passe sont demandés pendant l'installation.

IMAGE="ghcr.io/alexist13/tracol-life:latest"
DOSSIER="/volume1/docker/tracol-life"
PORT=8095
CONTENEUR="tracol-life"

# ---------------------------------------------------------------- affichage
if [ -t 1 ]; then V="$(printf '\033[32m')"; R="$(printf '\033[31m')"; J="$(printf '\033[33m')"; G="$(printf '\033[1m')"; N="$(printf '\033[0m')"; else V= R= J= G= N=; fi
ETAPE=0
etape() { ETAPE=$((ETAPE + 1)); printf '\n%s[%s] %s%s\n' "$G" "$ETAPE" "$1" "$N"; }
ok() { printf '  %s✔%s %s\n' "$V" "$N" "$1"; }
info() { printf '  %s\n' "$1"; }
attention() { printf '  %s⚠ %s%s\n' "$J" "$1" "$N"; }
echec() {
  printf '\n  %s✘ %s%s\n' "$R" "$1" "$N"
  [ -n "$2" ] && printf '  → %s\n' "$2"
  printf '\n  Rien n'"'"'est perdu : corrige le point ci-dessus puis relance la même commande.\n\n'
  exit 1
}

# Le script arrive souvent par un tuyau (curl | sh) : on lit les réponses sur le terminal.
TTY=/dev/tty
[ -r "$TTY" ] || echec "Pas de terminal interactif." "Lance le script depuis une session SSH (Termius, Terminal…)."
demander() { # demander "question" [défaut]
  if [ -n "$2" ]; then printf '  %s [%s] : ' "$1" "$2" > "$TTY"; else printf '  %s : ' "$1" > "$TTY"; fi
  IFS= read -r REP < "$TTY" || REP=""
  [ -z "$REP" ] && REP="$2"
}
demander_secret() {
  printf '  %s : ' "$1" > "$TTY"
  stty -echo < "$TTY" 2> /dev/null
  IFS= read -r REP < "$TTY" || REP=""
  stty echo < "$TTY" 2> /dev/null
  printf '\n' > "$TTY"
}
json() { printf '%s' "$1" | sed 's/\\/\\\\/g; s/"/\\"/g'; }

printf '\n%sInstallation de TRACOL Life sur le NAS%s\n' "$G" "$N"
info "Durée : 2 à 5 minutes. Tu peux relancer ce script à tout moment."

# ---------------------------------------------------------------- 1. vérifications
etape "Vérifications"
[ "$(id -u)" = "0" ] || echec "Le script doit être lancé avec sudo." "Commande : sudo sh -c '…'"
ok "droits administrateur"

if [ -f /etc/synoinfo.conf ]; then ok "NAS Synology détecté"; else attention "ce n'est pas un NAS Synology : on continue quand même"; fi
[ -d /volume1 ] || echec "/volume1 introuvable." "Le script attend le volume de données du Synology en /volume1."

PATH="$PATH:/usr/local/bin:/var/packages/ContainerManager/target/usr/bin:/var/packages/Docker/target/usr/bin:/var/packages/Tailscale/target/bin"
export PATH
command -v docker > /dev/null 2>&1 || echec "Docker introuvable." "Installe « Container Manager » depuis le Centre de paquets de DSM."
docker info > /dev/null 2>&1 || echec "Docker ne répond pas." "Ouvre Container Manager dans DSM pour vérifier qu'il est démarré."
ok "Docker $(docker version --format '{{.Server.Version}}' 2> /dev/null)"

if docker compose version > /dev/null 2>&1; then COMPOSE="docker compose"; elif command -v docker-compose > /dev/null 2>&1; then COMPOSE="docker-compose"; else echec "docker compose introuvable." "Mets à jour Container Manager."; fi
ok "$COMPOSE"

command -v curl > /dev/null 2>&1 || echec "curl introuvable." ""
ok "curl"

# ---------------------------------------------------------------- 2. fichiers
etape "Dossier et fichiers dans $DOSSIER"
mkdir -p "$DOSSIER/pb_data" || echec "Impossible de créer $DOSSIER." "Vérifie que le dossier partagé « docker » existe sur volume1."
ok "dossier des données : $DOSSIER/pb_data"

if [ -f "$DOSSIER/docker-compose.yml" ]; then cp "$DOSSIER/docker-compose.yml" "$DOSSIER/docker-compose.yml.bak"; info "ancien docker-compose.yml sauvegardé en .bak"; fi
cat > "$DOSSIER/docker-compose.yml" << 'FIN_COMPOSE'
# À copier sur le NAS dans /volume1/docker/tracol-life/
services:
  tracol-life:
    image: ghcr.io/alexist13/tracol-life:latest
    container_name: tracol-life
    restart: unless-stopped
    ports:
      - "8095:8090" # 8090 est gardé pour le futur hub « Mes outils »
    environment:
      TZ: Europe/Paris
    volumes:
      - /volume1/docker/tracol-life/pb_data:/pb/pb_data
FIN_COMPOSE
ok "docker-compose.yml"

cat > "$DOSSIER/update.sh" << 'FIN_UPDATE'
#!/bin/sh
# Mise à jour automatique : à lancer toutes les heures par le Planificateur de tâches DSM (en root).
# Ne redémarre le conteneur que si une nouvelle image a été publiée par GitHub Actions.
cd /volume1/docker/tracol-life || exit 1
AVANT=$(docker image inspect --format '{{.Id}}' ghcr.io/alexist13/tracol-life:latest 2>/dev/null)
docker compose pull -q tracol-life || exit 1
APRES=$(docker image inspect --format '{{.Id}}' ghcr.io/alexist13/tracol-life:latest 2>/dev/null)
if [ "$AVANT" != "$APRES" ]; then
  docker compose up -d
  docker image prune -f > /dev/null
  echo "$(date '+%F %T') mise à jour : $APRES"
fi
FIN_UPDATE
chmod +x "$DOSSIER/update.sh"
[ "$COMPOSE" = "docker-compose" ] && sed -i 's/docker compose /docker-compose /' "$DOSSIER/update.sh"
ok "update.sh"

# ---------------------------------------------------------------- 3. démarrage
etape "Téléchargement de l'image et démarrage"
if ! docker ps --format '{{.Names}}' | grep -qx "$CONTENEUR"; then
  if (netstat -tln 2> /dev/null || ss -tln 2> /dev/null) | grep -q "[:.]$PORT "; then
    echec "Le port $PORT est déjà utilisé par un autre service." "Libère ce port, ou change « 8095 » dans $DOSSIER/docker-compose.yml puis relance."
  fi
fi
cd "$DOSSIER" || echec "Impossible d'aller dans $DOSSIER." ""
$COMPOSE pull -q > /tmp/tracol-pull.log 2>&1 || {
  cat /tmp/tracol-pull.log
  echec "Téléchargement de l'image impossible." "Si « denied » ou « unauthorized » : rends le paquet public sur GitHub (Packages → tracol-life → Package settings → Change visibility), ou lance « sudo docker login ghcr.io -u alexist13 » avec un jeton read:packages."
}
ok "image à jour"
$COMPOSE up -d > /tmp/tracol-up.log 2>&1 || { cat /tmp/tracol-up.log; echec "Le conteneur ne démarre pas." ""; }

info "attente du démarrage…"
i=0
until curl -fsS "http://127.0.0.1:$PORT/api/health" > /dev/null 2>&1; do
  i=$((i + 1))
  if [ $i -ge 45 ]; then
    docker logs --tail 30 "$CONTENEUR" 2>&1
    echec "L'appli ne répond pas après 90 secondes." "Les dernières lignes du journal sont affichées ci-dessus."
  fi
  sleep 2
done
VERSION=$(curl -fsS "http://127.0.0.1:$PORT/api/tracol/version" 2> /dev/null | sed -n 's/.*"version":"\([^"]*\)".*/\1/p')
ok "appli démarrée (${VERSION:-version inconnue}) sur http://127.0.0.1:$PORT"

# ---------------------------------------------------------------- 4. comptes
etape "Comptes"
info "Deux comptes avec le même e-mail : l'administrateur (gestion de la base, adresse /_/)"
info "et ton compte de l'appli. Les mots de passe ne sont enregistrés nulle part ailleurs :"
info "range-les dans ton gestionnaire de mots de passe."
while :; do
  demander "Ton e-mail"
  EMAIL="$REP"
  case "$EMAIL" in *@*.*) break ;; *) attention "adresse e-mail invalide" ;; esac
done

while :; do
  demander_secret "Mot de passe administrateur (10 caractères minimum)"
  ADMIN_PW="$REP"
  [ ${#ADMIN_PW} -ge 10 ] || { attention "trop court"; continue; }
  demander_secret "Confirme le mot de passe administrateur"
  [ "$REP" = "$ADMIN_PW" ] && break
  attention "les deux saisies sont différentes"
done
docker exec "$CONTENEUR" /pb/pocketbase superuser upsert "$EMAIL" "$ADMIN_PW" --dir=/pb/pb_data > /tmp/tracol-su.log 2>&1 || {
  cat /tmp/tracol-su.log
  echec "Création du compte administrateur impossible." ""
}
ok "compte administrateur prêt"

JETON=$(curl -fsS -X POST "http://127.0.0.1:$PORT/api/collections/_superusers/auth-with-password" \
  -H 'Content-Type: application/json' \
  -d "{\"identity\":\"$(json "$EMAIL")\",\"password\":\"$(json "$ADMIN_PW")\"}" 2> /dev/null | sed -n 's/.*"token":"\([^"]*\)".*/\1/p')
[ -n "$JETON" ] || echec "Connexion administrateur impossible." "Relance le script."

EXISTE=$(curl -fsS -G "http://127.0.0.1:$PORT/api/collections/users/records" -H "Authorization: $JETON" \
  --data-urlencode "filter=email='$EMAIL'" 2> /dev/null | sed -n 's/.*"totalItems":\([0-9]*\).*/\1/p')
if [ "${EXISTE:-0}" -gt 0 ]; then
  ok "ton compte de l'appli existe déjà (mot de passe inchangé)"
else
  demander "Ton prénom (affiché dans l'appli)" ""
  PRENOM="$REP"
  while :; do
    demander_secret "Mot de passe de l'appli (8 caractères minimum, Entrée = le même que l'administrateur)"
    APP_PW="$REP"
    [ -z "$APP_PW" ] && { APP_PW="$ADMIN_PW"; break; }
    [ ${#APP_PW} -ge 8 ] || { attention "trop court"; continue; }
    demander_secret "Confirme le mot de passe de l'appli"
    [ "$REP" = "$APP_PW" ] && break
    attention "les deux saisies sont différentes"
  done
  REPONSE=$(curl -sS -X POST "http://127.0.0.1:$PORT/api/collections/users/records" \
    -H "Authorization: $JETON" -H 'Content-Type: application/json' \
    -d "{\"email\":\"$(json "$EMAIL")\",\"password\":\"$(json "$APP_PW")\",\"passwordConfirm\":\"$(json "$APP_PW")\",\"verified\":true,\"prenom\":\"$(json "$PRENOM")\"}" 2>&1)
  case "$REPONSE" in
    *'"id"'*) ok "ton compte de l'appli est créé" ;;
    *) printf '%s\n' "$REPONSE"; echec "Création du compte de l'appli impossible." "" ;;
  esac
fi
ADMIN_PW= APP_PW= JETON=

# ---------------------------------------------------------------- 5. HTTPS
etape "Adresse HTTPS avec Tailscale (nécessaire pour installer l'appli sur l'iPhone)"
ADRESSE=""
if ! command -v tailscale > /dev/null 2>&1; then
  attention "Tailscale introuvable sur le NAS : étape sautée."
  info "Installe Tailscale depuis le Centre de paquets, puis relance ce script."
else
  # Nom du NAS lui-même (bloc « Self »), pas celui d'un autre appareil du réseau Tailscale.
  NOM=$(tailscale status --json 2> /dev/null | tr -d '\n' | sed -n 's/.*"Self": *{[^}]*"DNSName": *"\([^"]*\)".*/\1/p' | sed 's/\.$//')
  if [ -z "$NOM" ]; then
    attention "Tailscale n'est pas connecté sur le NAS : étape sautée."
    info "Ouvre l'appli Tailscale dans DSM, connecte-la, puis relance ce script."
  else
    TSIP=$(tailscale ip -4 2> /dev/null | head -n1)
    ok "nom Tailscale du NAS : $NOM ($TSIP)"
    EXISTANT=$(tailscale serve status 2> /dev/null)
    if printf '%s' "$EXISTANT" | grep -q "127.0.0.1:$PORT"; then
      # Déjà configuré lors d'une installation précédente : on n'y touche pas.
      ADRESSE=$(printf '%s' "$EXISTANT" | grep -o 'https://[^ ]*' | head -n1)
      ok "adresse HTTPS déjà configurée"
    elif ! ip -4 addr 2> /dev/null | grep -q "inet $TSIP/"; then
      # Sur Synology, Tailscale tourne souvent en « userspace » : le NAS ne peut pas se joindre
      # lui-même par son adresse Tailscale, donc pas de vérification possible d'ici.
      # Le port 8443 évite tout conflit avec DSM, qui occupe déjà le 443.
      if tailscale serve --bg --https=8443 "http://127.0.0.1:$PORT" > /tmp/tracol-serve.log 2>&1; then
        ADRESSE="https://$NOM:8443"
        info "Tailscale en mode « userspace » : vérifie l'adresse depuis l'iPhone."
      fi
    else
      for P in 443 8443; do
        tailscale serve --bg --https=$P "http://127.0.0.1:$PORT" > /tmp/tracol-serve.log 2>&1 || continue
        [ "$P" = "443" ] && URL="https://$NOM" || URL="https://$NOM:$P"
        info "vérification de $URL (jusqu'à 2 minutes) …"
        j=0
        # --resolve : le NAS ne résout pas toujours ses propres noms Tailscale.
        until curl -fsS --max-time 10 --resolve "$NOM:$P:$TSIP" "$URL/api/health" > /dev/null 2>&1; do
          j=$((j + 1))
          [ $j -ge 8 ] && break
          sleep 4 # le premier certificat peut prendre quelques secondes
        done
        if [ $j -lt 8 ]; then ADRESSE="$URL"; break; fi
        tailscale serve --https=$P off > /dev/null 2>&1
        attention "le port $P ne fonctionne pas, essai suivant"
      done
    fi
    if [ -n "$ADRESSE" ]; then
      ok "appli accessible sur $ADRESSE"
    else
      cat /tmp/tracol-serve.log 2> /dev/null
      attention "HTTPS non configuré."
      info "Dans la console Tailscale (login.tailscale.com) : DNS → activer « MagicDNS » et"
      info "« HTTPS Certificates », puis relance ce script."
    fi
  fi
fi

# ---------------------------------------------------------------- fin
printf '\n%s✔ TRACOL Life est installé.%s\n\n' "$V$G" "$N"
if [ -n "$ADRESSE" ]; then
  info "Sur l'iPhone (Tailscale actif) : Safari → $ADRESSE"
  info "puis Partager → « Sur l'écran d'accueil »."
  info "Administration de la base : $ADRESSE/_/"
else
  info "Pour l'instant, à la maison : http://<adresse-du-NAS>:$PORT"
  info "(l'installation sur l'écran d'accueil demande l'adresse HTTPS : voir l'étape 5)"
fi
printf '\n  %sDernière étape, dans DSM (une seule fois) : la mise à jour automatique%s\n' "$G" "$N"
info "Panneau de configuration → Planificateur de tâches → Créer → Tâche planifiée →"
info "Script défini par l'utilisateur. Utilisateur : root. Planification : tous les jours,"
info "toutes les heures. Script : sh $DOSSIER/update.sh"
printf '\n'
