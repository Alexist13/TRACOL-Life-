<script>
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { pb, errMsg } from "#lib/pb.js";
  import { session } from "#lib/session.svelte.js";
  import { EXT_AUDIO, EXT_PARTITION, oublier, tempoTape } from "#lib/musique.js";

  const id = page.url.searchParams.get("id") || "";
  /** @type {any} */
  let morceau = $state(null);
  let titre = $state("");
  let artiste = $state("");
  let bpm = $state("");
  let cible = $state("100");
  let notes = $state("");
  let archive = $state(false);
  /** @type {FileList | null} */ let audio = $state(null);
  /** @type {FileList | null} */ let partition = $state(null);
  let retirerPartition = $state(false);
  let erreur = $state("");
  let enCours = $state(false);
  /** @type {number[]} */ let tapes = [];

  onMount(async () => {
    if (!id) return;
    try {
      morceau = await pb.collection("mus_morceaux").getOne(id);
      titre = morceau.titre;
      artiste = morceau.artiste;
      bpm = morceau.bpm ? String(morceau.bpm) : "";
      cible = morceau.vitesse_cible ? String(morceau.vitesse_cible) : "100";
      notes = morceau.notes;
      archive = morceau.archive;
    } catch (e) {
      erreur = errMsg(e);
    }
  });

  // Titre proposé d'après le nom du fichier audio (« Artiste - Titre.mp3 »).
  $effect(() => {
    const f = audio?.[0];
    if (!f || titre) return;
    const base = f.name.replace(/\.[^.]+$/, "").replace(/_/g, " ");
    const [a, t] = base.includes(" - ") ? base.split(" - ", 2) : ["", base];
    titre = t.trim();
    if (!artiste) artiste = a.trim();
  });

  function taper() {
    tapes = [...tapes.filter((t) => performance.now() - t < 3000), performance.now()];
    const t = tempoTape(tapes);
    if (t) bpm = String(t);
  }

  /** @param {SubmitEvent} ev */
  async function enregistrer(ev) {
    ev.preventDefault();
    if (!session.user) return;
    if (!id && !audio?.[0] && !partition?.[0]) {
      erreur = "Ajoute au moins l'enregistrement ou la partition.";
      return;
    }
    erreur = "";
    enCours = true;
    try {
      const fd = new FormData();
      fd.append("titre", titre.trim());
      fd.append("artiste", artiste.trim());
      fd.append("bpm", String(Number(bpm) || 0));
      fd.append("vitesse_cible", String(Number(cible) || 0));
      fd.append("notes", notes.trim());
      fd.append("archive", String(archive));
      if (audio?.[0]) fd.append("audio", audio[0]);
      if (partition?.[0]) fd.append("partition", partition[0]);
      else if (retirerPartition) fd.append("partition", "");
      let r;
      if (id) {
        if (audio?.[0] || partition?.[0] || retirerPartition) await oublier(id);
        // Nouvel enregistrement : les sections et le calage ne correspondent plus forcément.
        r = await pb.collection("mus_morceaux").update(id, fd);
      } else {
        fd.append("owner", session.user.id);
        fd.append("sections", "[]");
        fd.append("synchro", "[]");
        r = await pb.collection("mus_morceaux").create(fd);
      }
      goto(`/musique/morceau?id=${r.id}`, { replaceState: !id });
    } catch (e) {
      erreur = errMsg(e);
    } finally {
      enCours = false;
    }
  }

  async function supprimer() {
    if (!confirm(`Supprimer « ${titre} », ses fichiers et ses séances ?`)) return;
    try {
      await pb.collection("mus_morceaux").delete(id);
      await oublier(id);
      goto("/musique", { replaceState: true });
    } catch (e) {
      erreur = errMsg(e);
    }
  }
</script>

<svelte:head><title>{id ? "Modifier le morceau" : "Nouveau morceau"} · TRACOL Life</title></svelte:head>

<p><a href={id ? `/musique/morceau?id=${id}` : "/musique"}>‹ {id ? titre || "Morceau" : "Musique"}</a></p>
<h1>{id ? "Modifier le morceau" : "Nouveau morceau"}</h1>

<form class="card" onsubmit={enregistrer}>
  <label for="audio">Enregistrement {morceau?.audio ? "(remplacer)" : ""}</label>
  <input id="audio" type="file" accept={EXT_AUDIO} bind:files={audio} />
  <p class="muted aide">MP3, M4A, WAV… Le morceau tel que tu veux le jouer. Il reste sur le NAS et sur tes appareils.</p>

  <label for="partition">Partition Guitar Pro {morceau?.partition ? "(remplacer)" : "(facultative)"}</label>
  <input id="partition" type="file" accept={EXT_PARTITION} bind:files={partition} />
  <p class="muted aide">.gp, .gp5, .gpx, MusicXML… (exportée depuis Guitar Pro, Songsterr, MuseScore). La piste de batterie s'affiche d'office.</p>
  {#if morceau?.partition && !partition?.[0]}
    <label><input type="checkbox" bind:checked={retirerPartition} /> Retirer la partition actuelle</label>
  {/if}

  <label for="titre">Titre</label>
  <input id="titre" bind:value={titre} required maxlength="120" />

  <label for="artiste">Artiste</label>
  <input id="artiste" bind:value={artiste} maxlength="120" />

  <div class="deux">
    <div>
      <label for="bpm">Tempo d'origine (BPM)</label>
      <div class="tap">
        <input id="bpm" type="number" inputmode="numeric" min="0" max="400" bind:value={bpm} />
        <button type="button" class="secondary" onclick={taper} title="Tape en rythme sur le temps">Taper</button>
      </div>
    </div>
    <div>
      <label for="cible">Objectif de vitesse (%)</label>
      <input id="cible" type="number" inputmode="numeric" min="10" max="200" bind:value={cible} />
    </div>
  </div>
  <p class="muted aide">Le tempo sert au décompte avant chaque boucle. Tape « Taper » sur les temps en écoutant le morceau pour le trouver.</p>

  <label for="notes">Notes</label>
  <textarea id="notes" rows="3" bind:value={notes} maxlength="2000" placeholder="Réglages du kit, passages difficiles, vidéo de référence…"></textarea>

  {#if id}
    <label><input type="checkbox" bind:checked={archive} /> Archiver (morceau maîtrisé ou mis de côté)</label>
  {/if}

  {#if erreur}<p class="error" role="alert">{erreur}</p>{/if}
  <button class="block" disabled={enCours}>{enCours ? "Envoi…" : "Enregistrer"}</button>
</form>

{#if id}
  <button type="button" class="danger block" onclick={supprimer}>Supprimer le morceau</button>
{/if}

<style>
  .aide { margin: 6px 0 0; font-size: 0.8rem; }
  .deux { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  .tap { display: flex; gap: 8px; }
  .tap button { padding: 10px 12px; }
  form button.block { margin-top: 16px; }
</style>
