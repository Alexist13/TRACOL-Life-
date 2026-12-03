#!/bin/sh
# PocketBase en local : base dans .pb/pb_data, hooks et migrations lus directement dans server/.
# L'interface de développement (npm run dev:web) envoie /api vers ce serveur.
set -e
[ -x .pb/pocketbase ] || sh scripts/pb-install.sh
exec .pb/pocketbase serve --http=127.0.0.1:8090 --dir=.pb/pb_data \
  --migrationsDir=server/pb_migrations --hooksDir=server/pb_hooks --publicDir=web/build --dev
