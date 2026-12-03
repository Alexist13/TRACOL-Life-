<script>
  /** @type {{ titre: string, texte: string, issue?: number }} */
  let { titre, texte, issue } = $props();
</script>

<div class="card bientot">
  <h2>{titre}</h2>
  <p class="muted">{texte}</p>
  {#if issue}
    <p class="muted">Suivi : <a href={`https://github.com/Alexist13/TRACOL-Life-/issues/${issue}`} target="_blank" rel="noopener">issue #{issue}</a></p>
  {/if}
</div>

<style>
  .bientot { border-style: dashed; }
  p { margin: 4px 0 0; }
</style>
