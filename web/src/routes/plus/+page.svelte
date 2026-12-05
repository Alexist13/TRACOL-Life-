<script>
  import { onMount } from "svelte";
  import { pb, api, errMsg } from "#lib/pb.js";
  import { session } from "#lib/session.svelte.js";
  import { THEMES, ACCENTS, FONDS, DEFAUT, appliquer, normaliser } from "#lib/apparence.js";
  import WithingsReglages from "#lib/WithingsReglages.svelte";
  import MiseAJour from "#lib/MiseAJour.svelte";
  import Notifications from "#lib/Notifications.svelte";
  import PhotosReglage from "#lib/PhotosReglage.svelte";
  import AgendaReglage from "#lib/AgendaReglage.svelte";
  import ReglagesPortions from "#lib/ReglagesPortions.svelte";
  import MeteoReglage from "#lib/MeteoReglage.svelte";

  let prenom = $state(session.user?.prenom || "");
  let bilanHeure = $state(session.user?.bilan_heure || "07:00");
  let revueOff = $state(session.user?.revue_heure === "aucun");
  let revueHeure = $state(session.user?.revue_heure && session.user.revue_heure !== "aucun" ? session.user.revue_heure : "18:00");
  let taille = $state(session.user?.taille || "");
  let annee = $state(session.user?.annee_naissance || "");
  let sexe = $state(session.user?.sexe || "");
  let activite = $state(session.user?.activite || "");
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
        revue_heure: revueOff ? "aucun" : revueHeure,
        taille: Number(taille) || 0,
        annee_naissance: Number(annee) || 0,
        sexe,
        activite,
      });
      message = "Réglages enregistrés.";
    } catch (e) {
      erreur = errMsg(e);
    } finally {
      enCours = false;
    }
  }

  let apparence = $state(normaliser(session.user?.apparence));
  let erreurApparence = $state("");
  const sombre = $derived(typeof document !== "undefined" && apparence && document.documentElement.dataset.mode === "dark");

  /** Change un réglage d'apparence : effet immédiat, puis enregistrement dans le profil. */
  async function changerApparence(cle, valeur) {
    apparence = appliquer({ ...apparence, [cle]: valeur });
    erreurApparence = "";
    if (!session.user) return;
    try {
      await pb.collection("users").update(session.user.id, { apparence });
    } catch (e) {
      erreurApparence = errMsg(e);
    }
  }

  /** Revient au style « tableau de bord » (sombre, citron, fond nuit). */
  async function styleTableau() {
    apparence = appliquer({ ...DEFAUT });
    erreurApparence = "";
    if (!session.user) return;
    try {
      await pb.collection("users").update(session.user.id, { apparence });
    } catch (e) {
      erreurApparence = errMsg(e);
    }
  }
  const estTableau = $derived(apparence.theme === DEFAUT.theme && apparence.accent === DEFAUT.accent && apparence.fond === DEFAUT.fond);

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

  <label for="revue">Rappel de la revue de la semaine, le dimanche</label>
  <input id="revue" type="time" bind:value={revueHeure} disabled={revueOff} required={!revueOff} />
  <label class="case-revue"><input type="checkbox" bind:checked={revueOff} /> Pas de rappel</label>

  <h3 id="corps">Pour estimer tes besoins en calories</h3>
  <div class="deux-col">
    <div>
      <label for="taille">Taille (cm)</label>
      <input id="taille" type="number" inputmode="numeric" min="120" max="230" bind:value={taille} placeholder="ex. 180" />
    </div>
    <div>
      <label for="annee">Année de naissance</label>
      <input id="annee" type="number" inputmode="numeric" min="1920" max="2012" bind:value={annee} placeholder="ex. 1986" />
    </div>
  </div>
  <label for="sexe">Sexe</label>
  <select id="sexe" bind:value={sexe}>
    <option value="">—</option>
    <option value="homme">Homme</option>
    <option value="femme">Femme</option>
  </select>
  <label for="activite">Activité habituelle</label>
  <select id="activite" bind:value={activite}>
    <option value="">—</option>
    <option value="sedentaire">Sédentaire (bureau, peu de marche)</option>
    <option value="leger">Un peu actif (marche, sport 1 à 3 fois/sem.)</option>
    <option value="modere">Actif (sport 3 à 5 fois/sem.)</option>
    <option value="actif">Très actif (sport quasi quotidien, métier physique)</option>
  </select>
  <p class="muted petit">Avec ton poids, ça donne une estimation (formule de Mifflin-St Jeor, à ±10 %). La balance reste le vrai juge.</p>

  {#if message}<p class="ok" role="status">{message}</p>{/if}
  {#if erreur}<p class="error" role="alert">{erreur}</p>{/if}
  <button class="block" type="submit" disabled={enCours}>{enCours ? "Enregistrement…" : "Enregistrer"}</button>
</form>

<Notifications />
<MeteoReglage />
<ReglagesPortions />
<PhotosReglage />
<AgendaReglage />

<WithingsReglages />

<section class="card">
  <h2>Apparence</h2>
  {#if !estTableau}
    <button type="button" class="block" onclick={styleTableau}>Passer au style Tableau de bord</button>
  {/if}
  <p class="etiquette">Thème</p>
  <div class="segments" role="radiogroup" aria-label="Thème">
    {#each THEMES as t (t.cle)}
      <button type="button" role="radio" aria-checked={apparence.theme === t.cle} class:actif={apparence.theme === t.cle} onclick={() => changerApparence("theme", t.cle)}>{t.nom}</button>
    {/each}
  </div>
  <p class="muted petit">Auto suit le réglage clair/sombre de l'appareil.</p>

  <p class="etiquette">Couleur</p>
  <div class="pastilles" role="radiogroup" aria-label="Couleur principale">
    {#each ACCENTS as a (a.cle)}
      <button type="button" role="radio" aria-checked={apparence.accent === a.cle} aria-label={a.nom} title={a.nom} class="pastille" class:actif={apparence.accent === a.cle} style:background={a.pastille[sombre ? 1 : 0]} onclick={() => changerApparence("accent", a.cle)}></button>
    {/each}
  </div>

  <p class="etiquette">Fond</p>
  <div class="fonds" role="radiogroup" aria-label="Fond">
    {#each FONDS as f (f.cle)}
      <button type="button" role="radio" aria-checked={apparence.fond === f.cle} class="fond" class:actif={apparence.fond === f.cle} onclick={() => changerApparence("fond", f.cle)}>
        <span class="apercu" style:background={f.pastille[sombre ? 1 : 0]}></span>
        {f.nom}
      </button>
    {/each}
  </div>
  {#if erreurApparence}<p class="error" role="alert">{erreurApparence}</p>{/if}
</section>

<MiseAJour />

<div class="card">
  <h2>Compte</h2>
  <p class="muted">Connecté en tant que {session.user?.email}</p>
  <button class="danger block" type="button" onclick={deconnecter}>Se déconnecter</button>
</div>

<p class="muted centre">TRACOL Life · {version}</p>

<style>
  form button { margin-top: 16px; }
  .centre { text-align: center; }
  .etiquette { font-weight: 600; margin: 14px 0 6px; }
  .etiquette:first-of-type { margin-top: 4px; }
  .petit { font-size: 0.8rem; margin: 6px 0 0; }
  .segments { display: flex; gap: 6px; }
  .segments button { flex: 1; background: var(--card); color: var(--text); border: 1px solid var(--line); }
  .segments button.actif { background: var(--primary); color: var(--on-primary); border-color: var(--primary); }
  .pastilles { display: flex; flex-wrap: wrap; gap: 12px; }
  .pastille { width: 44px; height: 44px; min-height: 44px; padding: 0; border-radius: 50%; border: 3px solid var(--card); box-shadow: 0 0 0 1px var(--line); }
  .pastille.actif { box-shadow: 0 0 0 3px var(--text); }
  .fonds { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; }
  .fond { justify-content: flex-start; background: var(--card); color: var(--text); border: 1px solid var(--line); font-weight: 600; }
  .fond.actif { border: 2px solid var(--primary); }
  .apercu { width: 22px; height: 22px; border-radius: 6px; border: 1px solid var(--line); flex: 0 0 auto; }
  .deux-col { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  h3#corps { margin: 20px 0 0; font-size: 1rem; }
  .petit { font-size: 0.8rem; }
  .case-revue { display: flex; gap: 6px; align-items: center; font-weight: normal; }
</style>
