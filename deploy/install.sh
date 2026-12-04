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
NTFY_PORT=8096
NTFY_HTTPS=8444
NTFY_CONTENEUR="tracol-ntfy"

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
      # Valeurs écrites par install.sh dans le fichier .env (lisible par root seulement, hors Git)
      NTFY_URL: http://tracol-ntfy
      NTFY_TOKEN: ${NTFY_TOKEN:-}
      TRACOL_URL: ${TRACOL_URL:-}
    volumes:
      - /volume1/docker/tracol-life/pb_data:/pb/pb_data

  # Mise à jour automatique : vérifie toutes les heures (et à la demande depuis Plus → Mise à jour)
  # qu'une nouvelle image a été publiée, et redémarre l'appli si c'est le cas.
  updater:
    image: docker:27.5.1-cli
    container_name: tracol-life-updater
    restart: unless-stopped
    entrypoint: ["sh", "/volume1/docker/tracol-life/updater.sh"]
    environment:
      TZ: Europe/Paris
    volumes:
      - /var/run/docker.sock:/var/run/docker.sock
      - /root/.docker:/root/.docker:ro # identifiants « docker login » du NAS (si l'image est privée)
      - /volume1/docker/tracol-life:/volume1/docker/tracol-life

  # Notifications sur l'iPhone. Privé : sans compte, personne ne peut lire ni publier.
  # upstream-base-url : seul un signal de réveil (identifiant du message) passe par ntfy.sh, pas le texte.
  ntfy:
    image: binwiederhier/ntfy:v2.15.0
    container_name: tracol-ntfy
    restart: unless-stopped
    command: serve
    ports:
      - "8096:80"
    environment:
      TZ: Europe/Paris
      NTFY_BASE_URL: ${NTFY_BASE_URL:-}
      NTFY_UPSTREAM_BASE_URL: ${NTFY_UPSTREAM_BASE_URL:-}
      NTFY_CACHE_FILE: /var/lib/ntfy/cache.db
      NTFY_AUTH_FILE: /var/lib/ntfy/user.db
      NTFY_AUTH_DEFAULT_ACCESS: deny-all
      NTFY_BEHIND_PROXY: "true"
    volumes:
      - /volume1/docker/tracol-life/ntfy:/var/lib/ntfy
FIN_COMPOSE
ok "docker-compose.yml"

cat > "$DOSSIER/update.sh" << 'FIN_UPDATE'
#!/bin/sh
# Met TRACOL Life à jour si une nouvelle image a été publiée par GitHub Actions.
# Lancé toutes les heures par le conteneur tracol-life-updater ; peut aussi être lancé à la main :
#   sudo sh /volume1/docker/tracol-life/update.sh
DOSSIER=/volume1/docker/tracol-life
IMAGE=ghcr.io/alexist13/tracol-life:latest
ETAT="$DOSSIER/pb_data/.maj_etat.json"
cd "$DOSSIER" || exit 1
if docker compose version > /dev/null 2>&1; then C="docker compose"; else C="docker-compose"; fi
# Même nom de projet que le conteneur en place (évite de créer un doublon).
P=$(docker inspect --format '{{index .Config.Labels "com.docker.compose.project"}}' tracol-life 2> /dev/null)
C="$C -p ${P:-tracol-life}"
# État lu par l'appli (Plus → Mise à jour). Le détail d'une erreur est nettoyé pour rester du JSON valide.
etat() {
  D=$(printf '%s' "$2" | tr '\n\t' '  ' | tr -d '"\\' | cut -c1-300)
  printf '{"verifie":%s,"resultat":"%s","detail":"%s"}\n' "$(date +%s)" "$1" "$D" > "$ETAT.tmp" && mv "$ETAT.tmp" "$ETAT"
}

AVANT=$(docker image inspect --format '{{.Id}}' "$IMAGE" 2> /dev/null)
if ! SORTIE=$(docker pull -q "$IMAGE" 2>&1); then
  echo "$SORTIE"
  etat "erreur" "$SORTIE"
  exit 1
fi
APRES=$(docker image inspect --format '{{.Id}}' "$IMAGE" 2> /dev/null)
if [ "$AVANT" != "$APRES" ]; then
  etat "installation"
  if ! SORTIE=$($C up -d --no-deps tracol-life 2>&1); then
    echo "$SORTIE"
    etat "erreur" "$SORTIE"
    exit 1
  fi
  docker image prune -f > /dev/null
  # Les scripts de mise à jour se mettent à jour eux-mêmes depuis la nouvelle image
  # (remplacement par mv : le script en cours d'exécution n'est pas modifié).
  for F in update.sh updater.sh; do
    if docker run --rm --entrypoint cat "$IMAGE" "/installer/$F" > "$F.nouveau" 2> /dev/null && [ -s "$F.nouveau" ]; then
      mv "$F.nouveau" "$F"
    else
      rm -f "$F.nouveau"
    fi
  done
  etat "mise_a_jour"
  echo "$(date '+%F %T') mise à jour : $APRES"
else
  etat "a_jour"
fi
FIN_UPDATE
cat > "$DOSSIER/updater.sh" << 'FIN_UPDATER'
#!/bin/sh
# Boucle du conteneur tracol-life-updater : lance update.sh toutes les heures, ou tout de suite
# quand l'appli le demande (bouton « Mettre à jour maintenant », qui crée le fichier DEMANDE).
DOSSIER=/volume1/docker/tracol-life
DEMANDE="$DOSSIER/pb_data/.maj_demandee"
DERNIER=0
while true; do
  MAINTENANT=$(date +%s)
  if [ -f "$DEMANDE" ] || [ $((MAINTENANT - DERNIER)) -ge 3600 ]; then
    rm -f "$DEMANDE"
    sh "$DOSSIER/update.sh"
    DERNIER=$MAINTENANT
  fi
  sleep 15
done
FIN_UPDATER
chmod +x "$DOSSIER/update.sh" "$DOSSIER/updater.sh"
ok "update.sh et updater.sh (mise à jour automatique)"

# ---------------------------------------------------------------- 3. démarrage
etape "Téléchargement de l'image et démarrage"
if ! docker ps --format '{{.Names}}' | grep -qx "$CONTENEUR"; then
  if (netstat -tln 2> /dev/null || ss -tln 2> /dev/null) | grep -q "[:.]$PORT "; then
    echec "Le port $PORT est déjà utilisé par un autre service." "Libère ce port, ou change « 8095 » dans $DOSSIER/docker-compose.yml puis relance."
  fi
fi
if ! docker ps --format '{{.Names}}' | grep -qx "$NTFY_CONTENEUR"; then
  if (netstat -tln 2> /dev/null || ss -tln 2> /dev/null) | grep -q "[:.]$NTFY_PORT "; then
    echec "Le port $NTFY_PORT (notifications ntfy) est déjà utilisé par un autre service." "Libère ce port, ou change « 8096 » dans $DOSSIER/docker-compose.yml puis relance."
  fi
fi
cd "$DOSSIER" || echec "Impossible d'aller dans $DOSSIER." ""
# Réglages propres à ce NAS (adresses, jeton ntfy) : fichier .env lu par docker compose, root seulement.
touch .env && chmod 600 .env || echec "Impossible de créer $DOSSIER/.env." ""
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

# ---------------------------------------------------------------- 6. notifications
etape "Notifications sur l'iPhone (ntfy)"
# env_set CLE VALEUR : remplace ou ajoute une ligne du fichier .env
env_set() { grep -v "^$1=" "$DOSSIER/.env" > "$DOSSIER/.env.tmp" 2> /dev/null; printf '%s=%s\n' "$1" "$2" >> "$DOSSIER/.env.tmp"; mv "$DOSSIER/.env.tmp" "$DOSSIER/.env"; chmod 600 "$DOSSIER/.env"; }
env_get() { sed -n "s/^$1=//p" "$DOSSIER/.env" 2> /dev/null | tail -n1; }
NTFY_ADRESSE=""
NTFY="docker exec $NTFY_CONTENEUR ntfy"
if [ -z "$NOM" ]; then
  attention "Pas d'adresse Tailscale : étape sautée (l'iPhone doit joindre ntfy en HTTPS)."
else
  EXISTANT=$(tailscale serve status 2> /dev/null)
  if printf '%s' "$EXISTANT" | grep -q "127.0.0.1:$NTFY_PORT"; then
    ok "adresse HTTPS de ntfy déjà configurée"
  else
    tailscale serve --bg --https=$NTFY_HTTPS "http://127.0.0.1:$NTFY_PORT" > /tmp/tracol-serve-ntfy.log 2>&1 || {
      cat /tmp/tracol-serve-ntfy.log
      echec "Adresse HTTPS de ntfy impossible à configurer." ""
    }
  fi
  NTFY_ADRESSE="https://$NOM:$NTFY_HTTPS"
  env_set NTFY_BASE_URL "$NTFY_ADRESSE"
  env_set NTFY_UPSTREAM_BASE_URL "https://ntfy.sh"
  [ -n "$ADRESSE" ] && env_set TRACOL_URL "$ADRESSE"
  $COMPOSE up -d ntfy > /tmp/tracol-up.log 2>&1 || { cat /tmp/tracol-up.log; echec "ntfy ne démarre pas." ""; }
  i=0
  until curl -fsS "http://127.0.0.1:$NTFY_PORT/v1/health" 2> /dev/null | grep -q '"healthy":true'; do
    i=$((i + 1))
    if [ $i -ge 30 ]; then
      docker logs --tail 20 "$NTFY_CONTENEUR" 2>&1
      echec "ntfy ne répond pas après 60 secondes." "Les dernières lignes du journal sont affichées ci-dessus."
    fi
    sleep 2
  done
  ok "ntfy démarré sur $NTFY_ADRESSE"

  # Compte de l'appli : publie seulement, sur les sujets « tracol… ». Mot de passe aléatoire jamais utilisé (jeton).
  if ! $NTFY user list 2>&1 | grep -q "user tracol-appli "; then
    MDP=$(head -c 24 /dev/urandom | od -An -tx1 | tr -d ' \n')
    docker exec -e NTFY_PASSWORD="$MDP" "$NTFY_CONTENEUR" ntfy user add tracol-appli > /tmp/tracol-ntfy.log 2>&1 || { cat /tmp/tracol-ntfy.log; echec "Création du compte ntfy de l'appli impossible." ""; }
    MDP=
  fi
  $NTFY access tracol-appli 'tracol*' write-only > /dev/null 2>&1 || echec "Droits ntfy de l'appli impossibles à régler." ""
  JETON_NTFY=$(env_get NTFY_TOKEN)
  if [ -z "$JETON_NTFY" ] || ! curl -fsS -o /dev/null -H "Authorization: Bearer $JETON_NTFY" "http://127.0.0.1:$NTFY_PORT/v1/account" 2> /dev/null; then
    JETON_NTFY=$($NTFY token add tracol-appli 2>&1 | grep -o 'tk_[a-z0-9]*' | head -n1)
    [ -n "$JETON_NTFY" ] || echec "Création du jeton ntfy impossible." ""
    env_set NTFY_TOKEN "$JETON_NTFY"
  fi
  ok "compte de l'appli prêt (jeton gardé dans $DOSSIER/.env)"

  # Compte de l'iPhone : lit seulement.
  DEFAUT=$(printf '%s' "${EMAIL%%@*}" | tr 'A-Z' 'a-z' | tr -cd 'a-z0-9_-')
  while :; do
    demander "Nom d'utilisateur ntfy pour l'iPhone" "${DEFAUT:-iphone}"
    NTFY_USER="$REP"
    case "$NTFY_USER" in tracol-appli | "" | *[!a-z0-9_-]*) attention "lettres minuscules, chiffres, - et _ seulement (et pas tracol-appli)" ;; *) break ;; esac
  done
  if $NTFY user list 2>&1 | grep -q "user $NTFY_USER "; then
    ok "le compte ntfy « $NTFY_USER » existe déjà (mot de passe inchangé)"
  else
    while :; do
      demander_secret "Mot de passe ntfy de l'iPhone (8 caractères minimum)"
      NTFY_PW="$REP"
      [ ${#NTFY_PW} -ge 8 ] || { attention "trop court"; continue; }
      demander_secret "Confirme le mot de passe ntfy"
      [ "$REP" = "$NTFY_PW" ] && break
      attention "les deux saisies sont différentes"
    done
    docker exec -e NTFY_PASSWORD="$NTFY_PW" "$NTFY_CONTENEUR" ntfy user add "$NTFY_USER" > /tmp/tracol-ntfy.log 2>&1 || { cat /tmp/tracol-ntfy.log; echec "Création du compte ntfy de l'iPhone impossible." ""; }
    NTFY_PW= REP=
    ok "compte ntfy « $NTFY_USER » créé"
  fi
  $NTFY access "$NTFY_USER" 'tracol*' read-only > /dev/null 2>&1 || echec "Droits ntfy de l'iPhone impossibles à régler." ""

  # L'appli reçoit l'adresse de ntfy et son jeton (redémarrage du conteneur).
  $COMPOSE up -d tracol-life > /tmp/tracol-up.log 2>&1 || { cat /tmp/tracol-up.log; echec "Redémarrage de l'appli impossible." ""; }
  i=0
  until curl -fsS "http://127.0.0.1:$PORT/api/health" > /dev/null 2>&1; do
    i=$((i + 1)); [ $i -ge 45 ] && echec "L'appli ne répond pas après 90 secondes." ""; sleep 2
  done
  if curl -fsS -o /dev/null -H "Authorization: Bearer $JETON_NTFY" -H "Title: TRACOL Life" -H "Tags: white_check_mark" \
    -d "Les notifications fonctionnent." "http://127.0.0.1:$NTFY_PORT/tracol" 2> /dev/null; then
    ok "notification de test envoyée sur le sujet « tracol »"
  else
    attention "l'envoi de la notification de test a échoué"
  fi
  JETON_NTFY=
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
if [ -n "$NTFY_ADRESSE" ]; then
  printf '\n  %sNotifications sur l'"'"'iPhone (une seule fois)%s\n' "$G" "$N"
  info "1. App Store : installe « ntfy »."
  info "2. Dans ntfy : Réglages → Utilisateurs → ajouter : serveur $NTFY_ADRESSE,"
  info "   utilisateur « $NTFY_USER » et son mot de passe."
  info "3. « + » → sujet « tracol » → « Utiliser un autre serveur » → $NTFY_ADRESSE → S'abonner."
  info "4. Dans TRACOL Life : Plus → Notifications → « Envoyer une notification de test »."
fi
printf '\n  %sMise à jour automatique%s\n' "$G" "$N"
info "Le conteneur tracol-life-updater vérifie toutes les heures s'il y a une nouvelle version."
info "Pour forcer : dans l'appli, Plus → Mise à jour → « Mettre à jour maintenant »."
info "Si tu avais créé la tâche « update.sh » dans le Planificateur de tâches DSM, tu peux la supprimer."
printf '\n'
