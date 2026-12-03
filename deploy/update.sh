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
