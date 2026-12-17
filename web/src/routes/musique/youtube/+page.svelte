<script>
  // Récupérer l'audio d'une vidéo YouTube : on colle le lien, ou on cherche par titre.
  // Le NAS télécharge l'audio (yt-dlp) et crée le morceau.
  import { goto } from "$app/navigation";
  import { pb, errMsg } from "#lib/pb.js";
  import { temps } from "#lib/musique.js";

  let texte = $state("");
  /** @type {{ id: string, titre: string, chaine: string, duree: number, miniature: string }[] | null} */
  let resultats = $state(null);
  let erreur = $state("");
  let recherche = $state(false);
  let enCours = $state(""); // id de la vidéo en cours de téléchargement

  const estLien = $derived(/^\s*https?:\/\/(www\.|m\.|music\.)?(youtube\.com|youtu\.be)\//i.test(texte));

  /** @param {SubmitEvent} ev */
  async function valider(ev) {
    ev.preventDefault();
    erreur = "";
    if (estLien) return importer(texte.trim(), "lien");
    if (texte.trim().length < 2) return;
    recherche = true;
    resultats = null;
    try {
      resultats = await pb.send("/api/tracol/musique/youtube", { method: "GET", query: { q: texte.trim() } });
    } catch (e) {
      erreur = errMsg(e);
    } finally {
      recherche = false;
    }
  }

  async function importer(/** @type {string} */ url, /** @type {string} */ cle) {
    erreur = "";
    enCours = cle;
    try {
      const r = await pb.send("/api/tracol/musique/youtube", { method: "POST", body: { url } });
      goto(`/musique/morceau?id=${r.id}`);
    } catch (e) {
      erreur = errMsg(e);
    } finally {
      enCours = "";
    }
  }

  async function coller() {
    try {
      texte = (await navigator.clipboard.readText()).trim();
    } catch {
      erreur = "Accès au presse-papiers refusé : colle le lien dans le champ.";
    }
  }
</script>

<svelte:head><title>Depuis YouTube · TRACOL Life</title></svelte:head>

<p><a href="/musique">‹ Musique</a></p>
<h1>Depuis YouTube</h1>

<form class="card" onsubmit={valider}>
  <label for="yt">Lien de la vidéo, ou titre et artiste</label>
  <div class="champ">
    <input id="yt" bind:value={texte} placeholder="https://youtu.be/…  ou  Toto Rosanna" autocomplete="off" enterkeyhint={estLien ? "go" : "search"} />
    {#if !texte && typeof navigator !== "undefined" && navigator.clipboard?.readText}
      <button type="button" class="secondary" onclick={coller}>Coller</button>
    {/if}
  </div>
  <button class="block" disabled={!!enCours || recherche || texte.trim().length < 2}>
    {enCours === "lien" ? "Récupération de l'audio…" : recherche ? "Recherche…" : estLien ? "Récupérer l'audio" : "Chercher"}
  </button>
  {#if enCours}<p class="muted petit">Le NAS télécharge l'audio : compte 10 à 60 secondes.</p>{/if}
  <p class="muted petit">
    Sur l'iPhone : dans YouTube, <em>Partager → Copier le lien</em>, puis « Coller » ici. Seul l'audio est gardé, sur le NAS et
    tes appareils, pour ton travail perso.
  </p>
</form>

{#if erreur}<p class="error" role="alert">{erreur}</p>{/if}

{#if resultats && !resultats.length}<p class="muted">Aucune vidéo trouvée.</p>{/if}
{#if resultats?.length}
  <ul class="liste">
    {#each resultats as v (v.id)}
      <li class="card video">
        <img src={v.miniature} alt="" loading="lazy" width="120" height="68" />
        <div class="infos">
          <strong>{v.titre}</strong>
          <span class="muted">{v.chaine}{v.duree ? ` · ${temps(v.duree)}` : ""}</span>
          <div class="actions">
            <button type="button" onclick={() => importer(`https://www.youtube.com/watch?v=${v.id}`, v.id)} disabled={!!enCours}>
              {enCours === v.id ? "Récupération…" : "Travailler ce morceau"}
            </button>
            <a href={`https://www.youtube.com/watch?v=${v.id}`} target="_blank" rel="noopener">Voir</a>
          </div>
        </div>
      </li>
    {/each}
  </ul>
{/if}

<style>
  .champ { display: flex; gap: 8px; }
  .champ button { padding: 10px 12px; }
  form button.block { margin-top: 12px; }
  .petit { font-size: 0.8rem; margin: 8px 0 0; }
  .liste { list-style: none; margin: 0; padding: 0; }
  .video { display: flex; gap: 12px; align-items: flex-start; }
  .video img { width: 120px; height: 68px; object-fit: cover; border-radius: 8px; flex: 0 0 auto; background: var(--bg); }
  .infos { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  .infos strong { overflow: hidden; text-overflow: ellipsis; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; }
  .actions { display: flex; align-items: center; gap: 12px; margin-top: 6px; }
  .actions button { min-height: 38px; padding: 6px 12px; }
</style>
