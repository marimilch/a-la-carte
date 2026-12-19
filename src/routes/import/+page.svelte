<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { parseNote } from '#lib/importNote.ts';
	import { captionToNote, fetchTiktok, tiktokLink, type TiktokVideo } from '#lib/importTiktok.ts';
	import Icon from '#lib/components/Icon.svelte';

	let text = $state('');
	let tiktok = $state<TiktokVideo | null>(null);
	let loading = $state(false);
	let error = $state('');

	const link = $derived(tiktokLink(text));
	const preview = $derived(text.trim() && !link ? parseNote(text) : null);

	// A pasted TikTok link is swapped for the video's caption.
	$effect(() => {
		if (link) void loadTiktok(link);
	});

	async function loadTiktok(url: string) {
		loading = true;
		error = '';
		try {
			const video = await fetchTiktok(url);
			if (tiktokLink(text) !== url) return; // they changed the text meanwhile
			tiktok = video;
			text = captionToNote(video.caption);
			if (!text.trim())
				error = 'In der Beschreibung steht nichts. Das Rezept gibt es wohl nur im Video.';
		} catch (e) {
			error = (e as Error).message;
		} finally {
			loading = false;
		}
	}

	async function next() {
		const fallback = tiktok?.author ? `TikTok von @${tiktok.author}` : 'TikTok-Rezept';
		const draft = preview ?? (tiktok ? parseNote(fallback) : null);
		if (!draft) return;
		sessionStorage.setItem(
			'alc:import',
			JSON.stringify(
				tiktok
					? {
							...draft,
							source_url: tiktok.url,
							tags: ['tiktok'],
							cover_url: tiktok.cover,
							via: 'tiktok'
						}
					: draft
			)
		);
		await goto(resolve('/edit?import=1'));
	}

	async function pasteFromClipboard() {
		try {
			const pasted = await navigator.clipboard.readText();
			tiktok = null;
			error = '';
			text = pasted;
		} catch {
			/* permission denied: they can paste into the box */
		}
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
		<li>
			Von <b>TikTok</b>: beim Video auf <b>Teilen → Link kopieren</b> tippen und den Link hier einfügen.
		</li>
		<li>Ergebnis prüfen und speichern. Dann das nächste.</li>
	</ol>

	<button class="btn secondary block" onclick={pasteFromClipboard}>
		<Icon name="paste" size={20} /> Aus Zwischenablage einfügen
	</button>

	<textarea
		rows="10"
		bind:value={text}
		placeholder="… oder hier einfügen"
		oninput={() => {
			if (!text.trim()) tiktok = null;
			error = '';
		}}></textarea>

	{#if loading}
		<p class="muted">TikTok wird geladen …</p>
	{/if}
	{#if error}
		<p class="warn">{error}</p>
		{#if tiktok && !preview}
			<button class="btn secondary block" onclick={next}>
				Trotzdem anlegen (mit Link und Bild)
			</button>
		{/if}
	{/if}

	{#if preview}
		<div class="card preview">
			{#if tiktok?.cover}
				<img class="cover" src={tiktok.cover} alt="" />
			{/if}
			<h3>{preview.title}</h3>
			{#if tiktok}
				<p class="muted">Von TikTok{tiktok.author ? ` · @${tiktok.author}` : ''}</p>
			{/if}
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
	.cover {
		float: right;
		width: 3.5rem;
		height: 5rem;
		object-fit: cover;
		border-radius: 8px;
		margin-left: 0.8rem;
	}
</style>
