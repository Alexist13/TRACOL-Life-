<script>
  import EtatIA from "#lib/EtatIA.svelte";
  import { prenom } from "#lib/session.svelte.js";
  import BilanDuMatin from "#lib/BilanDuMatin.svelte";
  import ConseilDuJour from "#lib/ConseilDuJour.svelte";
  import PhotosEnAttente from "#lib/PhotosEnAttente.svelte";
  import AValider from "#lib/AValider.svelte";
  import Indicateurs from "#lib/Indicateurs.svelte";
  import DeplacementJour from "#lib/DeplacementJour.svelte";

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

<EtatIA />

<AValider />
<DeplacementJour />
<Indicateurs />
<PhotosEnAttente />
<BilanDuMatin />
<ConseilDuJour />

<style>
  header { margin-bottom: 16px; }
  .date { margin: 0 0 2px; }
  .date::first-letter { text-transform: uppercase; }
</style>
