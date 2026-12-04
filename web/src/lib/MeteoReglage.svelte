<script>
  import { pb, errMsg } from "#lib/pb.js";
  import { session } from "#lib/session.svelte.js";
  import { demanderPosition, envoyerPosition } from "#lib/position.js";

  let actif = $state(!!session.user?.meteo_ici);
  let message = $state("");
  let erreur = $state("");
  let enCours = $state(false);

  async function basculer() {
    message = erreur = "";
    enCours = true;
    try {
      if (actif) {
        if (!(await demanderPosition())) {
          actif = false;
          erreur = "Position refusée par le téléphone. Réglages iPhone → Confidentialité → Service de localisation → Safari (ou l'appli) : « Lorsque l'app est active ».";
          return;
        }
        await pb.collection("users").update(session.user.id, { meteo_ici: true });
        await envoyerPosition();
        message = "C'est noté : la météo d'où tu es s'ajoute quand tu es à plus de 15 km d'Aix.";
      } else {
        await pb.collection("users").update(session.user.id, { meteo_ici: false });
        await pb.send("/api/tracol/position", { method: "POST", body: { effacer: true } });
        message = "Position oubliée.";
      }
    } catch (e) {
      erreur = errMsg(e);
    } finally {
      enCours = false;
    }
  }
</script>

<section class="card">
  <h2>Météo</h2>
  <p>Aix-en-Provence, chaque matin dans le bilan.</p>
  <label class="case">
    <input type="checkbox" bind:checked={actif} onchange={basculer} disabled={enCours} />
    Ajouter la météo là où je suis
  </label>
  <p class="muted petit">
    L'appli lit la position du téléphone quand tu l'ouvres, l'arrondit à environ 5 km et la garde sur ton NAS.
    Elle sert au bilan du lendemain matin : ouvre l'appli au moins une fois sur place.
  </p>
  {#if message}<p class="ok">{message}</p>{/if}
  {#if erreur}<p class="error">{erreur}</p>{/if}
</section>

<style>
  .case { display: flex; gap: 8px; align-items: center; font-weight: normal; }
  .petit { font-size: 0.85rem; }
</style>
