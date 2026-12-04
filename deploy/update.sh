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
  # docker-compose.yml suit aussi l'image (nouveaux réglages), s'il est valide ; sinon on garde l'ancien.
  if docker run --rm --entrypoint cat "$IMAGE" /installer/docker-compose.yml > docker-compose.yml.nouveau 2> /dev/null \
    && [ -s docker-compose.yml.nouveau ] && $C -f docker-compose.yml.nouveau config -q > /dev/null 2>&1; then
    cmp -s docker-compose.yml.nouveau docker-compose.yml || cp docker-compose.yml docker-compose.yml.bak
    mv docker-compose.yml.nouveau docker-compose.yml
  else
    rm -f docker-compose.yml.nouveau
  fi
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
