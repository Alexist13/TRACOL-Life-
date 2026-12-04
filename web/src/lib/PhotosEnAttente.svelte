<script>
  // Photos de repas pas encore analysées (PC éteint, ou analyse ratée) : tout traiter d'un coup,
  // avec Claude ou avec le PC s'il est allumé. Une photo à la fois, avec la progression.
  import { onMount } from "svelte";
  import { pb, errMsg } from "#lib/pb.js";
  import { photoApi, nomType } from "#lib/alimentation.js";
  import { libelleJour } from "#lib/jour.js";

  /** @type {{ onfini?: () => void }} */
  let { onfini } = $props();

  let enAttente = $state([]);
  let ia = $state(null);
  let enCours = $state(false);
  let arreter = $state(false);
  let fait = $state(0);
  let faits = $state([]);
  let erreurs = $state([]);
  let erreur = $state("");

  async function charger() {
    try {
      [enAttente, ia] = await Promise.all([
        pb.collection("meals").getFullList({ filter: "photo != '' && (analyse_etat = 'attente' || analyse_etat = 'echec')", sort: "created", fields: "id,jour,type" }),
        photoApi.etat(),
      ]);
    } catch (e) {
      erreur = errMsg(e);
    }
  }
  onMount(charger);

  async function toutTraiter(moteur) {
    const liste = [...enAttente];
    if (moteur === "claude" && !confirm(`Envoyer ${liste.length} photo${liste.length > 1 ? "s" : ""} à Claude ? Environ ${liste.length} centime${liste.length > 1 ? "s" : ""} de dollar.`)) return;
    enCours = true;
    arreter = false;
    fait = 0;
    faits = [];
    erreurs = [];
    erreur = "";
    for (const r of liste) {
      if (arreter) break;
      try {
        const res = await photoApi.analyserRepas(r.id, moteur);
        if (res.proposition) faits.push(r);
        else erreurs.push(`${quand(r)} : ${res.message || "pas de réponse"}`);
      } catch (e) {
        erreurs.push(`${quand(r)} : ${errMsg(e)}`);
        // Clé refusée ou crédit épuisé : inutile de continuer.
        if (/clé|crédit|credit|401|403|429/i.test(errMsg(e))) break;
      }
      fait++;
    }
    enCours = false;
    await charger();
    onfini?.();
  }

  const quand = (r) => `${nomType(r.type)} ${libelleJour(r.jour).toLowerCase()}`;
</script>

{#if enAttente.length || faits.length || erreurs.length}
  <section class="card attente">
    {#if enCours}
      <p><strong>Analyse en cours : {fait} / {enAttente.length}</strong></p>
      <div class="barre"><i style:width={`${(fait / Math.max(1, enAttente.length)) * 100}%`}></i></div>
      <button type="button" class="secondary" onclick={() => (arreter = true)} disabled={arreter}>{arreter ? "Arrêt après celle-ci…" : "Arrêter"}</button>
    {:else}
      {#if enAttente.length}
        <p><strong>📷 {enAttente.length} photo{enAttente.length > 1 ? "s" : ""} de repas pas encore analysée{enAttente.length > 1 ? "s" : ""}</strong></p>
        <div class="boutons">
          {#if ia?.claude.configure}
            <button type="button" onclick={() => toutTraiter("claude")}>Tout analyser avec Claude</button>
          {/if}
          {#if ia?.pc.disponible}
            <button type="button" class:secondary={ia?.claude.configure} onclick={() => toutTraiter("pc")}>Tout analyser avec le PC</button>
          {/if}
        </div>
        {#if ia && !ia.pc.disponible}
          <p class="muted petit">Le PC est éteint{ia.claude.configure ? " : avec Claude c'est tout de suite (en ligne, environ 1 centime par photo)." : ". Elles seront analysées dès qu'il répondra."}</p>
        {/if}
      {/if}
      {#if faits.length}
        <p class="ok">{faits.length} proposition{faits.length > 1 ? "s" : ""} prête{faits.length > 1 ? "s" : ""} : vérifie et valide chaque repas.</p>
        <ul>{#each faits as r (r.id)}<li><a href={`/alimentation/repas?id=${r.id}`}>{quand(r)}</a></li>{/each}</ul>
      {/if}
      {#if erreurs.length}
        <details><summary class="error">{erreurs.length} non analysée{erreurs.length > 1 ? "s" : ""}</summary><ul>{#each erreurs as e}<li class="petit">{e}</li>{/each}</ul></details>
      {/if}
    {/if}
    {#if erreur}<p class="error">{erreur}</p>{/if}
  </section>
{/if}

<style>
  .attente { border-color: var(--warn); }
  .boutons { display: flex; gap: 8px; flex-wrap: wrap; margin: 8px 0; }
  .barre { height: 8px; border-radius: 4px; background: var(--line); margin: 8px 0; overflow: hidden; }
  .barre i { display: block; height: 100%; background: var(--primary); transition: width 0.3s; }
  ul { margin: 4px 0; padding-left: 20px; }
  .petit { font-size: 0.85rem; }
</style>
