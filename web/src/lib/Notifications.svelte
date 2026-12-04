<script>
  import { onMount } from "svelte";
  import { pb, errMsg } from "#lib/pb.js";
  import { session } from "#lib/session.svelte.js";

  /** @type {any} */
  let etat = $state(null);
  let sujet = $state(session.user?.ntfy_sujet || "");
  let message = $state("");
  let erreur = $state("");
  let enCours = $state(false);

  onMount(async () => {
    try {
      etat = await pb.send("/api/tracol/ntfy", { method: "GET" });
    } catch (e) {
      erreur = errMsg(e);
    }
  });

  async function envoyerBilan() {
    message = erreur = "";
    enCours = true;
    try {
      await pb.send("/api/tracol/bilan/envoyer", { method: "POST" });
      message = "Bilan du jour envoyé : il doit arriver sur l'iPhone en quelques secondes.";
    } catch (e) {
      erreur = errMsg(e);
    } finally {
      enCours = false;
    }
  }

  async function tester() {
    message = erreur = "";
    enCours = true;
    try {
      if (session.user && sujet.trim() !== (session.user.ntfy_sujet || "")) {
        if (sujet.trim() && !/^tracol[A-Za-z0-9_-]*$/.test(sujet.trim())) throw new Error("Le sujet doit commencer par « tracol » (lettres, chiffres, - et _).");
        await pb.collection("users").update(session.user.id, { ntfy_sujet: sujet.trim() });
      }
      const r = await pb.send("/api/tracol/ntfy/test", { method: "POST" });
      message = `Notification envoyée sur « ${r.sujet} ». Elle doit arriver sur l'iPhone en quelques secondes.`;
    } catch (e) {
      erreur = errMsg(e);
    } finally {
      enCours = false;
    }
  }
</script>

<section class="card">
  <h2>🔔 Notifications</h2>
  {#if etat && !etat.configure}
    <p class="muted">ntfy n'est pas encore installé sur le NAS : relance une fois la commande d'installation depuis Termius.</p>
  {:else if etat}
    <p class="muted">Le bilan du matin arrivera par l'appli <strong>ntfy</strong> de l'iPhone, abonnée au sujet ci-dessous sur le serveur du NAS.</p>
    <label for="sujet">Sujet</label>
    <input id="sujet" bind:value={sujet} placeholder={etat.sujet} maxlength="64" autocapitalize="off" autocomplete="off" spellcheck="false" />
    <button type="button" class="block" onclick={tester} disabled={enCours}>{enCours ? "Envoi…" : "Envoyer une notification de test"}</button>
    <button type="button" class="block secondary" onclick={envoyerBilan} disabled={enCours}>Recevoir le bilan du jour maintenant</button>
    <p class="muted petit">Le bilan arrive chaque jour à l'heure réglée dans ton profil (7 h par défaut).</p>
  {/if}
  {#if message}<p class="ok" role="status">{message}</p>{/if}
  {#if erreur}<p class="error" role="alert">{erreur}</p>{/if}
</section>

<style>
  .secondary { margin-top: 8px; }
  .petit { font-size: 0.8rem; margin: 8px 0 0; }
</style>
