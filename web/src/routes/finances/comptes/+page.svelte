<script>
  import { onMount } from "svelte";
  import { errMsg } from "#lib/pb.js";
  import { aujourdhui } from "#lib/jour.js";
  import { financesApi, comptesApi, euros } from "#lib/finances.js";

  /** @type {any} */
  let r = $state(null);
  let erreur = $state("");
  let message = $state("");
  /** @type {any} */
  let edit = $state(null); // compte en cours de saisie (nouveau ou existant)

  async function charger() {
    try {
      r = await financesApi.resume();
      if (!r.comptes.length && !edit) nouveau();
    } catch (e) {
      erreur = errMsg(e);
    }
  }
  onMount(charger);

  function nouveau() {
    edit = { id: "", nom: "", type: "courant", banque: "", solde: "", commun: false };
  }
  function modifier(c) {
    edit = { id: c.id, nom: c.nom, type: c.type, banque: c.banque, solde: String(c.type === "credit" ? Math.abs(c.solde) : c.solde).replace(".", ","), commun: c.commun, ancienSolde: c.solde };
  }

  /** @param {SubmitEvent} ev */
  async function enregistrer(ev) {
    ev.preventDefault();
    erreur = message = "";
    const solde = Number(String(edit.solde).replace(/\s/g, "").replace(",", "."));
    if (!edit.nom.trim()) return (erreur = "Donne un nom au compte.");
    if (!Number.isFinite(solde)) return (erreur = "Solde invalide.");
    const data = { nom: edit.nom.trim(), type: edit.type, banque: edit.banque.trim(), commun: edit.commun };
    try {
      if (!edit.id) {
        await comptesApi.creer({ ...data, solde_initial: edit.type === "credit" ? Math.abs(solde) : solde, date_solde: aujourdhui() });
        message = "Compte ajouté. Importe maintenant un relevé.";
      } else {
        // Nouveau solde saisi : il devient la référence d'aujourd'hui.
        const change = Math.abs((edit.type === "credit" ? Math.abs(solde) : solde) - (edit.type === "credit" ? Math.abs(edit.ancienSolde) : edit.ancienSolde)) > 0.004;
        await comptesApi.modifier(edit.id, change ? { ...data, solde_initial: edit.type === "credit" ? Math.abs(solde) : solde, date_solde: aujourdhui() } : data);
        message = "Compte enregistré.";
      }
      edit = null;
      await charger();
    } catch (e) {
      erreur = errMsg(e);
    }
  }

  async function archiver(c) {
    await comptesApi.modifier(c.id, { archive: !c.archive });
    await charger();
  }
  async function supprimer(c) {
    if (!confirm(`Supprimer « ${c.nom} » et toutes ses opérations ?`)) return;
    await comptesApi.supprimer(c.id);
    edit = null;
    await charger();
  }
</script>

<svelte:head><title>Mes comptes · TRACOL Life</title></svelte:head>

<p><a href="/finances">‹ Finances</a></p>
<h1>Mes comptes</h1>

{#if message}<p class="ok" role="status">{message}</p>{/if}
{#if erreur}<p class="error" role="alert">{erreur}</p>{/if}

{#if edit}
  <form class="card" onsubmit={enregistrer}>
    <h2>{edit.id ? "Modifier le compte" : "Nouveau compte"}</h2>
    <label for="nom">Nom</label>
    <input id="nom" bind:value={edit.nom} maxlength="80" placeholder="ex. Compte joint Boursorama" required />
    <label for="type">Type</label>
    <select id="type" bind:value={edit.type}>
      {#each Object.entries(r?.typesCompte || {}) as [cle, t] (cle)}<option value={cle}>{t.nom}</option>{/each}
    </select>
    <label for="banque">Banque</label>
    <input id="banque" bind:value={edit.banque} maxlength="80" placeholder="ex. Boursorama, Revolut, N26" />
    <label for="solde">{edit.type === "credit" ? "Reste à rembourser aujourd'hui (€)" : "Solde aujourd'hui (€)"}</label>
    <input id="solde" inputmode="decimal" bind:value={edit.solde} placeholder="ex. 1 234,56" required />
    <p class="muted petit">Le solde d'aujourd'hui sert de point de départ : les opérations importées après aujourd'hui s'y ajoutent, l'historique importé sert au budget et aux statistiques. Pour corriger un écart plus tard, saisis simplement le nouveau solde.</p>
    <label><input type="checkbox" bind:checked={edit.commun} /> Compte du foyer (commun)</label>
    <div class="boutons">
      <button type="submit">Enregistrer</button>
      {#if r?.comptes.length}<button type="button" class="secondary" onclick={() => (edit = null)}>Annuler</button>{/if}
    </div>
  </form>
{/if}

{#if r?.comptes.length}
  {#each r.comptes as c (c.id)}
    <section class="card compte" class:archive={c.archive}>
      <div class="haut">
        <span><strong>{c.nom}</strong>{#if c.commun} <span class="badge">commun</span>{/if}<br /><span class="muted petit">{r.typesCompte[c.type]?.nom}{c.banque ? ` · ${c.banque}` : ""}{c.archive ? " · archivé" : ""}</span></span>
        <strong class="chiffre">{c.type === "credit" ? euros(-Math.abs(c.solde)) : euros(c.solde)}</strong>
      </div>
      <p class="muted petit">{c.nbOps} opération{c.nbOps > 1 ? "s" : ""} sur 12 mois{c.date_solde ? ` · solde de référence au ${new Date(c.date_solde + "T12:00").toLocaleDateString("fr-FR")}` : ""}</p>
      <div class="boutons">
        <button type="button" class="secondary" onclick={() => modifier(c)}>Modifier / solde</button>
        <button type="button" class="secondary" onclick={() => archiver(c)}>{c.archive ? "Réactiver" : "Archiver"}</button>
        <button type="button" class="danger" onclick={() => supprimer(c)}>Supprimer</button>
      </div>
    </section>
  {/each}
  {#if !edit}<button type="button" class="block" onclick={nouveau}>＋ Ajouter un compte</button>{/if}
{/if}

<style>
  .petit { font-size: 0.8rem; }
  .boutons { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
  .boutons button { flex: 1; min-width: 100px; }
  .haut { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; }
  .compte p { margin: 6px 0 0; }
  .archive { opacity: 0.6; }
  .badge { font-size: 0.7rem; background: var(--primary-soft); color: var(--primary-strong); border-radius: 8px; padding: 1px 6px; }
</style>
