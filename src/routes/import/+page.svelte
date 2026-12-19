<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { parseNote } from '#lib/importNote.ts';
	import Icon from '#lib/components/Icon.svelte';

	let text = $state('');
	const preview = $derived(text.trim() ? parseNote(text) : null);

	async function pasteFromClipboard() {
		try {
			text = await navigator.clipboard.readText();
		} catch {
			/* permission denied: they can paste into the box */
		}
	}

	async function next() {
		if (!preview) return;
		sessionStorage.setItem('alc:import', JSON.stringify(preview));
		await goto(resolve('/edit?import=1'));
	}
</script>

<main class="page">
	<header class="topbar">
		<a class="icon-btn" href={resolve('/')} aria-label="Zurück"><Icon name="back" /></a>
		<h2>Rezept einfügen</h2>
	</header>

	<ol class="how muted">
		<li>
			In <b>Notizen</b> ein Rezept öffnen, auf den Text tippen, dann <b>Alles auswählen</b> und
			<b>Kopieren</b>.
		</li>
		<li>Hierher zurückkommen und unten einfügen.</li>
		<li>Ergebnis prüfen und speichern. Dann das nächste.</li>
	</ol>

	<button class="btn secondary block" onclick={pasteFromClipboard}>
		<Icon name="paste" size={20} /> Aus Zwischenablage einfügen
	</button>

	<textarea rows="10" bind:value={text} placeholder="… oder hier einfügen"></textarea>

	{#if preview}
		<div class="card preview">
			<h3>{preview.title}</h3>
			<p class="muted">
				{preview.ingredients.length} Zutaten · {preview.steps.length} Schritte · {preview.servings} Portionen
			</p>
			{#if preview.ingredients.length === 0}
				<p class="warn">Keine Zutaten gefunden. Du kannst sie im nächsten Schritt einsortieren.</p>
			{/if}
		</div>
		<button class="btn block" onclick={next}>Weiter <Icon name="next" size={20} /></button>
	{/if}
</main>

<style>
	.topbar h2 {
		font-size: 1.2rem;
	}
	.how {
		padding-left: 1.2rem;
		margin: 0 0 1rem;
		font-size: 0.95rem;
	}
	.how li {
		margin-bottom: 0.3rem;
	}
	textarea {
		margin: 0.8rem 0;
		font-size: 15px;
	}
	.preview {
		padding: 0.9rem 1rem;
		margin-bottom: 0.8rem;
	}
	.preview p {
		margin: 0.3rem 0 0;
		font-size: 0.9rem;
	}
	.warn {
		color: var(--danger);
	}
</style>
