<script>
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { errMsg } from "#lib/pb.js";
  import { financesApi, lireFichier, euros } from "#lib/finances.js";

  /** @type {any[]} */
  let comptes = $state([]);
  let compte = $state("");
  let contenu = "";
  let nomFichier = $state("");
  /** @type {any} */
  let apercu = $state(null);
  /** @type {any} */
  let resultat = $state(null);
  let erreur = $state("");
  let enCours = $state(false);

  onMount(async () => {
    try {
      const r = await financesApi.resume();
      comptes = r.comptes.filter((c) => !c.archive && c.type !== "credit");
      if (!r.comptes.length) goto("/finances/comptes");
      const courants = comptes.filter((c) => c.type === "courant");
      if (comptes.length === 1) compte = comptes[0].id;
      else if (courants.length === 1) compte = courants[0].id;
    } catch (e) {
      erreur = errMsg(e);
    }
  });

  async function choisir(ev) {
    const f = ev.currentTarget.files?.[0];
    apercu = resultat = null;
    erreur = "";
    if (!f) return;
    nomFichier = f.name;
    contenu = await lireFichier(f);
    await verifier();
  }

  async function verifier() {
    if (!compte || !contenu) return;
    enCours = true;
    erreur = "";
    try {
      apercu = await financesApi.importer(compte, contenu);
    } catch (e) {
      apercu = null;
      erreur = errMsg(e);
    } finally {
      enCours = false;
    }
  }

  async function importer() {
    enCours = true;
    erreur = "";
    try {
      resultat = await financesApi.importer(compte, contenu, true);
      apercu = null;
    } catch (e) {
      erreur = errMsg(e);
    } finally {
      enCours = false;
    }
  }
</script>

<svelte:head><title>Importer un relevé · TRACOL Life</title></svelte:head>

<p><a href="/finances">‹ Finances</a></p>
<h1>Importer un relevé</h1>

<section class="card">
  <label for="compte">Compte concerné</label>
  <select id="compte" bind:value={compte} onchange={verifier}>
    <option value="">— choisis —</option>
    {#each comptes as c (c.id)}<option value={c.id}>{c.nom}{c.banque ? ` (${c.banque})` : ""}</option>{/each}
  </select>

  <label for="fichier">Fichier du relevé (CSV ou OFX)</label>
  <input id="fichier" type="file" accept=".csv,.ofx,.qfx,.txt,text/csv" onchange={choisir} disabled={!compte} />
  <p class="muted petit">Sur le site ou l'appli de ta banque, cherche « Télécharger », « Exporter » ou « Relevé » dans l'historique du compte, et choisis le format <strong>CSV</strong> (ou OFX / Money). Boursorama, Fortuneo, Hello bank!, Revolut, N26, Wise et la plupart des banques sont reconnus. Le fichier est lu sur ton NAS uniquement.</p>
</section>

{#if enCours}<p class="muted" role="status">Lecture…</p>{/if}
{#if erreur}<p class="error" role="alert">{erreur}</p>{/if}

{#if apercu}
  <section class="card">
    <h2>Aperçu</h2>
    <p>Fichier <strong>{nomFichier}</strong> · format {apercu.format}</p>
    <p>Du {new Date(apercu.de + "T12:00").toLocaleDateString("fr-FR")} au {new Date(apercu.a + "T12:00").toLocaleDateString("fr-FR")} : <strong>{apercu.total}</strong> opérations, dont <strong>{apercu.nouvelles} nouvelles</strong>{#if apercu.doublons} et {apercu.doublons} déjà importées (ignorées){/if}.</p>
    {#if apercu.ignorees}<p class="muted petit">{apercu.ignorees} ligne(s) ignorée(s) : annulées, en attente ou dans une autre devise.</p>{/if}
    {#if apercu.nouvelles}
      <p>Entrées <strong class="positif">{euros(apercu.entrees, { signe: true })}</strong> · sorties <strong>{euros(apercu.sorties)}</strong></p>
      <ul class="exemples">
        {#each apercu.exemples as o, i (i)}<li><span>{new Date(o.date + "T12:00").toLocaleDateString("fr-FR", { day: "numeric", month: "short" })} · {o.libelle}</span><span class="chiffre">{euros(o.montant)}</span></li>{/each}
      </ul>
      <button type="button" class="block" onclick={importer} disabled={enCours}>Importer {apercu.nouvelles} opération{apercu.nouvelles > 1 ? "s" : ""}</button>
    {:else}
      <p class="muted">Rien de nouveau dans ce fichier.</p>
    {/if}
  </section>
{/if}

{#if resultat}
  <section class="card">
    <p class="ok" role="status">✔ {resultat.importees} opération{resultat.importees > 1 ? "s" : ""} importée{resultat.importees > 1 ? "s" : ""} et classée{resultat.importees > 1 ? "s" : ""} automatiquement.</p>
    <div class="boutons">
      <a class="btn" href="/finances/operations?categorie=divers">Vérifier les « à classer »</a>
      <a class="btn secondary" href="/finances">Voir mes finances</a>
    </div>
  </section>
{/if}

<style>
  .petit { font-size: 0.8rem; }
  .positif { color: var(--primary-strong); }
  .exemples { list-style: none; padding: 0; margin: 8px 0 12px; }
  .exemples li { display: flex; justify-content: space-between; gap: 8px; padding: 6px 0; border-top: 1px solid var(--line); font-size: 0.9rem; }
  .boutons { display: flex; flex-wrap: wrap; gap: 8px; }
  .boutons .btn { flex: 1; }
  .btn.secondary { background: transparent; color: var(--text); border: 1px solid var(--line); }
</style>
