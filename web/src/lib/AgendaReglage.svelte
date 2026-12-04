<script>
  import { onMount } from "svelte";
  import { pb, errMsg } from "#lib/pb.js";

  /** @type {{ nom: string, adresse: string }[]} */
  let sources = $state([]);
  let nom = $state("");
  let url = $state("");
  let aide = $state(false);
  let message = $state("");
  let erreur = $state("");
  let enCours = $state(false);

  const charger = async () => (sources = await pb.send("/api/tracol/agenda/sources", { method: "GET" }));
  onMount(() => charger().catch((e) => (erreur = errMsg(e))));

  /** @param {SubmitEvent} ev */
  async function ajouter(ev) {
    ev.preventDefault();
    message = erreur = "";
    enCours = true;
    try {
      const r = await pb.send("/api/tracol/agenda/sources", { method: "POST", body: { nom: nom.trim(), url: url.trim() } });
      message = `Calendrier ajouté : ${r.evenements30j} événement${r.evenements30j > 1 ? "s" : ""} dans les 30 prochains jours.`;
      nom = url = "";
      await charger();
    } catch (e) {
      erreur = errMsg(e);
    } finally {
      enCours = false;
    }
  }

  async function retirer(i) {
    if (!confirm(`Retirer « ${sources[i].nom} » ?`)) return;
    try {
      await pb.send("/api/tracol/agenda/sources", { method: "POST", body: { supprimer: i } });
      await charger();
    } catch (e) {
      erreur = errMsg(e);
    }
  }
</script>

<section class="card">
  <h2>📅 Agenda</h2>
  <p class="muted petit">Tes rendez-vous du jour et de la semaine apparaissent dans le bilan du matin. Les adresses restent sur le NAS.</p>
  {#each sources as s, i (i)}
    <div class="ligne"><span><strong>{s.nom}</strong> <span class="muted petit">{s.adresse}</span></span><button type="button" class="danger" onclick={() => retirer(i)}>Retirer</button></div>
  {/each}
  <form onsubmit={ajouter}>
    <label for="agnom">Nom</label>
    <input id="agnom" bind:value={nom} maxlength="40" placeholder="ex. Perso, Famille" />
    <label for="agurl">Adresse secrète au format iCal</label>
    <input id="agurl" bind:value={url} required autocapitalize="off" autocomplete="off" spellcheck="false" placeholder="https://… ou webcal://…" />
    <button type="button" class="lien" onclick={() => (aide = !aide)}>{aide ? "▾" : "▸"} Où la trouver ?</button>
    {#if aide}
      <p class="muted petit"><strong>Google Agenda</strong> (sur ordinateur) : Paramètres → ton agenda → « Intégrer l'agenda » → « Adresse secrète au format iCal ».</p>
      <p class="muted petit"><strong>iCloud</strong> (iPhone) : Calendrier → Calendriers → (i) à côté du calendrier → « Calendrier public » → partager le lien (webcal://…).</p>
    {/if}
    {#if message}<p class="ok" role="status">{message}</p>{/if}
    {#if erreur}<p class="error" role="alert">{erreur}</p>{/if}
    <button class="block" type="submit" disabled={enCours}>{enCours ? "Vérification…" : "Ajouter le calendrier"}</button>
  </form>
</section>

<style>
  .ligne { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 6px 0; border-bottom: 1px solid var(--line); }
  .ligne button { min-height: 36px; padding: 4px 10px; }
  .petit { font-size: 0.8rem; }
  .lien { background: none; color: var(--primary-strong); padding: 6px 0; min-height: 36px; font-weight: 600; }
</style>
