#!/bin/sh
# Installation (ou réparation) du serveur de notifications ntfy sur le NAS Synology, partagé par
# toutes les applis. Lancé par l'installation de TRACOL Life, ou seul :
#   sudo sh -c 'docker pull -q ghcr.io/alexist13/tracol-life:latest && docker run --rm --entrypoint cat ghcr.io/alexist13/tracol-life:latest /installer/ntfy/install.sh | sh'
#
# Relançable sans risque : garde les comptes, les jetons et les messages.
# Ajouter une appli ensuite : sudo sh /volume1/docker/ntfy/ntfy-appli.sh nom-appli

DOSSIER="/volume1/docker/ntfy"
PORT=8096
HTTPS=8444
RESEAU="ntfy-partage"

if [ -t 1 ]; then V="$(printf '\033[32m')"; R="$(printf '\033[31m')"; J="$(printf '\033[33m')"; G="$(printf '\033[1m')"; N="$(printf '\033[0m')"; else V= R= J= G= N=; fi
ok() { printf '  %s✔%s %s\n' "$V" "$N" "$1"; }
info() { printf '  %s\n' "$1"; }
attention() { printf '  %s⚠ %s%s\n' "$J" "$1" "$N"; }
echec() {
  printf '\n  %s✘ %s%s\n' "$R" "$1" "$N"
  [ -n "$2" ] && printf '  → %s\n' "$2"
  printf '\n  Rien n'"'"'est perdu : corrige le point ci-dessus puis relance la même commande.\n\n'
  exit 1
}
TTY=/dev/tty
[ -r "$TTY" ] || echec "Pas de terminal interactif." "Lance le script depuis une session SSH (Termius, Terminal…)."
demander() {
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
env_set() { grep -v "^$1=" "$DOSSIER/.env" > "$DOSSIER/.env.tmp" 2> /dev/null; printf '%s=%s\n' "$1" "$2" >> "$DOSSIER/.env.tmp"; mv "$DOSSIER/.env.tmp" "$DOSSIER/.env"; chmod 600 "$DOSSIER/.env"; }

printf '\n%sServeur de notifications ntfy (partagé par les applis du NAS)%s\n' "$G" "$N"

# ---------------------------------------------------------------- vérifications
[ "$(id -u)" = "0" ] || echec "Le script doit être lancé avec sudo." ""
[ -d /volume1 ] || echec "/volume1 introuvable." "Le script attend le volume de données du Synology en /volume1."
PATH="$PATH:/usr/local/bin:/var/packages/ContainerManager/target/usr/bin:/var/packages/Docker/target/usr/bin:/var/packages/Tailscale/target/bin"
export PATH
command -v docker > /dev/null 2>&1 || echec "Docker introuvable." "Installe « Container Manager » depuis le Centre de paquets de DSM."
if docker compose version > /dev/null 2>&1; then COMPOSE="docker compose -p ntfy"; elif command -v docker-compose > /dev/null 2>&1; then COMPOSE="docker-compose -p ntfy"; else echec "docker compose introuvable." "Mets à jour Container Manager."; fi
command -v curl > /dev/null 2>&1 || echec "curl introuvable." ""
PROJET=$(docker inspect --format '{{index .Config.Labels "com.docker.compose.project"}}' ntfy 2> /dev/null)
if [ -n "$PROJET" ] && [ "$PROJET" != "ntfy" ]; then
  echec "Un autre conteneur s'appelle déjà « ntfy » (projet « $PROJET »)." "Supprime-le ou renomme-le dans Container Manager, puis relance."
fi

# ---------------------------------------------------------------- reprise de l'ancienne installation
# Une version précédente installait ntfy dans TRACOL Life (conteneur tracol-ntfy) : on reprend
# ses comptes, ses jetons et ses messages.
mkdir -p "$DOSSIER" || echec "Impossible de créer $DOSSIER." ""
if docker ps -a --format '{{.Names}}' | grep -qx tracol-ntfy; then
  docker stop tracol-ntfy > /dev/null 2>&1
  if [ ! -f "$DOSSIER/data/user.db" ] && [ -d /volume1/docker/tracol-life/ntfy ]; then
    rm -rf "$DOSSIER/data"
    mv /volume1/docker/tracol-life/ntfy "$DOSSIER/data" || echec "Impossible de déplacer les données de l'ancien ntfy." ""
    ok "comptes et jetons de l'ancienne installation repris"
  fi
  docker rm tracol-ntfy > /dev/null 2>&1
fi
mkdir -p "$DOSSIER/data"

# ---------------------------------------------------------------- fichiers
if [ -f "$DOSSIER/docker-compose.yml" ]; then cp "$DOSSIER/docker-compose.yml" "$DOSSIER/docker-compose.yml.bak"; fi
cat > "$DOSSIER/docker-compose.yml" << 'FIN_NTFY_COMPOSE'
# Serveur de notifications ntfy du NAS, partagé par toutes les applis.
# Installé dans /volume1/docker/ntfy/ par install.sh (voir le README de TRACOL Life).
services:
  ntfy:
    image: binwiederhier/ntfy:v2.15.0
    container_name: ntfy
    restart: unless-stopped
    command: serve
    ports:
      - "8096:80" # pour les applis hors Docker : http://<adresse-du-NAS>:8096
    environment:
      TZ: Europe/Paris
      # Écrits par install.sh dans .env : adresse HTTPS Tailscale et relais iOS (ntfy.sh ne reçoit
      # que l'identifiant du message, jamais le texte). Les deux vont ensemble, ou aucun.
      NTFY_BASE_URL: ${NTFY_BASE_URL:-}
      NTFY_UPSTREAM_BASE_URL: ${NTFY_UPSTREAM_BASE_URL:-}
      NTFY_CACHE_FILE: /var/lib/ntfy/cache.db
      NTFY_AUTH_FILE: /var/lib/ntfy/user.db
      NTFY_AUTH_DEFAULT_ACCESS: deny-all # privé : sans compte, ni lecture ni envoi
      NTFY_BEHIND_PROXY: "true"
    volumes:
      - /volume1/docker/ntfy/data:/var/lib/ntfy
    networks:
      - default
      - partage

# Les applis en Docker rejoignent ce réseau et envoient à http://ntfy
networks:
  partage:
    external: true
    name: ntfy-partage
FIN_NTFY_COMPOSE
cat > "$DOSSIER/ntfy-appli.sh" << 'FIN_NTFY_APPLI'
#!/bin/sh
# Ajoute une appli au serveur ntfy du NAS : un compte qui peut seulement envoyer, sur les sujets
# qui commencent par le nom de l'appli, et un jeton d'accès.
#
#   sudo sh /volume1/docker/ntfy/ntfy-appli.sh monappli           affiche le jeton et le mode d'emploi
#   sudo sh /volume1/docker/ntfy/ntfy-appli.sh --jeton monappli   n'affiche que le jeton (pour un script)
#
# Chaque lancement crée un nouveau jeton (les anciens restent valables) : range-le tout de suite.
DOSSIER=/volume1/docker/ntfy
SEUL=""
[ "$1" = "--jeton" ] && { SEUL=1; shift; }
APPLI="$1"
case "$APPLI" in
  "" | *[!a-z0-9_-]*) echo "Usage : sudo sh $DOSSIER/ntfy-appli.sh [--jeton] nom-appli   (minuscules, chiffres, - et _)" >&2; exit 2 ;;
esac
[ "$(id -u)" = "0" ] || { echo "À lancer avec sudo." >&2; exit 1; }
PATH="$PATH:/usr/local/bin:/var/packages/ContainerManager/target/usr/bin:/var/packages/Docker/target/usr/bin"
docker ps --format '{{.Names}}' | grep -qx ntfy || { echo "Le serveur ntfy n'est pas démarré." >&2; exit 1; }

COMPTE="$APPLI-appli"
if ! docker exec ntfy ntfy user list 2>&1 | grep -q "user $COMPTE "; then
  # Mot de passe aléatoire, jamais utilisé : l'appli se connecte avec son jeton.
  MDP=$(head -c 24 /dev/urandom | od -An -tx1 | tr -d ' \n')
  docker exec -e NTFY_PASSWORD="$MDP" ntfy ntfy user add "$COMPTE" > /dev/null 2>&1 || { echo "Création du compte $COMPTE impossible." >&2; exit 1; }
fi
docker exec ntfy ntfy access "$COMPTE" "$APPLI*" write-only > /dev/null 2>&1 || { echo "Droits de $COMPTE impossibles à régler." >&2; exit 1; }
JETON=$(docker exec ntfy ntfy token add --label="$APPLI" "$COMPTE" 2>&1 | grep -o 'tk_[a-z0-9]*' | head -n1)
[ -n "$JETON" ] || { echo "Création du jeton impossible." >&2; exit 1; }

if [ -n "$SEUL" ]; then
  printf '%s\n' "$JETON"
  exit 0
fi
ADRESSE=$(sed -n 's/^NTFY_BASE_URL=//p' "$DOSSIER/.env" 2> /dev/null | tail -n1)
cat << FIN

  Appli « $APPLI » ajoutée à ntfy.
  Compte   : $COMPTE (envoi seulement, sujets « $APPLI… »)
  Jeton    : $JETON
             → range-le dans ton gestionnaire de mots de passe ; il ne sera plus affiché.

  Adresse pour envoyer :
    - appli en Docker sur le NAS (réseau « ntfy-partage ») : http://ntfy
    - autre appli sur le NAS ou à la maison               : http://<adresse-du-NAS>:8096
    - ailleurs, avec Tailscale                            : ${ADRESSE:-(HTTPS non configuré)}

  Exemple :
    curl -H "Authorization: Bearer <jeton>" -H "Title: Bonjour" -d "Ça marche" http://<adresse-du-NAS>:8096/$APPLI

  Sur l'iPhone : dans l'appli ntfy, « + » → sujet « $APPLI » → « Utiliser un autre serveur » → ${ADRESSE:-l'adresse HTTPS}.

FIN
FIN_NTFY_APPLI
chmod +x "$DOSSIER/ntfy-appli.sh"
touch "$DOSSIER/.env" && chmod 600 "$DOSSIER/.env"
docker network inspect "$RESEAU" > /dev/null 2>&1 || docker network create "$RESEAU" > /dev/null || echec "Création du réseau Docker « $RESEAU » impossible." ""
ok "fichiers dans $DOSSIER"

# ---------------------------------------------------------------- adresse HTTPS (Tailscale)
ADRESSE=""
NOM=""
command -v tailscale > /dev/null 2>&1 && NOM=$(tailscale status --json 2> /dev/null | tr -d '\n' | sed -n 's/.*"Self": *{[^}]*"DNSName": *"\([^"]*\)".*/\1/p' | sed 's/\.$//')
if [ -z "$NOM" ]; then
  attention "Tailscale absent ou déconnecté : ntfy ne marchera qu'à la maison, sans notification instantanée sur iPhone."
  info "Connecte Tailscale dans DSM, puis relance ce script."
else
  if tailscale serve status 2> /dev/null | grep -q "127.0.0.1:$PORT"; then
    ok "adresse HTTPS déjà configurée"
  else
    tailscale serve --bg --https=$HTTPS "http://127.0.0.1:$PORT" > /tmp/ntfy-serve.log 2>&1 || { cat /tmp/ntfy-serve.log; echec "Adresse HTTPS impossible à configurer." "Console Tailscale → DNS : activer MagicDNS et HTTPS Certificates."; }
  fi
  ADRESSE="https://$NOM:$HTTPS"
  env_set NTFY_BASE_URL "$ADRESSE"
  env_set NTFY_UPSTREAM_BASE_URL "https://ntfy.sh"
fi

# ---------------------------------------------------------------- démarrage
if ! docker ps --format '{{.Names}}' | grep -qx ntfy; then
  if (netstat -tln 2> /dev/null || ss -tln 2> /dev/null) | grep -q "[:.]$PORT "; then
    echec "Le port $PORT est déjà utilisé par un autre service." "Libère ce port, ou change « 8096 » dans $DOSSIER/docker-compose.yml puis relance."
  fi
fi
cd "$DOSSIER" || echec "Impossible d'aller dans $DOSSIER." ""
$COMPOSE pull -q > /tmp/ntfy-pull.log 2>&1 || { cat /tmp/ntfy-pull.log; echec "Téléchargement de l'image ntfy impossible." ""; }
$COMPOSE up -d > /tmp/ntfy-up.log 2>&1 || { cat /tmp/ntfy-up.log; echec "ntfy ne démarre pas." ""; }
i=0
until curl -fsS "http://127.0.0.1:$PORT/v1/health" 2> /dev/null | grep -q '"healthy":true'; do
  i=$((i + 1))
  if [ $i -ge 30 ]; then
    docker logs --tail 20 ntfy 2>&1
    echec "ntfy ne répond pas après 60 secondes." "Les dernières lignes du journal sont affichées ci-dessus."
  fi
  sleep 2
done
ok "ntfy démarré${ADRESSE:+ sur $ADRESSE}"

# ---------------------------------------------------------------- compte de l'iPhone (lecture de tous les sujets)
EXISTANT=$(docker exec ntfy ntfy user list 2>&1 | sed -n 's/^user \([a-z0-9_-]*\) (role: user.*/\1/p' | grep -v -- '-appli$' | head -n1)
DEFAUT="${EXISTANT:-$NTFY_UTILISATEUR}"
while :; do
  demander "Ton nom d'utilisateur ntfy (pour l'iPhone)" "${DEFAUT:-iphone}"
  UTILISATEUR="$REP"
  case "$UTILISATEUR" in *-appli | "" | *[!a-z0-9_-]*) attention "minuscules, chiffres, - et _ seulement (et pas de nom finissant par -appli)" ;; *) break ;; esac
done
if docker exec ntfy ntfy user list 2>&1 | grep -q "user $UTILISATEUR "; then
  ok "le compte « $UTILISATEUR » existe déjà (mot de passe inchangé)"
else
  while :; do
    demander_secret "Mot de passe ntfy de « $UTILISATEUR » (8 caractères minimum)"
    MDP="$REP"
    [ ${#MDP} -ge 8 ] || { attention "trop court"; continue; }
    demander_secret "Confirme le mot de passe"
    [ "$REP" = "$MDP" ] && break
    attention "les deux saisies sont différentes"
  done
  docker exec -e NTFY_PASSWORD="$MDP" ntfy ntfy user add "$UTILISATEUR" > /tmp/ntfy-user.log 2>&1 || { cat /tmp/ntfy-user.log; echec "Création du compte impossible." ""; }
  MDP= REP=
  ok "compte « $UTILISATEUR » créé (range le mot de passe dans ton gestionnaire)"
fi
docker exec ntfy ntfy access "$UTILISATEUR" '*' read-only > /dev/null 2>&1 || echec "Droits de lecture impossibles à régler." ""
ok "« $UTILISATEUR » peut lire tous les sujets"

printf '\n  %s✔ ntfy est prêt.%s\n' "$V$G" "$N"
info "Ajouter une appli : sudo sh $DOSSIER/ntfy-appli.sh nom-appli"
if [ -n "$ADRESSE" ]; then
  info "Sur l'iPhone (une seule fois) : appli « ntfy » (App Store) → Réglages → Utilisateurs →"
  info "ajouter : serveur $ADRESSE, utilisateur « $UTILISATEUR » et son mot de passe."
  info "Puis, pour chaque appli : « + » → sujet (ex. « tracol ») → « Utiliser un autre serveur » → $ADRESSE."
fi
printf '\n'
