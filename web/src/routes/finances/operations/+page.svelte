<script>
  import { onMount } from "svelte";
  import { page } from "$app/state";
  import { pb, errMsg } from "#lib/pb.js";
  import { aujourdhui } from "#lib/jour.js";
  import { financesApi, operationsApi, euros, nomMois, decalerMois } from "#lib/finances.js";

  /** @type {any} */
  let r = $state(null);
  /** @type {any[]} */
  let ops = $state([]);
  let pageNum = $state(1);
  let totalPages = $state(1);
  let mois = $state(page.url.searchParams.get("mois") || aujourdhui().slice(0, 7));
  let categorie = $state(page.url.searchParams.get("categorie") || "");
  let compte = $state(page.url.searchParams.get("compte") || "");
  let recherche = $state("");
  let erreur = $state("");
  let info = $state("");
  /** @type {string | null} */
  let ouverte = $state(null);
  let toujours = $state(true);
  let ajout = $state(false);
  let nouvelle = $state({ compte: "", date: aujourdhui(), libelle: "", montant: "", sens: "-", categorie: "divers" });

  const cat = (cle) => r?.categories.find((c) => c.cle === cle) || { nom: cle, emoji: "❓" };

  function filtre() {
    const morceaux = ["date >= {:de} && date <= {:a}"];
    const p = { de: `${mois}-01`, a: `${mois}-31` };
    if (categorie) { morceaux.push("categorie = {:cat}"); p.cat = categorie; }
    if (compte) { morceaux.push("compte = {:compte}"); p.compte = compte; }
    if (recherche.trim()) { morceaux.push("(libelle ~ {:q} || note ~ {:q})"); p.q = recherche.trim(); }
    return pb.filter(morceaux.join(" && "), p);
  }

  async function charger(n = 1) {
    erreur = "";
    try {
      const l = await operationsApi.liste(filtre(), n);
      ops = n === 1 ? l.items : [...ops, ...l.items];
      pageNum = l.page;
      totalPages = l.totalPages;
    } catch (e) {
      erreur = errMsg(e);
    }
  }

  onMount(async () => {
    try {
      r = await financesApi.resume();
      nouvelle.compte = r.comptes.find((c) => !c.archive && c.type === "courant")?.id || r.comptes[0]?.id || "";
    } catch (e) {
      erreur = errMsg(e);
    }
    charger();
  });

  function changerMois(n) {
    mois = decalerMois(mois, n);
    charger();
  }

  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let minuteur;
  function chercher() {
    clearTimeout(minuteur);
    minuteur = setTimeout(() => charger(), 300);
  }

  async function classer(op, cle) {
    info = erreur = "";
    try {
      const res = await financesApi.categoriser(op.id, cle, toujours);
      op.categorie = cle;
      ouverte = null;
      if (res.motif) info = `Retenu : « ${res.motif} » ira toujours dans ${cat(cle).nom}${res.autres ? ` (${res.autres} autre${res.autres > 1 ? "s" : ""} opération${res.autres > 1 ? "s" : ""} reclassée${res.autres > 1 ? "s" : ""})` : ""}.`;
      if (res.autres || categorie) charger();
    } catch (e) {
      erreur = errMsg(e);
    }
  }

  async function ajouter(ev) {
    ev.preventDefault();
    erreur = "";
    const m = Math.abs(Number(String(nouvelle.montant).replace(",", ".")));
    if (!m) { erreur = "Indique un montant."; return; }
    try {
      await operationsApi.creer({
        compte: nouvelle.compte, date: nouvelle.date, libelle: nouvelle.libelle.trim() || "Opération",
        montant: nouvelle.sens === "-" ? -m : m, categorie: nouvelle.categorie,
      });
      ajout = false;
      nouvelle.libelle = "";
      nouvelle.montant = "";
      mois = nouvelle.date.slice(0, 7);
      charger();
    } catch (e) {
      erreur = errMsg(e);
    }
  }

  async function supprimer(op) {
    if (!confirm(`Supprimer « ${op.libelle} » (${euros(op.montant)}) ?`)) return;
    try {
      await operationsApi.supprimer(op.id);
      ops = ops.filter((o) => o.id !== op.id);
    } catch (e) {
      erreur = errMsg(e);
    }
  }

  const total = $derived(Math.round(ops.reduce((s, o) => s + o.montant, 0) * 100) / 100);
  const parJour = $derived.by(() => {
    /** @type {{ date: string, ops: any[] }[]} */
    const g = [];
    for (const o of ops) {
      if (!g.length || g[g.length - 1].date !== o.date) g.push({ date: o.date, ops: [] });
      g[g.length - 1].ops.push(o);
    }
    return g;
  });
  const jourLong = (d) => new Date(d + "T12:00").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
</script>

<svelte:head><title>Opérations · TRACOL Life</title></svelte:head>

<p><a href="/finances">‹ Finances</a></p>
<div class="titre">
  <h1>Opérations</h1>
  <button type="button" class="secondary" onclick={() => (ajout = !ajout)}>{ajout ? "Fermer" : "+ Ajouter"}</button>
</div>

{#if ajout && r}
  <form class="card" onsubmit={ajouter}>
    <h2>Opération à la main</h2>
    <p class="muted petit">Pour les espèces ou une dépense pas encore sur le relevé.</p>
    <div class="deux">
      <div>
        <label for="n-compte">Compte</label>
        <select id="n-compte" bind:value={nouvelle.compte}>
          {#each r.comptes.filter((c) => !c.archive) as c (c.id)}<option value={c.id}>{c.nom}</option>{/each}
        </select>
      </div>
      <div><label for="n-date">Date</label><input id="n-date" type="date" bind:value={nouvelle.date} required /></div>
    </div>
    <label for="n-lib">Libellé</label>
    <input id="n-lib" bind:value={nouvelle.libelle} maxlength="200" placeholder="Marché, coiffeur…" />
    <div class="deux">
      <div>
        <label for="n-sens">Sens</label>
        <select id="n-sens" bind:value={nouvelle.sens}><option value="-">Dépense</option><option value="+">Rentrée</option></select>
      </div>
      <div><label for="n-montant">Montant (€)</label><input id="n-montant" inputmode="decimal" bind:value={nouvelle.montant} required /></div>
    </div>
    <label for="n-cat">Catégorie</label>
    <select id="n-cat" bind:value={nouvelle.categorie}>
      {#each r.categories as c (c.cle)}<option value={c.cle}>{c.emoji} {c.nom}</option>{/each}
    </select>
    <button class="block" type="submit">Enregistrer</button>
  </form>
{/if}

<section class="card filtres">
  <div class="nav-mois">
    <button type="button" class="secondary nav" aria-label="Mois précédent" onclick={() => changerMois(-1)}>‹</button>
    <strong>{nomMois(mois)}</strong>
    <button type="button" class="secondary nav" aria-label="Mois suivant" onclick={() => changerMois(1)}>›</button>
  </div>
  {#if r}
    <div class="deux">
      <select aria-label="Catégorie" bind:value={categorie} onchange={() => charger()}>
        <option value="">Toutes les catégories</option>
        {#each r.categories as c (c.cle)}<option value={c.cle}>{c.emoji} {c.nom}</option>{/each}
      </select>
      <select aria-label="Compte" bind:value={compte} onchange={() => charger()}>
        <option value="">Tous les comptes</option>
        {#each r.comptes as c (c.id)}<option value={c.id}>{c.nom}</option>{/each}
      </select>
    </div>
  {/if}
  <input type="search" aria-label="Rechercher" placeholder="Rechercher un libellé…" bind:value={recherche} oninput={chercher} />
</section>

{#if erreur}<p class="error" role="alert">{erreur}</p>{/if}
{#if info}<p class="ok" role="status">{info}</p>{/if}

{#if ops.length}
  <p class="muted petit">{ops.length}{totalPages > pageNum ? "+" : ""} opération{ops.length > 1 ? "s" : ""} · total <strong class="chiffre">{euros(total, { signe: true })}</strong>. Touche une catégorie pour la corriger.</p>
  {#each parJour as j (j.date)}
    <h3 class="jour">{jourLong(j.date)}</h3>
    <ul class="card liste">
      {#each j.ops as o (o.id)}
        <li>
          <div class="ligne">
            <div class="lib">
              <span>{o.libelle}</span>
              <button type="button" class="pastille" class:aclasser={o.categorie === "divers"} onclick={() => (ouverte = ouverte === o.id ? null : o.id)}>{cat(o.categorie).emoji} {cat(o.categorie).nom}</button>
              {#if o.expand?.compte && !compte}<small class="muted">{o.expand.compte.nom}</small>{/if}
            </div>
            <strong class="chiffre" class:positif={o.montant > 0}>{euros(o.montant, { signe: true })}</strong>
          </div>
          {#if ouverte === o.id}
            <div class="choix">
              {#if o.brut && o.brut !== o.libelle}<p class="muted petit">{o.brut}</p>{/if}
              <label><input type="checkbox" bind:checked={toujours} /> Toujours ranger ce libellé ici</label>
              <div class="cats">
                {#each r.categories as c (c.cle)}
                  <button type="button" class="secondary" class:actif={c.cle === o.categorie} onclick={() => classer(o, c.cle)}>{c.emoji} {c.nom}</button>
                {/each}
              </div>
              <button type="button" class="danger" onclick={() => supprimer(o)}>Supprimer l'opération</button>
            </div>
          {/if}
        </li>
      {/each}
    </ul>
  {/each}
  {#if totalPages > pageNum}<button type="button" class="secondary block" onclick={() => charger(pageNum + 1)}>Voir plus</button>{/if}
{:else if r}
  <p class="muted">Aucune opération pour ce mois{categorie ? " dans cette catégorie" : ""}. <a href="/finances/import">Importer un relevé</a></p>
{/if}

<style>
  .titre { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
  .petit { font-size: 0.8rem; }
  .deux { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .deux > * { min-width: 0; }
  .filtres { display: grid; gap: 8px; }
  .filtres select, .filtres input { margin: 0; }
  .nav-mois { display: flex; justify-content: space-between; align-items: center; gap: 8px; text-transform: capitalize; }
  .nav { min-width: 44px; padding: 6px 12px; }
  .jour { font-size: 0.85rem; margin: 14px 0 6px; text-transform: capitalize; color: var(--muted); }
  .liste { list-style: none; padding: 4px 14px; }
  .liste li + li { border-top: 1px solid var(--line); }
  .ligne { display: flex; justify-content: space-between; gap: 10px; align-items: flex-start; padding: 8px 0; }
  .lib { display: flex; flex-direction: column; gap: 3px; min-width: 0; overflow-wrap: anywhere; }
  .pastille { align-self: flex-start; font-size: 0.75rem; padding: 2px 8px; border-radius: 999px; background: var(--surface-2, rgba(127,127,127,0.12)); color: var(--text); border: none; min-height: 0; }
  .pastille.aclasser { background: #f5a62333; }
  .positif { color: var(--primary-strong); }
  .chiffre { white-space: nowrap; }
  .choix { padding: 0 0 10px; display: grid; gap: 8px; }
  .cats { display: flex; flex-wrap: wrap; gap: 6px; }
  .cats button { font-size: 0.8rem; padding: 5px 9px; min-height: 0; }
  .cats .actif { outline: 2px solid var(--primary); }
</style>
