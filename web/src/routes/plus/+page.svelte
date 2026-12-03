<script>
  import { onMount } from "svelte";
  import { pb, api, errMsg } from "#lib/pb.js";
  import { session } from "#lib/session.svelte.js";

  let prenom = $state(session.user?.prenom || "");
  let bilanHeure = $state(session.user?.bilan_heure || "07:00");
  let ntfySujet = $state(session.user?.ntfy_sujet || "");
  let message = $state("");
  let erreur = $state("");
  let enCours = $state(false);
  let version = $state("…");

  onMount(async () => {
    try {
      version = (await api.version()).version;
    } catch {
      version = "inconnue";
    }
  });

  /** @param {SubmitEvent} ev */
  async function enregistrer(ev) {
    ev.preventDefault();
    if (!session.user) return;
    message = erreur = "";
    enCours = true;
    try {
      await pb.collection("users").update(session.user.id, {
        prenom: prenom.trim(),
        bilan_heure: bilanHeure,
        ntfy_sujet: ntfySujet.trim(),
      });
      message = "Réglages enregistrés.";
    } catch (e) {
      erreur = errMsg(e);
    } finally {
      enCours = false;
    }
  }

  function deconnecter() {
    pb.authStore.clear();
  }
</script>

<svelte:head><title>Réglages · TRACOL Life</title></svelte:head>

<h1>Réglages</h1>

<form class="card" onsubmit={enregistrer}>
  <h2>Profil</h2>
  <label for="prenom">Prénom</label>
  <input id="prenom" autocomplete="given-name" bind:value={prenom} maxlength="60" />

  <label for="heure">Heure du bilan du matin</label>
  <input id="heure" type="time" bind:value={bilanHeure} required />

  <label for="ntfy">Sujet ntfy des notifications</label>
  <input id="ntfy" bind:value={ntfySujet} maxlength="120" placeholder="à remplir quand ntfy sera installé (#22)" autocapitalize="off" autocomplete="off" spellcheck="false" />

  {#if message}<p class="ok" role="status">{message}</p>{/if}
  {#if erreur}<p class="error" role="alert">{erreur}</p>{/if}
  <button class="block" type="submit" disabled={enCours}>{enCours ? "Enregistrement…" : "Enregistrer"}</button>
</form>

<div class="card">
  <h2>Compte</h2>
  <p class="muted">Connecté en tant que {session.user?.email}</p>
  <button class="danger block" type="button" onclick={deconnecter}>Se déconnecter</button>
</div>

<p class="muted centre">TRACOL Life · {version}</p>

<style>
  form button { margin-top: 16px; }
  .centre { text-align: center; }
</style>
