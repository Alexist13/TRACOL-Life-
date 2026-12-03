# TRACOL Life

L'application unique de gestion de ma vie : alimentation et poids, bilan du matin, objectifs à
court, moyen et long terme, tâches, agenda, maison. Hébergée sur le NAS, utilisable sur iPhone,
iPad et PC (appli web installable).

- Architecture et choix techniques : [ARCHITECTURE.md](ARCHITECTURE.md)
- Feuille de route et travail à faire : les **issues GitHub**, regroupées par jalon

> Le code de la première version (suivi d'habitudes façon Duolingo) a été retiré pour repartir
> de zéro ; il reste consultable dans l'historique Git (commit `a07e59b`).

---

## Installation sur le NAS

Une commande à la fois, en SSH sur le NAS, sauf mention contraire. Après chaque commande, lire
le retour indiqué avant de continuer.

### 1. Accès à l'image Docker

L'image est construite par GitHub Actions à chaque push sur `main` :
`ghcr.io/alexist13/tracol-life:latest`. Le dépôt étant privé, l'image l'est aussi. Deux options :

- **Simple** : sur GitHub, *ton profil → Packages → tracol-life → Package settings → Change
  visibility → Public*. L'image ne contient ni secret ni donnée.
- **Privée** : créer un jeton GitHub *classic* avec uniquement `read:packages` (à ranger dans le
  gestionnaire de mots de passe), puis :

```sh
sudo docker login ghcr.io -u alexist13
```
Coller le jeton quand le mot de passe est demandé. Retour attendu : `Login Succeeded`.

### 2. Dossier et fichiers

```sh
sudo mkdir -p /volume1/docker/tracol-life/pb_data
```

Copier `deploy/docker-compose.yml` et `deploy/update.sh` dans `/volume1/docker/tracol-life/`
(File Station ou `scp`).

### 3. Démarrer

```sh
cd /volume1/docker/tracol-life
```
```sh
sudo docker compose up -d
```
```sh
sudo docker logs --tail 20 tracol-life 2>&1
```
Retour attendu : `Server started at http://0.0.0.0:8090`.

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

### 5. Compte administrateur et ton compte

```sh
read -s PB_PW
```
Taper le mot de passe administrateur (rien ne s'affiche), puis Entrée.

```sh
sudo docker exec tracol-life /pb/pocketbase superuser upsert TON_EMAIL "$PB_PW" --dir=/pb/pb_data
```
Retour attendu : `Successfully saved superuser`.

Puis dans le navigateur : `https://<adresse>/_/` → collection **users** → *New record* : ton
e-mail, un mot de passe, `verified` coché. Le prénom et les réglages se remplissent ensuite dans
l'appli (onglet *Plus*). Il n'y a pas d'inscription publique.

### 6. Mise à jour automatique

DSM → *Panneau de configuration → Planificateur de tâches → Créer → Tâche planifiée → Script
défini par l'utilisateur* :
- Utilisateur : `root`, fréquence : toutes les heures
- Script : `sh /volume1/docker/tracol-life/update.sh`

La version installée est affichée en bas de l'onglet *Plus* (`build N (commit)`).

### 7. Sauvegardes

- `pb_data` est dans le partage `docker`, déjà couvert par les instantanés Btrfs.
- En plus : admin PocketBase → *Settings → Backups* → sauvegarde automatique quotidienne (copie
  propre de la base, contrairement à une copie brute du fichier SQLite).

## Sur l'iPhone et l'iPad

Safari → l'adresse Tailscale → *Partager → Sur l'écran d'accueil*. L'appli s'ouvre en plein
écran et se met à jour toute seule à l'ouverture suivante d'une nouvelle version.

---

## Développement

```sh
npm run pb:install     # télécharge PocketBase (version du Dockerfile) dans .pb/
npm test               # tests des calculs (server/tests)
cd web && npm install && cd ..
npm run dev:pb         # API sur http://127.0.0.1:8090 (admin : /_/)
npm run dev:web        # interface sur http://localhost:5173 (API redirigée vers :8090)
```

Premier lancement : créer un superutilisateur et un compte de test :

```sh
.pb/pocketbase superuser upsert admin@local.test motdepasse123 --dir=.pb/pb_data
```

Arborescence :

```
server/pb_migrations/   schéma de la base
server/pb_hooks/        routes /api/tracol/* et tâches planifiées
server/pb_hooks/lib/    calculs purs, sans PocketBase (testés par npm test)
server/tests/           tests Node
web/                    interface SvelteKit (appli d'une seule page, servie par PocketBase)
deploy/                 docker-compose et script de mise à jour pour le NAS
```
