<script>
  import EtatIA from "#lib/EtatIA.svelte";
  import { onMount } from "svelte";
  import { pb, errMsg } from "#lib/pb.js";
  import { session } from "#lib/session.svelte.js";
  import { photoApi } from "#lib/alimentation.js";

  /** @type {any} */
  let ia = $state(null);
  let choix = $state(session.user?.analyse_photo || "demander");
  let message = $state("");
  let erreur = $state("");

  const CHOIX = [
    { cle: "demander", nom: "PC, sinon me demander", detail: "Le PC s'il est allumé ; sinon tu choisis : attendre le PC ou Claude." },
    { cle: "pc", nom: "Toujours le PC", detail: "Rien ne sort de la maison ; si le PC est éteint, la photo attend." },
    { cle: "claude", nom: "Toujours Claude", detail: "Immédiat, mais en ligne : la photo est envoyée à Anthropic." },
  ];

  onMount(async () => {
    try {
      ia = await photoApi.etat();
    } catch (e) {
      erreur = errMsg(e);
    }
  });

  async function changer(cle) {
    message = erreur = "";
    const avant = choix;
    choix = cle;
    try {
      if (session.user) await pb.collection("users").update(session.user.id, { analyse_photo: cle });
      message = "Réglage enregistré.";
    } catch (e) {
      choix = avant;
      erreur = errMsg(e);
    }
  }
</script>

<section class="card">
  <h2>📷 Analyse des photos de repas</h2>
  {#if ia}
    <EtatIA detail />
    <p class="muted petit">Modèle photo du PC : {ia.pc.modele} · Claude : {ia.claude.configure ? "✅ clé enregistrée" : "pas encore de clé"}</p>
    {#if ia.claude.configure}
      <a class="btn secondary credit" href="https://platform.claude.com/settings/billing" target="_blank" rel="noopener noreferrer">💳 Voir mon crédit Claude</a>
      <p class="muted petit">S'ouvre dans la console Anthropic (connexion avec ton compte) : seul endroit où le solde est affiché.</p>
    {/if}
  {/if}
  <div class="choix" role="radiogroup" aria-label="Analyse des photos">
    {#each CHOIX as c (c.cle)}
      <button type="button" role="radio" aria-checked={choix === c.cle} class:actif={choix === c.cle} onclick={() => changer(c.cle)}>
        <strong>{c.nom}</strong><span>{c.detail}</span>
      </button>
    {/each}
  </div>
  {#if ia && !ia.claude.configure && choix === "claude"}<p class="muted petit">Sans clé Claude enregistrée sur le NAS, c'est le PC qui sera utilisé.</p>{/if}
  {#if message}<p class="ok" role="status">{message}</p>{/if}
  {#if erreur}<p class="error" role="alert">{erreur}</p>{/if}
</section>

<style>
  .choix { display: flex; flex-direction: column; gap: 6px; }
  .choix button { display: flex; flex-direction: column; align-items: flex-start; text-align: left; gap: 2px; background: var(--card); color: var(--text); border: 1px solid var(--line); font-weight: 400; }
  .choix button.actif { border-color: var(--primary); box-shadow: inset 0 0 0 1px var(--primary); }
  .choix span { font-size: 0.8rem; opacity: 0.8; }
  .petit { font-size: 0.8rem; }
  .credit { display: block; text-align: center; margin: 8px 0 4px; background: transparent; color: var(--text); border: 1px solid var(--line); }
</style>
