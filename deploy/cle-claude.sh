#!/bin/sh
# Enregistre (ou retire) la clé de l'API Claude pour l'analyse des photos de repas.
# La clé est tapée sans s'afficher et rangée dans /volume1/docker/tracol-life/.env (lisible par root seulement).
#   sudo sh -c 'docker run --rm --entrypoint cat ghcr.io/alexist13/tracol-life:latest /installer/cle-claude.sh | sh'
DOSSIER=/volume1/docker/tracol-life
TTY=/dev/tty
[ "$(id -u)" = 0 ] || { echo "Lance-moi avec sudo."; exit 1; }
[ -f "$DOSSIER/docker-compose.yml" ] || { echo "TRACOL Life n'est pas installé dans $DOSSIER."; exit 1; }
export PATH="/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:$PATH"
if docker compose version > /dev/null 2>&1; then C="docker compose"; else C="docker-compose"; fi
P=$(docker inspect --format '{{index .Config.Labels "com.docker.compose.project"}}' tracol-life 2> /dev/null)

printf 'Clé API Claude (sk-ant-…, Entrée vide = retirer la clé) : ' > "$TTY"
stty -echo < "$TTY" 2> /dev/null
IFS= read -r CLE < "$TTY" || CLE=""
stty echo < "$TTY" 2> /dev/null
printf '\n' > "$TTY"
case "$CLE" in "" | sk-ant-*) ;; *) echo "Ça ne ressemble pas à une clé Claude (elle commence par sk-ant-)."; exit 1 ;; esac

touch "$DOSSIER/.env"
grep -v '^ANTHROPIC_API_KEY=' "$DOSSIER/.env" > "$DOSSIER/.env.tmp"
[ -n "$CLE" ] && printf 'ANTHROPIC_API_KEY=%s\n' "$CLE" >> "$DOSSIER/.env.tmp"
mv "$DOSSIER/.env.tmp" "$DOSSIER/.env"
chmod 600 "$DOSSIER/.env"
CLE=

# docker-compose.yml à jour depuis l'image (il doit transmettre la clé à l'appli).
cd "$DOSSIER" || exit 1
if docker run --rm --entrypoint cat ghcr.io/alexist13/tracol-life:latest /installer/docker-compose.yml > docker-compose.yml.nouveau 2> /dev/null \
  && [ -s docker-compose.yml.nouveau ] && $C -f docker-compose.yml.nouveau config -q > /dev/null 2>&1; then
  cmp -s docker-compose.yml.nouveau docker-compose.yml || cp docker-compose.yml docker-compose.yml.bak
  mv docker-compose.yml.nouveau docker-compose.yml
else
  rm -f docker-compose.yml.nouveau
fi
$C -p "${P:-tracol-life}" up -d --no-deps tracol-life > /dev/null 2>&1 || { echo "Redémarrage de l'appli impossible."; exit 1; }
if grep -q '^ANTHROPIC_API_KEY=' "$DOSSIER/.env"; then
  echo "✔ Clé enregistrée. Dans l'appli : Plus → Analyse des photos doit afficher « clé enregistrée »."
else
  echo "✔ Clé retirée : les photos seront analysées par le PC uniquement."
fi
