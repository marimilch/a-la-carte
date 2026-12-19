<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { addDays, dayLabel, isoDay, minutesLabel } from '#lib/dates.ts';
	import { headingText, isHeading, scaleIngredient } from '#lib/ingredients.ts';
	import { addRecipesToList } from '#lib/shopping.ts';
	import {
		addNote,
		addToPlan,
		app,
		deleteNote,
		recipeById,
		refreshNotes,
		setFavorite
	} from '#lib/store.svelte.ts';
	import { imageUrl } from '#lib/supabase.ts';
	import { attempt } from '#lib/toast.svelte.ts';
	import Icon from '#lib/components/Icon.svelte';
	import Sheet from '#lib/components/Sheet.svelte';
	import Stepper from '#lib/components/Stepper.svelte';

	const id = $derived(page.url.searchParams.get('id'));
	const recipe = $derived(recipeById(id));
	const notes = $derived(id ? (app.notes[id] ?? []) : []);

	let servings = $state(2);
	let servingsFor: string | null = null; // reset only when another recipe is opened, not on live updates
	$effect.pre(() => {
		if (recipe && recipe.id !== servingsFor) {
			servingsFor = recipe.id;
			servings = recipe.servings;
		}
	});
	const factor = $derived(recipe ? servings / recipe.servings : 1);

	$effect(() => {
		if (id) void attempt(() => refreshNotes(id));
	});

	let newNote = $state('');
	let planOpen = $state(false);
	const nextDays = Array.from({ length: 10 }, (_, i) => isoDay(addDays(new Date(), i)));

	async function submitNote(e: SubmitEvent) {
		e.preventDefault();
		if (!recipe || !newNote.trim()) return;
		const ok = await attempt(() => addNote(recipe.id, newNote.trim()));
		if (ok !== undefined) newNote = '';
	}

	async function plan(day: string) {
		if (!recipe) return;
		planOpen = false;
		await attempt(() => addToPlan(day, recipe, servings), `Eingeplant: ${dayLabel(day)}`);
	}

	async function shop() {
		if (!recipe) return;
		await attempt(() => addRecipesToList([{ recipe, servings }]), 'Auf die Einkaufsliste gesetzt');
	}

	function who(email: string | null) {
		if (!email) return '';
		return email === app.session?.user.email ? 'Du' : email.split('@')[0];
	}
</script>

{#if !recipe}
	<main class="page empty">
		<p>Dieses Rezept gibt es nicht (vielleicht wurde es gelöscht).</p>
		<a class="btn secondary" href={resolve('/')}>Zurück zu den Rezepten</a>
	</main>
{:else}
	{const img = $derived(imageUrl(recipe.image_path))}
	<main class={['page', { 'has-img': img }]}>
		<div class="hero" style:background-image={img ? `url("${img}")` : null}>
			<div class="hero-bar">
				<a class="icon-btn" href={resolve('/')} aria-label="Zurück"><Icon name="back" /></a>
				<span class="spacer"></span>
				<button
					class={['icon-btn', { fav: recipe.favorite }]}
					aria-label={recipe.favorite ? 'Aus Favoriten entfernen' : 'Zu Favoriten hinzufügen'}
					onclick={() => attempt(() => setFavorite(recipe, !recipe.favorite))}
				>
					<Icon name="heart" fill={recipe.favorite} />
				</button>
				<a class="icon-btn" href={resolve(`/edit?id=${recipe.id}`)} aria-label="Bearbeiten">
					<Icon name="edit" />
				</a>
			</div>
		</div>

		<h1>{recipe.title}</h1>

		<p class="meta muted">
			{#if recipe.prep_minutes}<span>
					<Icon name="clock" size={16} /> Vorbereitung {minutesLabel(recipe.prep_minutes)}
				</span>{/if}
			{#if recipe.cook_minutes}<span>
					<Icon name="clock" size={16} /> Kochen {minutesLabel(recipe.cook_minutes)}
				</span>{/if}
			{#if recipe.source_url}
				<a href={recipe.source_url} target="_blank" rel="noopener">
					<Icon name="link" size={16} /> Quelle
				</a>
			{/if}
		</p>

		{#if recipe.tags.length}
			<div class="tags">
				{#each recipe.tags as tag (tag)}<span class="chip">{tag}</span>{/each}
			</div>
		{/if}

		{#if recipe.description}<p class="description">{recipe.description}</p>{/if}

		<div class="actions">
			<a class="btn" href={resolve(`/cook?id=${recipe.id}&servings=${servings}`)}>
				<Icon name="chef" size={20} /> Kochen
			</a>
			<button class="btn secondary" onclick={() => (planOpen = true)}>
				<Icon name="calendar" size={20} /> Planen
			</button>
			<button class="btn secondary" onclick={shop}><Icon name="cart" size={20} /> Einkaufen</button>
		</div>

		<section>
			<div class="section-head">
				<h2>Zutaten</h2>
				<Stepper bind:value={servings} label={servings === 1 ? 'Portion' : 'Portionen'} />
			</div>
			{#if factor !== 1}
				<p class="scaled muted">
					Umgerechnet von {recipe.servings}
					{recipe.servings === 1 ? 'Portion' : 'Portionen'}
				</p>
			{/if}
			<ul class="ingredients card">
				{#each recipe.ingredients as line, i (i)}
					{#if isHeading(line)}
						<li class="heading">{headingText(line)}</li>
					{:else if line.trim()}
						<li>{scaleIngredient(line, factor)}</li>
					{/if}
				{/each}
			</ul>
		</section>

		<section>
			<h2>Zubereitung</h2>
			<ol class="steps">
				{#each recipe.steps.filter((s) => s.trim()) as step, i (i)}
					<li>
						<span class="num">{i + 1}</span>
						<p>{step}</p>
					</li>
				{/each}
			</ol>
		</section>

		<section>
			<h2>Notizen</h2>
			<p class="muted hint">Was ihr nächstes Mal anders macht, was gut geklappt hat.</p>
			{#each notes as note (note.id)}
				<div class="note card">
					<p>{note.body}</p>
					<div class="note-meta muted">
						<span>
							{who(note.author_email)} · {new Date(note.created_at).toLocaleDateString('de-DE', {
								day: 'numeric',
								month: 'short',
								year: 'numeric'
							})}
						</span>
						<button
							class="btn ghost"
							onclick={() => confirm('Diese Notiz löschen?') && attempt(() => deleteNote(note))}
							aria-label="Notiz löschen"
						>
							<Icon name="trash" size={16} />
						</button>
					</div>
				</div>
			{/each}
			<form class="note-form" onsubmit={submitNote}>
				<textarea rows="2" placeholder="z. B. Nächstes Mal mehr Knoblauch" bind:value={newNote}
				></textarea>
				<button class="btn" disabled={!newNote.trim()}>Notiz speichern</button>
			</form>
		</section>
	</main>

	<Sheet bind:open={planOpen} title="Für welchen Tag?">
		<p class="muted" style="margin-top: -0.4rem">
			{servings}
			{servings === 1 ? 'Portion' : 'Portionen'}
		</p>
		<div class="days">
			{#each nextDays as day (day)}
				{const count = $derived(app.plan.filter((p) => p.day === day).length)}
				<button class="btn secondary block day" onclick={() => plan(day)}>
					<span>{dayLabel(day)}</span>
					{#if count}<span class="muted">{count} geplant</span>{/if}
				</button>
			{/each}
		</div>
	</Sheet>
{/if}

<style>
	.hero {
		margin: calc(-1 * (env(safe-area-inset-top) + 1rem)) -1.1rem 1.2rem;
		padding: calc(env(safe-area-inset-top) + 0.6rem) 1rem 0;
		background: center / cover;
	}
	.has-img .hero {
		aspect-ratio: 4 / 3;
		max-height: 55vh;
		width: calc(100% + 2.2rem);
	}
	.hero-bar {
		display: flex;
		gap: 0.5rem;
	}
	.hero-bar .spacer {
		flex: 1;
	}
	.has-img .hero-bar .icon-btn {
		background: color-mix(in srgb, var(--surface) 85%, transparent);
		backdrop-filter: blur(8px);
		-webkit-backdrop-filter: blur(8px);
	}
	.icon-btn.fav {
		color: var(--accent);
	}
	.meta {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem 1rem;
		margin: 0.6rem 0 0;
		font-size: 0.9rem;
	}
	.meta > * {
		display: inline-flex;
		align-items: center;
		gap: 0.3rem;
	}
	.meta a {
		color: var(--accent);
	}
	.tags {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
		margin-top: 0.8rem;
	}
	.tags .chip {
		cursor: default;
	}
	.description {
		white-space: pre-line;
		margin: 1rem 0 0;
	}
	.actions {
		display: flex;
		gap: 0.5rem;
		margin: 1.3rem 0 0.4rem;
	}
	.actions > * {
		flex: 1;
		padding-inline: 0.6rem;
	}
	section {
		margin-top: 2rem;
	}
	.section-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
		flex-wrap: wrap;
	}
	.scaled {
		margin: 0.3rem 0 0;
		font-size: 0.85rem;
	}
	.ingredients {
		list-style: none;
		margin: 0.8rem 0 0;
		padding: 0.3rem 1rem;
	}
	.ingredients li {
		padding: 0.6rem 0;
		border-bottom: 1px solid var(--line);
	}
	.ingredients li:last-child {
		border-bottom: 0;
	}
	.ingredients .heading {
		font-family: var(--serif);
		font-weight: 600;
		color: var(--accent);
		padding-top: 1rem;
	}
	.steps {
		list-style: none;
		padding: 0;
		margin: 0.8rem 0 0;
	}
	.steps li {
		display: flex;
		gap: 0.8rem;
		margin-bottom: 1.1rem;
	}
	.steps p {
		margin: 0.2rem 0 0;
		white-space: pre-line;
	}
	.num {
		flex: none;
		display: grid;
		place-items: center;
		width: 30px;
		height: 30px;
		border-radius: 999px;
		background: var(--accent-soft);
		color: var(--accent);
		font-weight: 700;
		font-size: 0.9rem;
	}
	.hint {
		margin: 0.2rem 0 0.8rem;
		font-size: 0.9rem;
	}
	.note {
		padding: 0.8rem 1rem 0.3rem;
		margin-bottom: 0.6rem;
	}
	.note p {
		margin: 0;
		white-space: pre-line;
	}
	.note-meta {
		display: flex;
		align-items: center;
		justify-content: space-between;
		font-size: 0.8rem;
	}
	.note-meta .btn {
		min-height: 36px;
		color: var(--muted);
	}
	.note-form {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		align-items: flex-end;
	}
	.days {
		display: grid;
		gap: 0.5rem;
		overflow-y: auto;
	}
	.day {
		justify-content: space-between;
		border-radius: 12px;
	}
	.day .muted {
		font-weight: 400;
		font-size: 0.85rem;
	}
</style>
