# Architecture de TRACOL Life

TRACOL Life est **l'application unique de gestion de ma vie** : alimentation, poids, objectifs,
tâches, agenda, maison. Tout est centralisé ici, hébergé sur le NAS, utilisable sur iPhone, iPad
et PC.

Principes :

1. **Tout au même endroit.** Pas d'aller-retour entre dix applis : l'appli lit les sources
   externes (agenda, météo, NAS) et remplace les outils de saisie (ClickUp, notes).
2. **Saisie en moins de 30 secondes sur le téléphone.** Le téléphone sert à noter et consulter ;
   le PC sert aux sessions posées (revue de la semaine, objectifs, planification).
3. **Le code calcule.** Scores, tendances, totaux : tout est calculé et testé. L'IA viendra plus
   tard, pour commenter ou analyser une photo, jamais pour produire un chiffre non vérifié.
4. **Les données restent à la maison.** Rien n'est exposé sur Internet ; l'accès à distance passe
   par Tailscale.
5. **Un utilisateur aujourd'hui, plusieurs demain.** Chaque donnée porte son propriétaire dès le
   départ, pour ouvrir l'appli au foyer sans tout réécrire.

## Vue d'ensemble

```
iPhone / iPad / PC  (appli web installée sur l'écran d'accueil)
      │  HTTPS via Tailscale (https://<nas>.<tailnet>.ts.net)
      ▼
NAS Synology — projet Docker « tracol-life »
  ├─ conteneur tracol-life (PocketBase)
  │    ├─ pb_public     : interface SvelteKit compilée (SPA + service worker)
  │    ├─ pb_hooks      : logique métier, routes /api/tracol/*, tâches planifiées
  │    ├─ pb_migrations : schéma de la base
  │    └─ pb_data       : SQLite + fichiers (sauvegardé par les instantanés Btrfs)
  │
  └─ conteneur ntfy (serveur de notifications auto-hébergé)
       └─ upstream-base-url = https://ntfy.sh  (réveil des iPhone uniquement, sans le contenu)

Sources externes lues par les tâches planifiées :
  Open-Meteo (météo Aix-en-Provence et là où je suis) · agenda (flux ICS) · état du NAS (n8n / ping des services)
  Plus tard : Withings (poids), IA (photo de l'assiette, commentaires)
```

### Choix techniques

| Choix | Raison |
|---|---|
| **PocketBase** (un binaire Go, SQLite) | Base, comptes, règles d'accès, admin, fichiers, tâches planifiées (`cronAdd`) et routes en JavaScript (`pb_hooks`). Un seul fichier de données à sauvegarder. |
| **SvelteKit** en mode statique (`adapter-static`, SPA) | Interface rapide sur téléphone, servie par PocketBase lui-même : un seul conteneur. |
| **Appli web installable (PWA)** | Même appli sur iPhone, iPad et PC, sans App Store ; mise à jour à l'ouverture. |
| **Tailscale `serve`** | Certificat HTTPS valide (obligatoire pour l'installation sur iPhone et l'accès à la caméra), rien d'ouvert sur Internet. |
| **ntfy auto-hébergé** | Bilan du matin et rappels. Sur iPhone, les notifications instantanées passent forcément par Apple : le serveur relaie un simple signal de réveil par ntfy.sh (`upstream-base-url`), le texte reste sur le NAS. |
| **GitHub** : code, issues, image Docker (GHCR) | Les issues sont la feuille de route et la liste de travail ; chaque push sur `main` produit une image que le NAS tire tout seul. |

## Organisation du code

```
web/                     interface SvelteKit
  src/routes/            un dossier par module (aujourdhui, alimentation, objectifs, taches…)
  src/lib/               client PocketBase, composants, formatage
server/
  pb_hooks/              routes et tâches planifiées (*.pb.js)
  pb_hooks/lib/          calculs purs, sans PocketBase → testés par `npm test`
  pb_migrations/         schéma
  tests/                 tests des calculs (node:test)
deploy/                  docker-compose.yml du NAS, configuration ntfy, update.sh
```

Règle : tout calcul (score, portions, tendance du poids, contenu du bilan) vit dans `pb_hooks/lib/`
sous forme de fonctions pures testées. Les hooks ne font que lire la base, appeler ces fonctions
et écrire le résultat.

## Modules

### 1. Alimentation (priorité)

**Objectifs** : perdre du poids et manger plus équilibré, avec une saisie **simple**.

**Méthode des portions à la main**, sans balance de cuisine :

| Portion | Mesure | Repère | Estimation (réglable) |
|---|---|---|---|
| 🥩 Protéines | une paume | viande, poisson, œufs, tofu | ~120 kcal |
| 🥦 Légumes | un poing | crudités, légumes cuits, soupe | ~25 kcal |
| 🍚 Féculents / fruits | une main en coupe | riz, nouilles, pain, pâtes, fruits | ~110 kcal |
| 🧈 Matières grasses | un pouce | huile, beurre, sauce, fromage, noix | ~90 kcal |
| 🍰 Plaisir | une unité | dessert, viennoiserie, chips, soda | ~200 kcal |

- Un **repas** (petit-déjeuner, déjeuner, dîner, collation) = un nombre de portions de chaque type,
  saisi avec des boutons + / −, avec le lieu (maison, restaurant, cantine).
- **Plats enregistrés** : un plat maison ou vietnamien (phở, bún chả, cơm tấm…) est créé une
  fois avec sa composition en portions, puis ajouté en un geste. Les derniers plats et les
  favoris sont proposés en premier.
- **Bilan repas de la semaine** (`/alimentation/semaine`, lib `semaine_repas.js`) : mini
  présentation en six diapos (chiffres, portions vs cibles, repas de la semaine, ce qui va / ce
  qui coince, pistes, semaine prochaine). Le code calcule tout ; l'avis de l'IA est optionnel
  (le PC reçoit aussi les descriptions des repas, Claude seulement les chiffres) et ses nombres
  sont vérifiés. Notification le dimanche à 19 h (avis du PC préparé s'il est allumé).
- **Déplacements** (`users.deplacements`) : jours « en déplacement » choisis sur la dernière
  diapo ou sur Aujourd'hui ; ces jours-là, idées de repas faciles à trouver dehors, choisies
  selon les manques des derniers jours, aussi dans le bilan du matin.
- **Restaurant / cantine** : même saisie, avec un coefficient « plus gras » réglable.
- **Suivi annexe** : alcool (verres), café (tasses), ressenti de faim et d'énergie après le repas
  (1 à 5).
- **Cibles du jour** par type de portion, réglables. Un **score d'équilibre** (0 à 100) et une
  estimation des calories sont **calculés par le code** à partir des portions.
- **Poids** : saisie manuelle en 5 secondes, puis automatique depuis la balance Withings.
  Tendance par moyenne mobile sur 7 jours (le poids d'un jour seul ne veut rien dire).
- **Photo de l'assiette** : analysée par l'IA du PC (Ollama) ou, au choix, par Claude ; l'IA
  propose les portions, l'utilisateur valide. **Journal des repas** : tous les repas passés avec
  leurs photos.
- **Repère calories** (`lib/energie.js`) : besoin estimé d'après la taille, l'âge, le sexe,
  l'activité (profil) et la tendance du poids (Mifflin-St Jeor), et cible pour le rythme de perte
  choisi, avec un plancher de sécurité. Indicatif : les portions restent ajustées par la balance.
- **Avis de l'IA** (`lib/avis.js`) : le NAS calcule les faits de la semaine (portions, calories
  estimées, poids, objectif, repère calories) ; l'IA du PC (gpt-oss:20b) ou Claude, au choix,
  les commente. Chaque nombre cité par l'IA est comparé aux faits ; un nombre inventé est signalé.
  Vers Claude ne partent que ces chiffres, jamais les photos.

### 2. Bilan du matin

Tous les jours à **7 h 00**, une tâche planifiée calcule le bilan et l'envoie par ntfy, avec un
lien vers la page « Aujourd'hui » de l'appli. Le bilan est aussi visible à tout moment dans l'appli.

Contenu :
- **Alimentation d'hier** : score, écarts par rapport aux cibles, tendance du poids.
- **Aujourd'hui** : rendez-vous de l'agenda, tâches dues ou en retard, prochaines échéances.
- **Objectifs** : court terme (semaine/mois), moyen terme (trimestre/année), long terme
  (plusieurs années). Pour chacun : avancement et prochaine action.
- **Météo (Aix-en-Provence et là où je suis) et maison** : prévisions du jour, état du NAS et des services.

### 3. Objectifs

Trois horizons (court, moyen, long terme). Un objectif peut être chiffré (« 78 kg »,
alimenté automatiquement par le poids) ou par étapes (une liste de prochaines actions qui
deviennent des tâches). Revue hebdomadaire guidée, de préférence sur PC.

### 4. Tâches et projets

Remplace ClickUp : projets, tâches, échéances, priorités, saisie rapide sur le téléphone.
Import unique des tâches ClickUp, puis abandon de ClickUp.

### 5. Agenda, météo, maison

- Agenda : lecture d'un ou plusieurs flux ICS privés (Google Agenda et/ou iCloud), en lecture seule.
- Météo : Open-Meteo (gratuit, sans clé), prévisions pour Aix-en-Provence, plus la position du téléphone arrondie à ~5 km si le réglage est activé.
- Maison : état des services du NAS (n8n, Plex, Zigbee2MQTT…), conso du PC (lue depuis n8n).

### 6. Finances

Tout reste sur le NAS : pas d'agrégateur bancaire, les relevés sont **téléchargés sur le site de
la banque** (CSV ou OFX) puis importés dans l'appli.

- Comptes : courant, espèces, épargne, placement, crédit ; option « commun » (foyer). Le solde est
  donné à une date de référence (`solde_initial` au soir de `date_solde`) ; les opérations
  postérieures s'y ajoutent.
- Import (`lib/banque_import.js`) : détection automatique Boursorama, Revolut, N26, Wise, format
  générique (date / libellé / montant ou débit / crédit) et OFX. Chaque opération a un `ext_id`
  stable : réimporter un relevé qui recouvre le précédent n'ajoute pas de doublons.
- Classement (`lib/categories.js`) : mots-clés intégrés, puis règles de l'utilisateur (« toujours
  ranger X ici », `fin_regles`) qui passent avant et reclassent l'existant.
- Calculs (`lib/finances.js`, testés) : budget du mois par enveloppe, budget proposé d'après les
  mois complets, opérations récurrentes repérées, projection du solde sur 12 mois (échéances +
  dépenses courantes moyennes ; provisoirement les récurrentes tant qu'aucune échéance n'est
  saisie), patrimoine net, simulateur de prêt immobilier (règle des 35 %, frais de notaire).
- Bilan du matin : soldes, budget du mois, échéances de la semaine, alerte si le solde prévu
  passe sous zéro.

### 7. Musique (batterie)

Un lecteur de travail « façon Guitar Pro » pour reprendre la batterie, pensé pour l'iPad posé
sur le pupitre (et le PC).

- **Morceau** (`mus_morceaux`) : l'enregistrement (MP3, M4A, WAV…) et/ou la partition Guitar Pro
  (.gp, .gp5, .gpx, MusicXML), le tempo d'origine, un objectif de vitesse.
- **Depuis YouTube** (`/musique/youtube`) : coller un lien ou chercher par titre ; le NAS récupère
  l'audio seul avec **yt-dlp** (`lib/youtube.js` testé, `lib/youtube_exec.js`), en M4A, sans
  conversion, et crée le morceau. yt-dlp est dans l'image (avec Python et Node pour les défis
  JavaScript de YouTube) et se met à jour chaque nuit dans `pb_data/outils` (tâche `ytdlp_maj`),
  car YouTube change souvent.
- **Trouver la partition** : recherche « artiste titre » prête sur Songsterr, Ultimate Guitar
  (Guitar Pro), GProTab, MuseScore, Google (fichiers .gp) ; on ajoute ensuite le fichier
  téléchargé, ou un lien direct que le NAS récupère (`lib/partition_lien.js` : https seulement,
  pas d'adresse locale). Les sites gardent leurs fichiers derrière un compte ou un abonnement :
  pas de téléchargement automatique depuis ces sites.
- **Vitesse** de 40 à 150 % **sans changer la hauteur** (`preservesPitch` du lecteur audio).
- **Boucle A-B** : glisser sur la forme d'onde, ou « A ici » / « B ici » pendant l'écoute ;
  réglage au dixième de seconde. Option **décompte** de 4 temps (au tempo ralenti) avant chaque
  passage et **montée progressive** de la vitesse (ex. de 60 à 100 %, +5 % tous les 2 passages).
- **Sections** (intro, couplet, refrain…) : une boucle enregistrée sous un nom ; un toucher la fait
  tourner en boucle.
- **Partition** (alphaTab) : la piste de batterie s'affiche d'office et **suit l'enregistrement** ;
  toucher une mesure y fait sauter l'écoute. Calage par repères (`synchro` : « la mesure N
  commence à tel instant »), alphaTab interpole entre les repères. Sans enregistrement, l'appli
  joue la partition elle-même (vitesse, boucle sur une sélection de mesures, métronome,
  décompte, batterie coupée pour jouer par-dessus).
- **Hors ligne** : les fichiers ouverts une fois restent sur l'appareil (Cache Storage), la
  bibliothèque aussi (localStorage) ; la police et la banque de sons d'alphaTab sont dans le
  service worker.
- **Séances** (`mus_seances`) : temps de jeu réel, vitesse max tenue (une boucle complète ou
  20 s), sections travaillées, enregistrés au fil de l'eau. Bilan (`lib/musique.js`, testé) :
  minutes de la semaine, jours joués, série de jours, progression de la vitesse par morceau.
- Clavier (PC) et pédales Bluetooth de tourne-page : Espace, flèches, A / B, L, Page suivante.

### Plus tard

Musique : séparation de la batterie d'un enregistrement (piste « sans batterie ») par l'IA du PC
(Demucs), métronome calé sur l'enregistrement. Santé et sport, IA (photo de l'assiette, commentaires du bilan), IA locale pour les
données sensibles, ouverture au foyer (plusieurs utilisateurs).

## Modèle de données (première version)

Chaque collection a un champ `owner` (relation vers `users`). Les règles d'accès PocketBase
limitent chaque enregistrement à son propriétaire.

| Collection | Contenu |
|---|---|
| `users` | prénom, fuseau, sujet ntfy, heure du bilan, cibles de portions |
| `meals` | jour, type de repas, lieu, description (écrite ou proposée d'après la photo, base de l'estimation), portions (protéines, légumes, féculents, gras, plaisir), faim, énergie, photo (plus tard), source (`manuel`, `plat`, `photo`) |
| `dishes` | plat enregistré : nom, composition en portions, favori, nombre d'utilisations |
| `drinks` | jour, type (`alcool`, `cafe`), quantité |
| `weights` | date, poids, source (`manuel`, `withings`) |
| `goals` | titre, horizon (`court`, `moyen`, `long`), type (`chiffre`, `etapes`), départ, cible, échéance, état |
| `projects` / `tasks` | projet, titre, échéance, priorité, état, lien vers un objectif, source (`clickup` pour l'import) |
| `fin_comptes` / `fin_operations` | comptes (type, solde de référence, commun) ; opérations importées ou saisies (date, libellé, montant, catégorie, `ext_id`) |
| `fin_echeances` / `fin_regles` | revenus et charges fixes pour la projection ; règles de classement de l'utilisateur |
| `mus_morceaux` / `mus_seances` | morceau : titre, artiste, audio, partition, BPM, sections, calage partition-audio (`synchro`), objectif de vitesse ; séance : jour, durée de jeu, vitesse max, sections travaillées |
| `briefings` | jour, contenu calculé (JSON), date d'envoi : l'historique des bilans |

## Cycle de mise à jour

```
push sur main ─► GitHub Actions : tests + build ─► ghcr.io/alexist13/tracol-life:latest
NAS (Planificateur de tâches DSM, toutes les heures) : deploy/update.sh → pull + up -d
Téléphone : à la prochaine ouverture, le service worker charge la nouvelle version
```

## Feuille de route

Elle vit dans les **issues GitHub**, regroupées par jalon :

| Jalon | Contenu |
|---|---|
| **0 · Socle** | projet SvelteKit + PocketBase, connexion, navigation, PWA, image Docker, déploiement NAS, Tailscale |
| **1 · Alimentation** | journal des repas en portions, plats enregistrés, boissons et ressenti, cibles et score, poids et tendance, historique |
| **2 · Notifications et bilan du matin** | serveur ntfy sur le NAS, moteur du bilan, page « Aujourd'hui », envoi à 7 h |
| **3 · Objectifs et tâches** | objectifs court/moyen/long, tâches et projets, import ClickUp, revue de la semaine |
| **4 · Agenda, météo, maison** | flux ICS, Open-Meteo, état du NAS dans le bilan |
| **5 · Plus tard** | Withings, photo de l'assiette par IA, finances, IA locale, foyer |
