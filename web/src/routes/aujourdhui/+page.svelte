<script>
  import { prenom } from "#lib/session.svelte.js";
  import Bientot from "#lib/Bientot.svelte";
  import ConseilDuJour from "#lib/ConseilDuJour.svelte";

  const maintenant = new Date();
  const h = maintenant.getHours();
  const salut = h < 5 ? "Bonne nuit" : h < 18 ? "Bonjour" : "Bonsoir";
  const date = maintenant.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
</script>

<svelte:head><title>Aujourd'hui · TRACOL Life</title></svelte:head>

<header>
  <p class="muted date">{date}</p>
  <h1>{salut}{prenom() ? ` ${prenom()}` : ""}</h1>
</header>

<ConseilDuJour />

<Bientot titre="Bilan du matin" texte="Chaque jour à 7 h : alimentation d'hier, agenda et tâches du jour, objectifs, météo et maison." issue={23} />
<Bientot titre="Alimentation d'hier" texte="Score d'équilibre, écarts et tendance du poids." issue={19} />

<style>
  header { margin-bottom: 16px; }
  .date { margin: 0 0 2px; }
  .date::first-letter { text-transform: uppercase; }
</style>
