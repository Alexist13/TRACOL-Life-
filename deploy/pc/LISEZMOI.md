# Lanceur d'Ollama (PC Windows)

Permet à TRACOL Life de démarrer Ollama sur le PC quand il est allumé mais qu'Ollama ne tourne pas
(bouton « Lancer » à côté de l'indicateur « IA locale »).

- `lanceur-ollama.ps1` : petit service sur le port 11435 (`GET /etat`, `POST /lancer`). Aucun mot de
  passe : il ne sait que démarrer Ollama, et n'accepte que les adresses du NAS (192.168.1.31,
  100.77.166.58), dans le script et dans le pare-feu Windows.
- `installer-lanceur.ps1` : à lancer une fois, PowerShell en administrateur. Tâche planifiée à
  l'ouverture de session (fenêtre cachée) + règle de pare-feu.
- `desinstaller-lanceur.ps1` : retour arrière complet.

Journal : `%LOCALAPPDATA%\TRACOL\lanceur.log`. Côté NAS, rien à régler : l'adresse est déduite
d'`OLLAMA_URL` (même PC, port 11435) ; `LANCEUR_URL=aucun` le désactive.

Limite : si le PC est éteint ou en veille, le lanceur ne peut pas répondre (voir l'issue #40 pour
l'allumage du PC par la prise Zigbee).
