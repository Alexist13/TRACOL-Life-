<script>
  import { onMount } from "svelte";
  import { page } from "$app/state";
  import { goto } from "$app/navigation";
  import { pb, errMsg } from "#lib/pb.js";

  /** @type {any} */
  let etat = $state(null);
  let clientId = $state("");
  let clientSecret = $state("");
  let message = $state("");
  let erreur = $state("");
  let enCours = $state(false);
  let aide = $state(false);

  const origine = typeof window !== "undefined" ? window.location.origin : "";
  const retour = `${origine}/api/tracol/withings/retour`;
  const https = origine.startsWith("https://");

  async function charger() {
    try {
      etat = await pb.send("/api/tracol/withings", { method: "GET" });
      clientId = etat.client_id || "";
      aide = !etat.configure;
    } catch (e) {
      erreur = errMsg(e);
    }
  }

  onMount(async () => {
    const r = page.url.searchParams.get("withings");
    if (r) {
      if (r === "ok") message = "Withings est connecté. Tes mesures ont été importées.";
      else erreur = r;
      goto("/plus", { replaceState: true, noScroll: true, keepFocus: true });
    }
    await charger();
  });

  async function action(fn) {
    message = erreur = "";
    enCours = true;
    try {
      await fn();
    } catch (e) {
      erreur = errMsg(e);
    } finally {
      enCours = false;
    }
  }

  /** @param {SubmitEvent} ev */
  const enregistrer = (ev) => {
    ev.preventDefault();
    return action(async () => {
      await pb.send("/api/tracol/withings/config", { method: "POST", body: { client_id: clientId.trim(), client_secret: clientSecret.trim() } });
      clientSecret = "";
      await charger();
      message = "Identifiants enregistrés. Tu peux connecter ton compte.";
    });
  };

  const connecter = () =>
    action(async () => {
      const { url } = await pb.send("/api/tracol/withings/connecter", { method: "POST", body: { origine } });
      window.location.href = url;
    });

  const synchroniser = () =>
    action(async () => {
      const r = await pb.send("/api/tracol/withings/synchroniser", { method: "POST" });
      const n = r.mesures + r.activite + r.sommeil;
      message = n ? `${n} nouvelle${n > 1 ? "s" : ""} mesure${n > 1 ? "s" : ""} importée${n > 1 ? "s" : ""}.` : "Rien de nouveau.";
      await charger();
    });

  const deconnecter = () =>
    action(async () => {
      if (!confirm("Déconnecter Withings ? Les mesures déjà importées sont gardées.")) return;
      await pb.send("/api/tracol/withings/deconnecter", { method: "POST" });
      await charger();
    });

  async function copier() {
    try {
      await navigator.clipboard.writeText(retour);
      message = "Adresse de retour copiée.";
    } catch {
      /* copie manuelle */
    }
  }

  const quand = (d) => (d ? new Date(d.replace(" ", "T")).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" }) : "jamais");
</script>

<section class="card">
  <h2>⚖️ Withings</h2>
  {#if !etat}
    <p class="muted">Chargement…</p>
  {:else}
    {#if etat.connecte}
      <p class="ok">Connecté · dernière synchro : {quand(etat.derniere_synchro)}</p>
      <p><a href="/sante">Voir mes données santé ›</a></p>
      <p class="muted petit">Synchronisation automatique toutes les heures (poids, composition, pouls, activité, sommeil selon tes appareils).</p>
      <div class="actions">
        <button type="button" onclick={synchroniser} disabled={enCours}>{enCours ? "…" : "Synchroniser maintenant"}</button>
        <button type="button" class="secondary" onclick={deconnecter} disabled={enCours}>Déconnecter</button>
      </div>
    {:else if etat.configure}
      <p class="muted">Identifiants enregistrés. Dernière étape : autoriser l'accès sur le site de Withings.</p>
      {#if https}
        <button type="button" class="block" onclick={connecter} disabled={enCours}>Connecter mon compte Withings</button>
      {:else}
        <p class="error">Ouvre l'appli par son adresse HTTPS (Tailscale) pour connecter Withings.</p>
      {/if}
    {/if}
    {#if etat.erreur}<p class="error" role="alert">{etat.erreur}</p>{/if}

    <button type="button" class="lien" onclick={() => (aide = !aide)} aria-expanded={aide}>{aide ? "▾" : "▸"} {etat.configure ? "Identifiants de l'application Withings" : "Configurer (une seule fois)"}</button>
    {#if aide}
      <ol class="etapes">
        <li>Sur <a href="https://developer.withings.com/dashboard/" target="_blank" rel="noopener">developer.withings.com</a>, connecte-toi avec ton compte Withings et crée une application « Public API integration » (gratuit).</li>
        <li>Nom : <em>TRACOL Life</em>. Adresse de retour (« Callback URL ») :
          <code>{retour}</code>
          <button type="button" class="secondary petitbtn" onclick={copier}>Copier</button>
        </li>
        <li>Copie ici le <strong>Client ID</strong> et le <strong>Client Secret</strong> donnés par Withings.</li>
      </ol>
      <form onsubmit={enregistrer}>
        <label for="wid">Client ID</label>
        <input id="wid" bind:value={clientId} required autocomplete="off" autocapitalize="off" spellcheck="false" />
        <label for="wsecret">Client Secret</label>
        <input id="wsecret" type="password" bind:value={clientSecret} required autocomplete="off" placeholder={etat.configure ? "enregistré (laisser vide n'est pas possible : le ressaisir pour le changer)" : ""} />
        <button type="submit" class="block" disabled={enCours}>Enregistrer les identifiants</button>
      </form>
      <p class="muted petit">Le secret est gardé sur le NAS et n'est jamais réaffiché.</p>
    {/if}
  {/if}
  {#if message}<p class="ok" role="status">{message}</p>{/if}
  {#if erreur}<p class="error" role="alert">{erreur}</p>{/if}
</section>

<style>
  .actions { display: flex; gap: 8px; flex-wrap: wrap; }
  .actions button { flex: 1; }
  .petit { font-size: 0.8rem; }
  .lien { background: none; color: var(--primary-strong); padding: 6px 0; min-height: 36px; font-weight: 600; margin-top: 8px; }
  .etapes { padding-left: 20px; margin: 6px 0; }
  .etapes li { margin: 6px 0; }
  code { display: block; word-break: break-all; background: var(--bg); border: 1px solid var(--line); border-radius: 8px; padding: 6px 8px; margin: 6px 0; font-size: 0.85rem; }
  .petitbtn { min-height: 36px; padding: 4px 12px; }
  form button { margin-top: 14px; }
</style>
