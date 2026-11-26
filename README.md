# 🔥 TRACOL Life

Objectifs du foyer (santé, sport, finance, projets), façon Duolingo : **une petite victoire par jour**.
Check-in quotidien de moins de 2 minutes, série à protéger, jokers, XP, rappels sur le téléphone,
objectifs personnels et communs.

Hébergé sur le NAS, utilisable sur iPhone et PC (page web installable). L'architecture est décrite
dans [ARCHITECTURE.md](ARCHITECTURE.md), la feuille de route dans les issues GitHub.

---

## Installation sur le NAS

Une commande à la fois, en SSH sur le NAS, sauf mention contraire.

### 1. Récupérer l'image (une seule fois)

L'image est construite par GitHub Actions à chaque push sur `main` :
`ghcr.io/alexist13/tracol-life:latest`. Si le dépôt est privé, l'image l'est aussi. Deux options :

- **Simple** : sur GitHub, *Your profile → Packages → tracol-life → Package settings → Change visibility → Public*.
  L'image ne contient aucun secret ni aucune donnée.
- **Privée** : créer un jeton GitHub *classic* avec uniquement `read:packages`, puis sur le NAS :

```sh
sudo docker login ghcr.io -u alexist13
```
(coller le jeton quand le mot de passe est demandé ; il reste dans le gestionnaire de mots de passe)

### 2. Dossier et fichiers

```sh
sudo mkdir -p /volume1/docker/tracol-life/pb_data
```

Copier `deploy/docker-compose.yml` et `deploy/update.sh` dans `/volume1/docker/tracol-life/`
(File Station ou `scp`). Dans `docker-compose.yml`, remplacer `APP_URL` par l'adresse de l'étape 4.

### 3. Démarrer

```sh
cd /volume1/docker/tracol-life
```
```sh
sudo docker compose up -d
```
Vérifier : `sudo docker logs --tail 20 tracol-life 2>&1` doit afficher `Server started at http://0.0.0.0:8090`.

### 4. HTTPS avec Tailscale (obligatoire pour installer l'appli sur iPhone)

Dans la console Tailscale : *DNS → activer MagicDNS et HTTPS Certificates*. Puis sur le NAS :

```sh
sudo tailscale serve --bg --https=443 http://127.0.0.1:8095
```
```sh
sudo tailscale serve status
```
L'adresse affichée (`https://<nom-du-nas>.<tailnet>.ts.net`) est celle de l'appli.
*À vérifier sur DSM : si le port 443 pose problème, utiliser `--https=8443`.*

### 5. Compte administrateur et comptes du foyer

```sh
read -s PB_PW
```
(taper le mot de passe admin, rien ne s'affiche, Entrée)

```sh
sudo docker exec tracol-life /pb/pocketbase superuser upsert TON_EMAIL "$PB_PW" --dir=/pb/pb_data
```

Puis dans le navigateur : `https://<adresse>/_/` → collection **users** → *New record* : un compte
pour toi, un pour ta femme (e-mail, mot de passe, prénom dans `name`). Les habitudes de départ sont
créées automatiquement.

### 6. Mise à jour automatique

DSM → *Panneau de configuration → Planificateur de tâches → Créer → Tâche planifiée → Script défini par l'utilisateur* :
- Utilisateur : `root`, fréquence : toutes les heures
- Script : `sh /volume1/docker/tracol-life/update.sh`

### 7. Sauvegardes

- Le dossier `pb_data` est dans le partage `docker`, déjà couvert par les instantanés Btrfs.
- En plus : admin PocketBase → *Settings → Backups* → sauvegarde automatique quotidienne
  (copie propre de la base, contrairement à une copie brute du fichier SQLite).

## Sur le téléphone

1. Safari → l'adresse Tailscale → *Partager → Sur l'écran d'accueil*.
2. Appli **ntfy** (ou ntfy.sh installé en web app) → s'abonner au sujet affiché dans *Réglages*
   (bouton *Générer*, puis *Tester*).
3. Choisir l'heure du rappel. Une relance part une heure après si la journée n'est pas validée.

Ta femme a besoin de Tailscale sur son téléphone pour utiliser l'appli hors de la maison
(à la maison, `http://192.168.1.31:8095` fonctionne aussi, mais sans installation en appli).

---

## Développement

```sh
npm test                      # calculs : série, jokers, XP, objectifs
cd web && npm install
npm run dev                   # page web sur http://localhost:5173 (API redirigée vers :8090)
```

PocketBase en local (binaire téléchargé depuis GitHub, version indiquée dans le `Dockerfile`) :

```sh
TZ=Europe/Paris ./pocketbase serve --dir=./pb_data \
  --migrationsDir=server/pb_migrations --hooksDir=server/pb_hooks \
  --publicDir=web/dist --automigrate=false
```

Arborescence :

```
server/pb_migrations/   schéma de la base
server/pb_hooks/        routes /api/tracol/*, rappels ntfy, habitudes par défaut
server/pb_hooks/lib/    stats.js (calculs purs, testés), service.js (accès base)
server/tests/           tests Node (npm test)
web/                    PWA Svelte (écrans Aujourd'hui, Objectifs, Réglages)
deploy/                 docker-compose et script de mise à jour pour le NAS
```
