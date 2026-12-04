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
