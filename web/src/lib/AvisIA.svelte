<script>
  // Avis de l'IA sur la semaine : le NAS calcule les chiffres, l'IA (PC ou Claude) les commente.
  // Les nombres que l'IA cite sans qu'ils figurent dans les faits sont signalés.
  import { onMount } from "svelte";
  import { pb, errMsg } from "#lib/pb.js";
  import { aujourdhui, libelleJour } from "#lib/jour.js";
  import { photoApi } from "#lib/alimentation.js";

  /** @type {any} */
  let avis = $state(null);
  /** @type {any} */
  let ia = $state(null);
  let enCours = $state("");
  let erreur = $state("");
  let message = $state("");
  let voirFaits = $state(false);

  onMount(() => {
    pb.send("/api/tracol/avis", { method: "GET" }).then((r) => (avis = r.avis)).catch(() => {});
    photoApi.etat().then((x) => (ia = x)).catch(() => {});
  });

  /** @param {"pc"|"claude"} moteur */
  async function demander(moteur) {
    if (moteur === "claude" && !confirm("Les chiffres de ta semaine (portions, calories estimées, poids) seront envoyés à Claude (Anthropic). Aucune photo. Continuer ?")) return;
    enCours = moteur;
    erreur = message = "";
    try {
      const r = await pb.send("/api/tracol/avis", { method: "POST", body: { aujourdhui: aujourdhui(), moteur } });
      if (r.indisponible) message = `${r.message} Allume le PC${ia?.claude?.configure ? ", ou demande à Claude" : ""}.`;
      else avis = r;
    } catch (e) {
      erreur = errMsg(e);
    } finally {
      enCours = "";
    }
  }

  const lignes = $derived(avis ? avis.texte.split("\n").filter((l) => l.trim()) : []);
  const heure = (iso) => new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
</script>

<section class="card avis">
  <h2>🤖 Avis de l'IA sur ta semaine</h2>
  {#if avis}
    <div class="texte">
      {#each lignes as l, i (i)}
        {#if l.startsWith("- ")}<p class="conseil">💡 {l.slice(2)}</p>{:else}<p>{l}</p>{/if}
      {/each}
    </div>
    {#if avis.nonVerifies?.length}
      <p class="alerte">⚠️ L'IA cite des chiffres qui ne viennent pas de tes données ({avis.nonVerifies.join(", ")}) : ne t'y fie pas.</p>
    {/if}
    <p class="muted petit">
      {avis.moteur === "claude" ? "Claude (en ligne)" : "IA de ton PC"} · {libelleJour(avis.jour)} à {heure(avis.le)} ·
      <button type="button" class="lien" onclick={() => (voirFaits = !voirFaits)}>{voirFaits ? "masquer" : "voir"} les chiffres envoyés</button>
    </p>
    {#if voirFaits}<pre class="faits">{avis.faits}</pre>{/if}
  {:else}
    <p class="muted">Un avis et des conseils à partir de tes repas des 7 derniers jours, de ton poids et de ton objectif. Les chiffres sont calculés par ton NAS ; l'IA les commente.</p>
  {/if}

  {#if message}<p class="muted" role="status">{message}</p>{/if}
  {#if erreur}<p class="error" role="alert">{erreur}</p>{/if}
  <div class="boutons">
    <button type="button" class="block" disabled={!!enCours} onclick={() => demander("pc")}>{enCours === "pc" ? "Ton PC réfléchit… (jusqu'à 2 min)" : avis ? "Nouvel avis (PC)" : "Demander à mon PC"}</button>
    {#if ia?.claude?.configure}
      <button type="button" class="secondary block" disabled={!!enCours} onclick={() => demander("claude")}>{enCours === "claude" ? "Claude réfléchit…" : "Demander à Claude (en ligne)"}</button>
    {/if}
  </div>
</section>

<style>
  .avis h2 { margin-top: 0; }
  .texte p { margin: 6px 0; line-height: 1.45; }
  .conseil { padding-left: 4px; }
  .alerte { color: var(--warn); font-size: 0.9rem; }
  .petit { font-size: 0.8rem; }
  .lien { background: none; border: 0; padding: 0; min-height: 0; color: var(--primary-strong); text-decoration: underline; font: inherit; width: auto; }
  .faits { white-space: pre-wrap; font-size: 0.8rem; background: var(--bg); border: 1px solid var(--line); border-radius: 10px; padding: 8px; }
  .boutons { display: flex; flex-direction: column; gap: 8px; margin-top: 8px; }
</style>
