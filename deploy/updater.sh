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
