# TRACOL Life

L'application unique de gestion de ma vie : alimentation et poids, bilan du matin, objectifs à
court, moyen et long terme, tâches, agenda, maison, finances, et un lecteur de travail pour la
batterie (ralentir, boucler, sections, partition Guitar Pro qui suit l'écoute). Hébergée sur le NAS, utilisable sur iPhone,
iPad et PC (appli web installable).

- Architecture et choix techniques : [ARCHITECTURE.md](ARCHITECTURE.md)
- Feuille de route et travail à faire : les **issues GitHub**, regroupées par jalon

> Le code de la première version (suivi d'habitudes façon Duolingo) a été retiré pour repartir
> de zéro ; il reste consultable dans l'historique Git (commit `a07e59b`).

---

## Installation sur le NAS (possible entièrement depuis l'iPhone)

### Avant de commencer (une seule fois)

1. **Image publique** : sur GitHub, *ton profil → Packages → tracol-life → Package settings →
   Change visibility → Public*. L'image ne contient ni secret ni donnée.
   *(Pour la garder privée : `sudo docker login ghcr.io -u alexist13` sur le NAS avec un jeton
   GitHub `read:packages`.)*
2. **HTTPS Tailscale** : console Tailscale → *DNS* → activer **MagicDNS** et **HTTPS Certificates**.
3. **SSH** activé sur le NAS : DSM → *Panneau de configuration → Terminal et SNMP → Activer SSH*.

### Installation : une commande

Depuis une appli SSH (sur iPhone : **Termius**, gratuite), Tailscale actif, connexion au NAS
(`100.77.166.58`, ton utilisateur DSM), puis :

```sh
sudo sh -c 'docker pull -q ghcr.io/alexist13/tracol-life:latest && docker run --rm --entrypoint cat ghcr.io/alexist13/tracol-life:latest /installer/install.sh | sh'
```

Le `docker pull` garantit la dernière version du script (sinon Docker réutilise l'ancienne
image déjà présente). Le script ([deploy/install.sh](deploy/install.sh)) vérifie tout (Docker, port, Tailscale), installe
les fichiers dans `/volume1/docker/tracol-life/`, démarre l'appli, crée le compte administrateur
et ton compte, configure l'adresse HTTPS Tailscale et l'affiche à la fin. En cas de problème, il
dit quoi faire ; on peut le relancer sans risque (données conservées).

### Mise à jour automatique

Rien à configurer : le conteneur `tracol-life-updater`, installé par le script, vérifie toutes
les heures si GitHub a publié une nouvelle version et redémarre l'appli si c'est le cas.
Pour ne pas attendre : onglet *Plus → Mise à jour → « Mettre à jour maintenant »*.

La version installée et la dernière vérification sont affichées dans cette même carte.
À la main, si besoin : `sudo sh /volume1/docker/tracol-life/update.sh`.

> Installé avant cette version ? Relance une fois la commande d'installation ci-dessus (données
> conservées) ; l'ancienne tâche du Planificateur de tâches DSM peut ensuite être supprimée.

### Notifications (ntfy)

**ntfy** est un service du NAS à part entière, partagé par toutes les applis (dossier
`/volume1/docker/ntfy`, conteneur `ntfy`, réseau Docker `ntfy-partage`). Le script de TRACOL Life
l'installe s'il manque (et reprend automatiquement une ancienne installation `tracol-ntfy`).
Installation seule :

```sh
sudo sh -c 'docker pull -q ghcr.io/alexist13/tracol-life:latest && docker run --rm --entrypoint cat ghcr.io/alexist13/tracol-life:latest /installer/ntfy/install.sh | sh'
```

Il est privé : sans compte, personne ne peut lire ni publier. Chaque appli a son compte d'envoi
(`<appli>-appli`, sujets `<appli>…` seulement, jeton gardé côté serveur, jamais dans Git) ; le
compte de l'iPhone lit tous les sujets. Adresse : `https://<nom-tailscale>:8444` (et
`http://ntfy` depuis un conteneur du réseau `ntfy-partage`). Pour les notifications instantanées
sur iPhone, seul un signal de réveil (identifiant du message) passe par ntfy.sh, jamais le texte.

Relier une autre appli : `sudo sh /volume1/docker/ntfy/ntfy-appli.sh nom-appli` (affiche son jeton,
les adresses et un exemple d'envoi).

Sur l'iPhone, une seule fois : appli **ntfy** (App Store) → Réglages → Utilisateurs → ajouter le
serveur et le compte ; puis pour chaque appli « + » → son sujet (ex. `tracol`) → « Utiliser un
autre serveur » → l'adresse ci-dessus. Test : TRACOL Life → *Plus → Notifications*.

### Photo de l'assiette (IA locale)

Dans *Alimentation → Nouveau repas*, « 📷 Prendre l'assiette en photo » : l'IA du PC (Ollama,
modèle de vision `qwen2.5vl:7b`) propose les portions, tu corriges et tu valides ; le code calcule
ensuite kcal et score. La photo va du NAS au PC et nulle part ailleurs. Si le PC est éteint, le
repas est enregistré avec sa photo, analysé dès que le PC répond (vérification toutes les
10 minutes, photos de moins de 3 jours) et une notification invite à valider.

Sur le PC, une seule fois : `ollama pull qwen2.5vl:7b`. Adresse et modèle réglables dans
`/volume1/docker/tracol-life/.env` (`OLLAMA_URL`, par défaut `http://192.168.1.62:11434` ;
`aucun` pour désactiver ; `OLLAMA_MODELE_VISION`). Le modèle est libéré de la carte graphique
2 minutes après l'analyse, pour laisser la place à gpt-oss:20b.

Le PC n'étant pas allumé en permanence, *Plus → Analyse des photos* règle quoi faire :
« PC, sinon me demander » (défaut : si le PC ne répond pas, tu choisis d'attendre ou d'analyser
tout de suite avec **Claude**, en ligne : la photo est alors envoyée à Anthropic), « Toujours le
PC » ou « Toujours Claude ». La clé Claude ne passe jamais dans Git ni dans l'appli :

```sh
sudo sh -c 'docker run --rm --entrypoint cat ghcr.io/alexist13/tracol-life:latest /installer/cle-claude.sh | sh'
```

(la clé est tapée sans s'afficher et rangée dans `.env` ; Entrée vide la retire.)

### Sauvegardes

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
deploy/                 docker-compose, installation et mise à jour automatique pour le NAS
```
