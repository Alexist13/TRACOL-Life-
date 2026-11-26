#!/bin/sh
# Mise à jour automatique de TRACOL Life sur le NAS.
# Planificateur de tâches DSM : tâche « Script défini par l'utilisateur »,
# utilisateur root, toutes les heures :  sh /volume1/docker/tracol-life/update.sh
set -e
cd /volume1/docker/tracol-life
if docker compose version >/dev/null 2>&1; then DC="docker compose"; else DC="docker-compose"; fi
$DC pull -q
$DC up -d --remove-orphans
docker image prune -f >/dev/null
