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
etat() { printf '{"verifie":%s,"resultat":"%s"}\n' "$(date +%s)" "$1" > "$ETAT.tmp" && mv "$ETAT.tmp" "$ETAT"; }

AVANT=$(docker image inspect --format '{{.Id}}' "$IMAGE" 2> /dev/null)
if ! $C pull -q tracol-life; then
  etat "erreur"
  exit 1
fi
APRES=$(docker image inspect --format '{{.Id}}' "$IMAGE" 2> /dev/null)
if [ "$AVANT" != "$APRES" ]; then
  etat "installation"
  $C up -d --no-deps tracol-life || { etat "erreur"; exit 1; }
  docker image prune -f > /dev/null
  etat "mise_a_jour"
  echo "$(date '+%F %T') mise à jour : $APRES"
else
  etat "a_jour"
fi
