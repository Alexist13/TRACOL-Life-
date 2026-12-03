<script>
  import { pb, errMsg } from "#lib/pb.js";

  let email = $state("");
  let motDePasse = $state("");
  let erreur = $state("");
  let enCours = $state(false);

  /** @param {SubmitEvent} ev */
  async function connecter(ev) {
    ev.preventDefault();
    erreur = "";
    enCours = true;
    try {
      // La redirection vers /aujourdhui est faite par le layout quand la session change.
      await pb.collection("users").authWithPassword(email.trim(), motDePasse);
    } catch (e) {
      erreur = errMsg(e);
    } finally {
      enCours = false;
    }
  }
</script>

<svelte:head><title>Connexion · TRACOL Life</title></svelte:head>

<main>
  <img src="/icons/icon.svg" alt="" width="72" height="72" />
  <h1>TRACOL <span>Life</span></h1>
  <p class="muted">Ma vie au même endroit.</p>

  <form class="card" onsubmit={connecter}>
    <label for="email">E-mail</label>
    <input id="email" type="email" autocomplete="username" required bind:value={email} />
    <label for="mdp">Mot de passe</label>
    <input id="mdp" type="password" autocomplete="current-password" required bind:value={motDePasse} />
    {#if erreur}<p class="error" role="alert">{erreur}</p>{/if}
    <button class="block" type="submit" disabled={enCours}>{enCours ? "Connexion…" : "Se connecter"}</button>
  </form>
  <p class="muted">Le compte se crée dans l'administration PocketBase (voir le README).</p>
</main>

<style>
  main {
    max-width: 420px;
    margin: 0 auto;
    padding: calc(48px + env(safe-area-inset-top)) 16px 32px;
    text-align: center;
  }
  img { border-radius: 18px; }
  h1 { margin-top: 12px; }
  h1 span { color: var(--primary); }
  form { text-align: left; margin-top: 24px; }
  button { margin-top: 16px; }
</style>
