<script>
  // Trouver une partition de batterie : recherche prête sur les sites de tablatures, puis import
  // du fichier (choisi sur l'appareil, ou lien direct récupéré par le NAS).
  import { pb, errMsg } from "./pb.js";
  import { EXT_PARTITION, oublier } from "./musique.js";

  /** @type {{ morceau: any, onajoutee?: (m: any) => void }} */
  let { morceau, onajoutee } = $props();

  let lien = $state("");
  let erreur = $state("");
  let enCours = $state(false);

  const q = $derived(`${morceau.artiste || ""} ${morceau.titre || ""}`.trim());
  const e = (/** @type {string} */ s) => encodeURIComponent(s);
  const sites = $derived([
    { nom: "Songsterr", note: "batterie souvent dispo, lecture en ligne", url: `https://www.songsterr.com/?pattern=${e(q)}` },
    { nom: "Ultimate Guitar", note: "fichiers Guitar Pro", url: `https://www.ultimate-guitar.com/search.php?search_type=title&value=${e(q)}&type=500` },
    { nom: "GProTab", note: "fichiers .gp gratuits", url: `https://gprotab.net/en/search?q=${e(q)}` },
    { nom: "MuseScore", note: "partitions de batterie", url: `https://musescore.com/sheetmusic?text=${e(q + " drums")}` },
    { nom: "Google", note: "fichiers Guitar Pro directs", url: `https://www.google.com/search?q=${e(`${q} drums (filetype:gp5 OR filetype:gpx OR filetype:gp OR filetype:gp4)`)}` },
    { nom: "YouTube", note: "drum covers pour voir le jeu", url: `https://www.youtube.com/results?search_query=${e(q + " drum cover")}` },
  ]);

  /** @param {File} f */
  async function envoyerFichier(f) {
    erreur = "";
    enCours = true;
    try {
      const fd = new FormData();
      fd.append("partition", f);
      const m = await pb.collection("mus_morceaux").update(morceau.id, fd);
      await oublier(morceau.id);
      onajoutee?.(m);
    } catch (err) {
      erreur = errMsg(err);
    } finally {
      enCours = false;
    }
  }

  /** @param {SubmitEvent} ev */
  async function depuisLien(ev) {
    ev.preventDefault();
    erreur = "";
    enCours = true;
    try {
      await pb.send("/api/tracol/musique/partition", { method: "POST", body: { id: morceau.id, url: lien.trim() } });
      await oublier(morceau.id);
      onajoutee?.(await pb.collection("mus_morceaux").getOne(morceau.id));
    } catch (err) {
      erreur = errMsg(err);
    } finally {
      enCours = false;
    }
  }
</script>

<section class="card">
  <h2>Trouver la partition</h2>
  <p class="muted petit">Recherche « {q} » déjà prête. Télécharge le fichier Guitar Pro (.gp, .gp5, .gpx) ou MusicXML, puis ajoute-le ici.</p>
  <ul class="sites">
    {#each sites as s (s.nom)}
      <li><a href={s.url} target="_blank" rel="noopener"><strong>{s.nom}</strong></a> <span class="muted">{s.note}</span></li>
    {/each}
  </ul>
  <label for="fichier-partition">Fichier téléchargé</label>
  <input id="fichier-partition" type="file" accept={EXT_PARTITION} disabled={enCours} onchange={(ev) => ev.currentTarget.files?.[0] && envoyerFichier(ev.currentTarget.files[0])} />
  <form class="lien" onsubmit={depuisLien}>
    <input bind:value={lien} placeholder="…ou lien direct vers le fichier (https://…/morceau.gp5)" inputmode="url" aria-label="Lien direct vers la partition" />
    <button disabled={enCours || !lien.trim()}>{enCours ? "…" : "Ajouter"}</button>
  </form>
  {#if erreur}<p class="error" role="alert">{erreur}</p>{/if}
</section>

<style>
  h2 { margin: 0 0 4px; }
  .petit { font-size: 0.8rem; margin: 0 0 8px; }
  .sites { list-style: none; padding: 0; margin: 0 0 4px; display: flex; flex-direction: column; gap: 6px; }
  .sites .muted { font-size: 0.8rem; }
  .lien { display: flex; gap: 8px; margin-top: 8px; }
  .lien button { padding: 10px 14px; }
</style>
