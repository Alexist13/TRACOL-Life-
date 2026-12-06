<script>
  import { onMount } from "svelte";
  import { errMsg } from "#lib/pb.js";
  import { aujourdhui } from "#lib/jour.js";
  import { financesApi, echeancesApi, euros, nomMois, FREQUENCES } from "#lib/finances.js";
  import CourbeProjection from "#lib/CourbeProjection.svelte";

  /** @type {any} */
  let r = $state(null);
  let erreur = $state("");
  /** @type {any} */
  let edit = $state(null);

  async function charger() {
    try {
      r = await financesApi.resume();
    } catch (e) {
      erreur = errMsg(e);
    }
  }
  onMount(charger);

  const cat = (cle) => r?.categories.find((c) => c.cle === cle) || { nom: "", emoji: "" };
  const freq = (f) => FREQUENCES.find((x) => x.cle === f)?.nom || f;
  const date = (d) => new Date(d + "T12:00").toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: d.slice(0, 4) === aujourdhui().slice(0, 4) ? undefined : "numeric" });

  function nouvelle(sens = "-") {
    edit = { id: "", libelle: "", montant: "", sens, frequence: "mensuel", prochaine: aujourdhui(), fin: "", categorie: sens === "+" ? "salaire" : "logement" };
  }
  function modifier(e) {
    edit = { ...e, montant: String(Math.abs(e.montant)).replace(".", ","), sens: e.montant < 0 ? "-" : "+" };
  }

  async function enregistrer(ev) {
    ev.preventDefault();
    erreur = "";
    const m = Math.abs(Number(String(edit.montant).replace(",", ".")));
    if (!m) { erreur = "Indique un montant."; return; }
    const data = { libelle: edit.libelle.trim(), montant: edit.sens === "-" ? -m : m, frequence: edit.frequence, prochaine: edit.prochaine, fin: edit.fin || "", categorie: edit.categorie };
    try {
      if (edit.id) await echeancesApi.modifier(edit.id, data);
      else await echeancesApi.creer(data);
      edit = null;
      await charger();
    } catch (e) {
      erreur = errMsg(e);
    }
  }

  async function basculer(e) {
    await echeancesApi.modifier(e.id, { inactif: e.actif });
    await charger();
  }
  async function supprimer(e) {
    if (!confirm(`Supprimer l'échéance « ${e.libelle} » ?`)) return;
    await echeancesApi.supprimer(e.id);
    edit = null;
    await charger();
  }
  async function adopter(x) {
    erreur = "";
    try {
      await echeancesApi.creer({ libelle: x.libelle, montant: x.montant, frequence: x.frequence, prochaine: x.prochaine, categorie: x.categorie });
      await charger();
    } catch (e) {
      erreur = errMsg(e);
    }
  }
  async function toutAdopter() {
    for (const x of r.recurrents) await echeancesApi.creer({ libelle: x.libelle, montant: x.montant, frequence: x.frequence, prochaine: x.prochaine, categorie: x.categorie });
    await charger();
  }

  const entrees = $derived(r ? r.echeances.filter((e) => e.montant > 0) : []);
  const sorties = $derived(r ? r.echeances.filter((e) => e.montant < 0) : []);
</script>

<svelte:head><title>Projection · TRACOL Life</title></svelte:head>

<p><a href="/finances">‹ Finances</a></p>
<h1>Projection sur 12 mois</h1>

{#if erreur}<p class="error" role="alert">{erreur}</p>{/if}

{#if r}
  <section class="card">
    <p class="muted petit">Solde des comptes courants en fin de mois, d'après tes échéances ci-dessous et tes dépenses courantes habituelles ({euros(r.capacite.variables)}/mois, moyenne de tes relevés).</p>
    <CourbeProjection points={r.projection.points} depart={r.soldeCourants} />
    {#if r.projection.min.solde < 0}
      <p class="error">⚠️ Solde prévu sous zéro vers le {date(r.projection.min.date)} ({euros(r.projection.min.solde)}).</p>
    {/if}
    <ul class="mois">
      {#each r.projection.points as p (p.mois)}<li><span>{nomMois(p.mois).replace(/ (\d{2})(\d{2})$/, " $2")}</span><strong class="chiffre" class:negatif={p.solde < 0}>{euros(p.solde)}</strong></li>{/each}
    </ul>
  </section>

  <section class="card quatre">
    <div><span class="muted">Revenus fixes</span><strong class="chiffre">{euros(r.capacite.revenus)}</strong></div>
    <div><span class="muted">Charges fixes</span><strong class="chiffre">{euros(r.capacite.charges)}</strong></div>
    <div><span class="muted">Dépenses courantes</span><strong class="chiffre">{euros(r.capacite.variables)}</strong></div>
    <div><span class="muted">Épargne possible / mois</span><strong class="chiffre" class:negatif={r.capacite.epargnePossible < 0}>{euros(r.capacite.epargnePossible)}</strong></div>
  </section>

  {#if r.recurrents.length}
    <section class="card">
      <h2>Repéré dans tes relevés</h2>
      <p class="muted petit">Ces opérations reviennent chaque mois.{r.provisoire ? " La projection les utilise pour l'instant ; ajoute celles qui sont justes (salaire, loyer, abonnements…) pour la fiabiliser." : " Ajoute-les pour que la projection en tienne compte."}</p>
      <ul class="liste">
        {#each r.recurrents as x (x.cle)}
          <li>
            <span>{cat(x.categorie).emoji} {x.libelle}<small class="muted">vers le {Number(x.prochaine.slice(8))} de chaque mois</small></span>
            <span class="droite"><strong class="chiffre">{euros(x.montant, { signe: true })}</strong><button type="button" class="secondary petitbtn" onclick={() => adopter(x)}>Ajouter</button></span>
          </li>
        {/each}
      </ul>
      {#if r.recurrents.length > 1}<button type="button" class="block" onclick={toutAdopter}>Tout ajouter ({r.recurrents.length})</button>{/if}
    </section>
  {/if}

  {#if edit}
    <form class="card" onsubmit={enregistrer}>
      <h2>{edit.id ? "Modifier l'échéance" : "Nouvelle échéance"}</h2>
      <label for="e-lib">Libellé</label>
      <input id="e-lib" bind:value={edit.libelle} required maxlength="120" placeholder="Salaire, loyer, crédit auto…" />
      <div class="deux">
        <div><label for="e-sens">Sens</label><select id="e-sens" bind:value={edit.sens}><option value="-">Dépense</option><option value="+">Rentrée</option></select></div>
        <div><label for="e-m">Montant (€)</label><input id="e-m" inputmode="decimal" bind:value={edit.montant} required /></div>
      </div>
      <div class="deux">
        <div><label for="e-f">Fréquence</label><select id="e-f" bind:value={edit.frequence}>{#each FREQUENCES as f (f.cle)}<option value={f.cle}>{f.nom}</option>{/each}</select></div>
        <div><label for="e-p">Prochaine fois</label><input id="e-p" type="date" bind:value={edit.prochaine} required /></div>
      </div>
      <div class="deux">
        <div><label for="e-c">Catégorie</label><select id="e-c" bind:value={edit.categorie}>{#each r.categories as c (c.cle)}<option value={c.cle}>{c.emoji} {c.nom}</option>{/each}</select></div>
        <div><label for="e-fin">Jusqu'au (facultatif)</label><input id="e-fin" type="date" bind:value={edit.fin} /></div>
      </div>
      <button class="block" type="submit">Enregistrer</button>
      <div class="boutons">
        <button type="button" class="secondary" onclick={() => (edit = null)}>Annuler</button>
        {#if edit.id}<button type="button" class="danger" onclick={() => supprimer(edit)}>Supprimer</button>{/if}
      </div>
    </form>
  {:else}
    <div class="boutons">
      <button type="button" onclick={() => nouvelle("+")}>+ Rentrée fixe</button>
      <button type="button" onclick={() => nouvelle("-")}>+ Charge fixe</button>
    </div>
  {/if}

  {#each [{ titre: "Rentrées fixes", l: entrees }, { titre: "Charges fixes", l: sorties }] as bloc (bloc.titre)}
    {#if bloc.l.length}
      <section class="card">
        <h2>{bloc.titre}</h2>
        <ul class="liste">
          {#each bloc.l as e (e.id)}
            <li class:inactif={!e.actif}>
              <button type="button" class="lien" onclick={() => modifier(e)}>
                <span>{cat(e.categorie).emoji} {e.libelle}<small class="muted">{freq(e.frequence)} · prochaine le {date(e.prochaine)}{e.fin ? ` · jusqu'au ${date(e.fin)}` : ""}</small></span>
              </button>
              <span class="droite">
                <strong class="chiffre">{euros(e.montant, { signe: true })}</strong>
                <button type="button" class="secondary petitbtn" onclick={() => basculer(e)}>{e.actif ? "Pause" : "Reprendre"}</button>
              </span>
            </li>
          {/each}
        </ul>
      </section>
    {/if}
  {/each}
{/if}

<style>
  .petit { font-size: 0.85rem; }
  .mois { list-style: none; padding: 0; margin: 8px 0 0; display: grid; grid-template-columns: 1fr 1fr; column-gap: 18px; font-size: 0.85rem; }
  .mois li { display: flex; justify-content: space-between; gap: 6px; padding: 2px 0; }
  .mois li span::first-letter { text-transform: uppercase; }
  .quatre { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .quatre > div { display: flex; flex-direction: column; }
  .liste { list-style: none; padding: 0; margin: 0 0 10px; }
  .liste li { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 8px 0; border-top: 1px solid var(--line); }
  .liste li > span:first-child, .lien span { display: flex; flex-direction: column; min-width: 0; overflow-wrap: anywhere; }
  .liste small { font-size: 0.75rem; }
  .lien { background: none; border: none; color: var(--text); text-align: left; padding: 0; min-height: 0; font: inherit; min-width: 0; flex: 1; }
  .droite { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }
  .petitbtn { font-size: 0.8rem; padding: 4px 10px; min-height: 0; }
  .inactif { opacity: 0.5; }
  .deux { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .deux > * { min-width: 0; }
  .boutons { display: flex; flex-wrap: wrap; gap: 8px; margin: 8px 0 14px; }
  .boutons > * { flex: 1; }
  .negatif { color: var(--danger); }
  .chiffre { white-space: nowrap; }
</style>
