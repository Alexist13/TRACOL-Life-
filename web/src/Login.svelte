<script>
  import { pb, errMsg } from "./lib/pb.js";

  let email = $state("");
  let password = $state("");
  let error = $state("");
  let busy = $state(false);

  async function submit(e) {
    e.preventDefault();
    busy = true;
    error = "";
    try {
      await pb.collection("users").authWithPassword(email.trim(), password);
    } catch (err) {
      error = err && err.status === 400 ? "E-mail ou mot de passe incorrect." : errMsg(err);
    } finally {
      busy = false;
    }
  }
</script>

<main class="login">
  <div class="logo">🔥</div>
  <h1>TRACOL Life</h1>
  <p class="muted">Une petite victoire par jour.</p>
  <form class="card" onsubmit={submit}>
    <label for="email">E-mail</label>
    <input id="email" type="email" autocomplete="username" bind:value={email} required />
    <label for="password">Mot de passe</label>
    <input id="password" type="password" autocomplete="current-password" bind:value={password} required />
    {#if error}<p class="error">{error}</p>{/if}
    <div style="margin-top:16px">
      <button class="btn" disabled={busy}>{busy ? "Connexion…" : "Se connecter"}</button>
    </div>
  </form>
  <p class="muted">Pas de compte ? Les comptes du foyer se créent dans l'admin du serveur.</p>
</main>

<style>
  .login {
    text-align: center;
    padding-top: calc(48px + env(safe-area-inset-top));
  }
  .login form {
    text-align: left;
    margin-top: 24px;
  }
  .logo {
    font-size: 4rem;
  }
</style>
