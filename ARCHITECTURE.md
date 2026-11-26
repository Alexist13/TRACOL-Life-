# Architecture de TRACOL Life

Objectif : une application de suivi d'objectifs (santé, sport, finance, projets) pour le foyer,
construite sur ce qui fait revenir chaque jour sur Duolingo : **une petite action quotidienne
de moins de 2 minutes, une série (streak) à protéger, des XP, un rappel à heure fixe**.

## Vue d'ensemble

```
iPhone / PC (PWA installée sur l'écran d'accueil)
      │  HTTPS via Tailscale (https://<nas>.<tailnet>.ts.net)
      ▼
NAS Synology : conteneur « tracol-life » (port 8095)
  PocketBase  ── SQLite (pb_data, sauvegardé par les instantanés Btrfs du partage docker)
   ├─ pb_public    : la page web (Svelte, compilée)
   ├─ pb_hooks     : logique métier (série, XP, rappels) — le code calcule
   └─ pb_migrations: schéma de la base
      │
      ├──► ntfy.sh : rappel à l'heure choisie + relance 1 h après si la journée n'est pas validée
      ├──► (V2) Withings : poids récupéré automatiquement
      ├──► (V2) Banque : transactions récupérées automatiquement
      └──► (V3) Ollama sur le PC : commentaire du bilan hebdo (l'IA commente, ne calcule pas)
```

### Pourquoi ces choix

| Choix | Raison |
|---|---|
| Hébergé sur le NAS | Poids, dépenses, objectifs : données sensibles, elles restent à la maison. |
| PocketBase | Un seul binaire : base de données, comptes, règles d'accès, interface d'admin, tâches planifiées. Très peu de code à maintenir. |
| PWA (page web installable) | Même appli sur iPhone et PC, pas d'App Store, mise à jour à l'ouverture. |
| Tailscale `serve` | Vrai certificat HTTPS (obligatoire pour installer la PWA sur iPhone) sans rien ouvrir sur Internet. |
| ntfy | Déjà utilisé pour le rapport de conso du PC ; fonctionne sur iPhone. |
| GitHub + GHCR | Le code et les issues (feuille de route) sont sur GitHub ; chaque push sur `main` produit une image ; le NAS la **tire** toutes les heures (il n'est jamais exposé). |

## Cycle de mise à jour

```
push sur main ─► GitHub Actions : tests + build ─► image ghcr.io/alexist13/tracol-life:latest
                                                          │
NAS (Planificateur de tâches DSM, toutes les heures) ◄────┘  deploy/update.sh : pull + up -d
                                                          │
Téléphone : à la prochaine ouverture, le service worker récupère la nouvelle version
```

## Modèle de données

Un serveur = un foyer. Pas d'inscription publique : les comptes se créent dans l'admin PocketBase.

| Collection | Contenu | Qui peut écrire |
|---|---|---|
| `users` | prénom, sujet ntfy, heure du rappel | soi-même |
| `habits` | ce qu'on coche chaque jour (case ou nombre), domaine, XP | soi-même |
| `entries` | réponse à une habitude pour un jour (fait, valeur, XP gagnés, source) | **serveur uniquement** |
| `checkins` | journée validée + XP de la journée → fait la série | **serveur uniquement** |
| `goals` | objectif `perso` ou `commun`, départ, cible, valeur actuelle, lien éventuel vers une habitude | créateur ; les objectifs communs sont modifiables par tout le foyer |

`entries` et `checkins` ne s'écrivent que par la route `POST /api/tracol/checkin` : les XP ne
peuvent pas être trafiqués depuis le navigateur. Le champ `source` prépare l'arrivée des
données automatiques (`withings`, `banque`).

## Règles du jeu (`server/pb_hooks/lib/stats.js`, testées par `npm test`)

- **Valider sa journée** = répondre au check-in. Ça compte pour la série même si tout n'est pas fait :
  on récompense le fait de revenir (comme une leçon Duolingo), les XP récompensent les actions.
- **Série** : +1 par jour validé. Aujourd'hui non validé ne casse rien tant que la journée n'est pas finie.
- **Jokers** ❄️ : 2 par semaine (lundi → dimanche). Un jour manqué consomme un joker au lieu de casser la série.
- **Rattrapage** : on peut valider la veille (oubli du soir).
- **XP** : 5 pour la présence + l'XP de chaque habitude faite. Niveau L atteint à 50 × L × (L − 1) XP (100, 300, 600, 1000…).
- **Objectifs** : progression de 0 à 100 % dans les deux sens (perdre du poids ou épargner).
  Lié à une habitude (ex. « Pesée »), il se met à jour tout seul.
- **Foyer** : on voit la série de l'autre et s'il a validé aujourd'hui, rien de plus.

## API

| Route | Rôle |
|---|---|
| `GET /api/tracol/dashboard` | tout l'écran du jour : série, XP, habitudes, calendrier 28 jours, objectifs, foyer |
| `POST /api/tracol/checkin` | `{ day?, answers: [{ habit, done?, value? }] }` |
| `POST /api/tracol/notify-test` | envoie une notification de test au sujet ntfy de l'utilisateur |
| `/api/collections/...` | API standard PocketBase (habitudes, objectifs, profil), protégée par les règles d'accès |

## Feuille de route

**V1 (ce dépôt)** : check-in quotidien, série + jokers, XP et niveaux, objectifs perso/communs,
rappels ntfy, multi-utilisateurs, PWA, déploiement automatique.

**V2 — données automatiques (zéro saisie)**
- **Poids Withings** : API officielle Withings (OAuth2, compte développeur gratuit), lecture des
  mesures (`getmeas`) toutes les heures par une tâche planifiée → l'habitude « Pesée » se remplit
  seule. Point à vérifier : Withings exige une adresse de retour (callback) qui n'est ni `localhost`
  ni une IP ; l'adresse Tailscale `https://<nas>.ts.net/...` devrait convenir, sinon Tailscale Funnel
  le temps de l'autorisation (une fois par an).
- **Finance**, par ordre de priorité :
  1. Synchronisation bancaire via **Enable Banking** (accès gratuit « Restricted Production » limité
     à ses propres comptes ; GoCardless/Nordigen n'accepte plus de nouveaux inscrits). À vérifier :
     couverture de Revolut et de la banque principale, renouvellement du consentement tous les 90 à 180 jours.
  2. **Import CSV** du relevé Revolut (export depuis l'appli) en secours.
  3. **Saisie globale** : « courses de la semaine ≈ 120 € » en une ligne.
  4. **Ticket de caisse** : photo → OCR (Tesseract) → structuration par gpt-oss:20b. Moins utile si la banque est synchronisée.
  - Catégorisation automatique (règles par commerçant, puis IA locale pour les inconnus) ; le
    check-in quotidien propose seulement de classer les 2 ou 3 dépenses inconnues.
  - Comptes perso et compte joint → budgets et objectifs perso / communs.

**V3 — motivation**
- Bilan du dimanche (chiffres calculés par le code, commentaire d'Ollama vérifié comme pour la conso du PC).
- Défis du foyer (série commune, objectif de la semaine), badges.
- Synchronisation des tâches projet avec ClickUp (via n8n).
