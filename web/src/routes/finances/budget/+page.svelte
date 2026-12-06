<script>
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { errMsg } from "#lib/pb.js";
  import { financesApi, euros } from "#lib/finances.js";

  /** @type {any} */
  let r = $state(null);
  /** @type {Record<string, string>} */
  let valeurs = $state({});
  let erreur = $state("");
  let enCours = $state(false);

  const GROUPES = [
    { cle: "essentiel", nom: "Essentiel" },
    { cle: "vie", nom: "Vie courante" },
    { cle: "loisirs", nom: "Loisirs" },
    { cle: "autre", nom: "Autres" },
  ];

  onMount(async () => {
    try {
      r = await financesApi.resume();
      const base = Object.keys(r.budgets).length ? r.budgets : {};
      for (const c of r.categories) if (c.groupe !== "revenus" && c.cle !== "transfert" && c.cle !== "epargne") valeurs[c.cle] = base[c.cle] ? String(base[c.cle]) : "";
    } catch (e) {
      erreur = errMsg(e);
    }
  });

  function proposer() {
    for (const k of Object.keys(valeurs)) valeurs[k] = r.suggestionBudget[k] ? String(r.suggestionBudget[k]) : "";
  }

  const total = $derived(Object.values(valeurs).reduce((s, v) => s + (Number(String(v).replace(",", ".")) || 0), 0));
  const revenus = $derived(r ? r.capacite.revenus : 0);

  async function enregistrer(ev) {
    ev.preventDefault();
    enCours = true;
    erreur = "";
    try {
      const b = {};
      for (const [k, v] of Object.entries(valeurs)) if (Number(String(v).replace(",", ".")) > 0) b[k] = Number(String(v).replace(",", "."));
      await financesApi.budget(b);
      goto("/finances");
    } catch (e) {
      erreur = errMsg(e);
    } finally {
      enCours = false;
    }
  }
</script>

<svelte:head><title>Budget · TRACOL Life</title></svelte:head>

<p><a href="/finances">‹ Finances</a></p>
<h1>Mon budget du mois</h1>

{#if erreur}<p class="error" role="alert">{erreur}</p>{/if}

{#if r}
  <section class="card">
    <p>Fixe une enveloppe par catégorie : la page Finances et le bilan du matin te diront où tu en es et te préviendront en cas de dépassement. Laisse vide ce que tu ne veux pas suivre.</p>
    {#if r.moisComplets}
      <button type="button" class="secondary block" onclick={proposer}>Proposer d'après mes {r.moisComplets} dernier{r.moisComplets > 1 ? "s" : ""} mois</button>
    {:else}
      <p class="muted petit">Importe au moins un mois complet de relevé pour que je te propose des montants.</p>
    {/if}
  </section>

  <form onsubmit={enregistrer}>
    {#each GROUPES as g (g.cle)}
      <section class="card">
        <h2>{g.nom}</h2>
        {#each r.categories.filter((c) => c.groupe === g.cle && c.cle !== "transfert") as c (c.cle)}
          <div class="ligne">
            <label for={"b-" + c.cle}>{c.emoji} {c.nom}{#if r.suggestionBudget[c.cle]}<small class="muted">moyenne {euros(r.suggestionBudget[c.cle])}</small>{/if}</label>
            <div class="champ"><input id={"b-" + c.cle} inputmode="decimal" bind:value={valeurs[c.cle]} placeholder="—" /><span>€</span></div>
          </div>
        {/each}
      </section>
    {/each}
    <section class="card total">
      <div><span class="muted">Total des enveloppes</span><strong class="chiffre">{euros(total)}</strong></div>
      {#if revenus}
        <div><span class="muted">Revenus habituels</span><strong class="chiffre">{euros(revenus)}</strong></div>
        <p class:error={total > revenus} class="petit">{total > revenus ? `Tes enveloppes dépassent tes revenus de ${euros(total - revenus)}.` : `Il reste ${euros(revenus - total)} par mois pour l'épargne et l'imprévu (hors échéances non budgétées).`}</p>
      {/if}
      <button class="block" type="submit" disabled={enCours}>Enregistrer mon budget</button>
    </section>
  </form>
{/if}

<style>
  .petit { font-size: 0.85rem; }
  .ligne { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 6px 0; border-top: 1px solid var(--line); }
  .ligne:first-of-type { border-top: none; }
  .ligne label { margin: 0; display: flex; flex-direction: column; min-width: 0; }
  .ligne small { font-size: 0.75rem; font-weight: normal; }
  .champ { display: flex; align-items: center; gap: 4px; flex: 0 0 110px; }
  .champ input { margin: 0; text-align: right; }
  .total > div { display: flex; justify-content: space-between; padding: 4px 0; }
</style>
