<script>
  import { onMount } from "svelte";
  import { pb, errMsg } from "#lib/pb.js";

  /** @type {any} */
  let info = $state(null);
  let message = $state("");
  let erreur = $state("");
  let enCours = $state(false);

  const RESULTATS = { a_jour: "à jour", mise_a_jour: "nouvelle version installée", installation: "installation en cours", erreur: "échec (réseau ou GitHub)" };
  const heure = (s) =>
    new Date(s * 1000).toLocaleString("fr-FR", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

  const lire = () => pb.send("/api/tracol/maj", { method: "GET" });

  onMount(async () => {
    try {
      info = await lire();
    } catch (e) {
      erreur = errMsg(e);
    }
  });

  async function mettreAJour() {
    message = erreur = "";
    enCours = true;
    const versionAvant = info?.version;
    const depart = Math.floor(Date.now() / 1000) - 2;
    try {
      await pb.send("/api/tracol/maj", { method: "POST" });
      message = "Vérification en cours…";
      // L'updater passe toutes les 15 s ; une installation redémarre l'appli (≈ 30 s sans réponse).
      for (let i = 0; i < 60; i++) {
        await new Promise((r) => setTimeout(r, 3000));
        let r;
        try {
          r = await lire();
        } catch {
          message = "Installation de la nouvelle version, l'appli redémarre…";
          continue;
        }
        info = r;
        if (r.version !== versionAvant) {
          message = `Nouvelle version installée (${r.version}). Rechargement…`;
          setTimeout(() => location.reload(), 1500);
          return;
        }
        const e = r.etat;
        if (!r.demande && e && e.verifie >= depart) {
          if (e.resultat === "a_jour") message = "Tu as déjà la dernière version.";
          else if (e.resultat === "erreur") (message = ""), (erreur = `La mise à jour a échoué${e.detail ? " : " + e.detail : "."}`);
          else continue;
          return;
        }
      }
      message = "";
      erreur = info?.demande
        ? "La mise à jour automatique ne répond pas : relance la commande d'installation depuis Termius."
        : "Toujours en cours : reviens dans quelques minutes.";
    } catch (e) {
      message = "";
      erreur = errMsg(e);
    } finally {
      enCours = false;
    }
  }
</script>

<section class="card">
  <h2>Mise à jour</h2>
  {#if info}
    <p class="muted">
      Version installée : <strong>{info.version}</strong><br />
      {#if info.etat}
        Dernière vérification : {heure(info.etat.verifie)} ({RESULTATS[info.etat.resultat] || info.etat.resultat}).
        Vérification automatique toutes les heures.
        {#if info.etat.resultat === "erreur" && info.etat.detail}<br /><span class="detail">Détail : {info.etat.detail}</span>{/if}
      {:else}
        La mise à jour automatique n'est pas encore installée sur le NAS : relance une fois la commande
        d'installation depuis Termius.
      {/if}
    </p>
    <button type="button" class="block" onclick={mettreAJour} disabled={enCours}>
      {enCours ? "Vérification…" : "Mettre à jour maintenant"}
    </button>
  {/if}
  {#if message}<p class="ok" role="status">{message}</p>{/if}
  {#if erreur}<p class="error" role="alert">{erreur}</p>{/if}
</section>

<style>
  .detail { font-size: 0.8rem; word-break: break-word; }
</style>
