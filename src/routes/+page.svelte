<script lang="ts">
	import { resolve } from '$app/paths';
	import { app, refreshAll } from '#lib/store.svelte.ts';
	import { imageUrl } from '#lib/supabase.ts';
	import { minutesLabel } from '#lib/dates.ts';
	import Icon from '#lib/components/Icon.svelte';
	import InstallHint from '#lib/components/InstallHint.svelte';

	let query = $state('');
	let activeTag = $state<string | null>(null);
	let favoritesOnly = $state(false);

	const tags = $derived(
		[...new Set(app.recipes.flatMap((r) => r.tags))].sort((a, b) => a.localeCompare(b))
	);

	const visible = $derived.by(() => {
		const words = query.toLowerCase().split(/\s+/).filter(Boolean);
		return app.recipes.filter((r) => {
			if (favoritesOnly && !r.favorite) return false;
			if (activeTag && !r.tags.includes(activeTag)) return false;
			const haystack = [r.title, r.description, ...r.tags, ...r.ingredients]
				.join(' ')
				.toLowerCase();
			return words.every((w) => haystack.includes(w));
		});
	});
</script>

<main class="page">
	<header class="topbar">
		<h1>Rezepte</h1>
		<span class="spacer"></span>
		<a class="icon-btn" href={resolve('/import')} aria-label="Aus Notiz importieren">
			<Icon name="paste" />
		</a>
		<a class="btn" href={resolve('/edit')}><Icon name="plus" size={20} /> Neu</a>
	</header>

	<InstallHint />

	<div class="search">
		<Icon name="search" size={20} />
		<input type="search" placeholder="Rezepte oder Zutaten suchen" bind:value={query} />
	</div>

	{#if tags.length || app.recipes.some((r) => r.favorite)}
		<div class="chips">
			<button
				class={['chip', { on: favoritesOnly }]}
				onclick={() => (favoritesOnly = !favoritesOnly)}
			>
				♥ Favoriten
			</button>
			{#each tags as tag (tag)}
				<button
					class={['chip', { on: activeTag === tag }]}
					onclick={() => (activeTag = activeTag === tag ? null : tag)}
				>
					{tag}
				</button>
			{/each}
		</div>
	{/if}

	{#if app.recipes.length === 0}
		<div class="empty">
			<p style="font-size: 3rem; margin: 0">🍲</p>
			<h2>Noch keine Rezepte</h2>
			<p>Legt das erste an oder fügt eins aus der Notizen-App ein.</p>
			<div class="row" style="justify-content: center; max-width: 360px; margin: 1.5rem auto 0">
				<a class="btn secondary" href={resolve('/import')}>Notiz einfügen</a>
				<a class="btn" href={resolve('/edit')}>Neues Rezept</a>
			</div>
			{#if app.online}
				<button class="btn ghost" onclick={refreshAll}>Aktualisieren</button>
			{/if}
		</div>
	{:else if visible.length === 0}
		<p class="empty">Nichts gefunden. Probiert ein anderes Wort.</p>
	{:else}
		<ul class="grid">
			{#each visible as r (r.id)}
				{const img = $derived(imageUrl(r.image_path))}
				<li>
					<a href={resolve(`/recipe?id=${r.id}`)} class="card tile">
						<div class="photo" style:background-image={img ? `url("${img}")` : null}>
							{#if !img}<span>{r.title.slice(0, 1)}</span>{/if}
							{#if r.favorite}<span class="fav"><Icon name="heart" size={16} fill /></span>{/if}
						</div>
						<div class="body">
							<h3>{r.title}</h3>
							<p class="muted meta">
								{#if r.prep_minutes || r.cook_minutes}
									{minutesLabel((r.prep_minutes ?? 0) + (r.cook_minutes ?? 0))} ·
								{/if}
								{r.servings}
								{r.servings === 1 ? 'Portion' : 'Portionen'}
							</p>
						</div>
					</a>
				</li>
			{/each}
		</ul>
	{/if}
</main>

<style>
	.search {
		position: relative;
		display: flex;
		align-items: center;
		color: var(--muted);
	}
	.search :global(svg) {
		position: absolute;
		left: 0.8rem;
		pointer-events: none;
	}
	.search input {
		padding-left: 2.6rem;
		border-radius: 999px;
	}
	.chips {
		display: flex;
		gap: 0.5rem;
		overflow-x: auto;
		margin: 0.8rem -1.1rem 0;
		padding: 0 1.1rem 0.2rem;
		scrollbar-width: none;
	}
	.grid {
		list-style: none;
		padding: 0;
		margin: 1.1rem 0 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(155px, 1fr));
		gap: 0.9rem;
	}
	.tile {
		display: block;
		overflow: hidden;
		height: 100%;
	}
	.photo {
		position: relative;
		aspect-ratio: 4 / 3;
		background: var(--accent-soft) center / cover;
		display: grid;
		place-items: center;
	}
	.photo > span:first-child {
		font-family: var(--serif);
		font-size: 2.6rem;
		color: var(--accent);
		opacity: 0.6;
	}
	.fav {
		position: absolute;
		top: 0.5rem;
		right: 0.5rem;
		display: grid;
		place-items: center;
		width: 28px;
		height: 28px;
		border-radius: 999px;
		background: var(--surface);
		color: var(--accent);
	}
	.body {
		padding: 0.7rem 0.8rem 0.8rem;
	}
	h3 {
		font-size: 1.05rem;
	}
	.meta {
		margin: 0.25rem 0 0;
		font-size: 0.82rem;
	}
</style>
