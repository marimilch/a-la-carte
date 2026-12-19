<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { addNote, deleteRecipe, recipeById, saveRecipe } from '#lib/store.svelte.ts';
	import { deleteImage, imageUrl, uploadImage } from '#lib/supabase.ts';
	import { attempt, notify } from '#lib/toast.svelte.ts';
	import type { RecipeDraft } from '#lib/types.ts';
	import Icon from '#lib/components/Icon.svelte';

	const id = page.url.searchParams.get('id');
	const existing = recipeById(id);
	const imported = page.url.searchParams.has('import')
		? (JSON.parse(sessionStorage.getItem('alc:import') ?? 'null') as
				(RecipeDraft & { extraNotes: string }) | null)
		: null;
	const start = existing ?? imported;

	let title = $state(start?.title ?? '');
	let description = $state(start?.description ?? '');
	let servings = $state(start?.servings ?? 2);
	let prep = $state<number | null>(start?.prep_minutes ?? null);
	let cook = $state<number | null>(start?.cook_minutes ?? null);
	let tags = $state(start?.tags.join(', ') ?? '');
	let ingredients = $state(start?.ingredients.join('\n') ?? '');
	let steps = $state(start?.steps.join('\n\n') ?? '');
	let sourceUrl = $state(start?.source_url ?? '');
	let imagePath = $state<string | null>(start?.image_path ?? null);
	let extraNotes = $state(imported?.extraNotes ?? '');

	let uploading = $state(false);
	let saving = $state(false);
	const uploadedThisSession: string[] = [];

	async function pickPhoto(e: Event) {
		const file = (e.currentTarget as HTMLInputElement).files?.[0];
		if (!file) return;
		uploading = true;
		const path = await attempt(() => uploadImage(file));
		uploading = false;
		if (path) {
			uploadedThisSession.push(path);
			imagePath = path;
		}
	}

	function lines(text: string) {
		return text
			.split('\n')
			.map((l) => l.trim())
			.filter(Boolean);
	}

	async function save(e: SubmitEvent) {
		e.preventDefault();
		if (!title.trim()) return notify('Give it a name first', true);
		saving = true;
		const draft: RecipeDraft = {
			title: title.trim(),
			description: description.trim(),
			servings: Math.max(1, Math.round(servings || 1)),
			prep_minutes: prep || null,
			cook_minutes: cook || null,
			tags: [
				...new Set(
					tags
						.split(',')
						.map((t) => t.trim().toLowerCase())
						.filter(Boolean)
				)
			],
			ingredients: lines(ingredients),
			// steps are separated by blank lines, so one step can span several lines
			steps: steps
				.split(/\n\s*\n/)
				.map((s) => s.trim())
				.filter(Boolean),
			image_path: imagePath,
			source_url: sourceUrl.trim() || null,
			favorite: existing?.favorite ?? false
		};
		const saved = await attempt(() => saveRecipe(id, draft));
		if (saved) {
			if (extraNotes.trim()) await attempt(() => addNote(saved.id, extraNotes.trim()));
			// clean up photos that were replaced
			const stale = [...uploadedThisSession, existing?.image_path].filter(
				(p) => p && p !== saved.image_path
			);
			for (const p of stale) void deleteImage(p).catch(() => {});
			sessionStorage.removeItem('alc:import');
			notify('Saved');
			await goto(resolve(`/recipe?id=${saved.id}`), { replaceState: true });
		}
		saving = false;
	}

	async function remove() {
		if (!existing || !confirm(`Delete "${existing.title}"? This can't be undone.`)) return;
		const ok = await attempt(() => deleteRecipe(existing), 'Deleted');
		if (ok !== undefined) await goto(resolve('/'), { replaceState: true });
	}

	function cancel() {
		for (const p of uploadedThisSession) void deleteImage(p).catch(() => {});
		history.back();
	}
</script>

<main class="page">
	<header class="topbar">
		<button class="icon-btn" onclick={cancel} aria-label="Cancel"><Icon name="x" /></button>
		<h2>{existing ? 'Edit recipe' : 'New recipe'}</h2>
		<span class="spacer"></span>
		<button class="btn" form="recipe-form" disabled={saving || uploading}>
			{saving ? 'Saving…' : 'Save'}
		</button>
	</header>

	{#if imported}
		<p class="card notice">
			Imported from your note. Check that the ingredients and steps ended up in the right boxes,
			then save.
		</p>
	{/if}

	<form id="recipe-form" onsubmit={save}>
		<label
			class="photo"
			style:background-image={imagePath ? `url("${imageUrl(imagePath)}")` : null}
		>
			<input type="file" accept="image/*" onchange={pickPhoto} class="sr-only" />
			{#if uploading}
				<span class="photo-label">Uploading…</span>
			{:else}
				<span class="photo-label">
					<Icon name="camera" size={20} />
					{imagePath ? 'Change photo' : 'Add a photo'}
				</span>
			{/if}
		</label>
		{#if imagePath}
			<button type="button" class="btn ghost remove-photo" onclick={() => (imagePath = null)}>
				Remove photo
			</button>
		{/if}

		<div class="field">
			<label for="title">Name</label>
			<input id="title" bind:value={title} placeholder="Grandma's lasagne" required />
		</div>

		<div class="row">
			<div class="field">
				<label for="servings">Servings</label>
				<input id="servings" type="number" inputmode="numeric" min="1" bind:value={servings} />
			</div>
			<div class="field">
				<label for="prep">Prep (min)</label>
				<input id="prep" type="number" inputmode="numeric" min="0" bind:value={prep} />
			</div>
			<div class="field">
				<label for="cook">Cook (min)</label>
				<input id="cook" type="number" inputmode="numeric" min="0" bind:value={cook} />
			</div>
		</div>

		<div class="field">
			<label for="ingredients">Ingredients</label>
			<textarea
				id="ingredients"
				rows="9"
				bind:value={ingredients}
				placeholder={'One per line, amount first:\n200 g spaghetti\n2 cloves garlic\n1½ tbsp olive oil\nSauce:\n400 g tomatoes'}
			></textarea>
			<p class="help muted">
				Put the amount first so it can be scaled. A line ending in “:” becomes a heading.
			</p>
		</div>

		<div class="field">
			<label for="steps">Steps</label>
			<textarea
				id="steps"
				rows="10"
				bind:value={steps}
				placeholder={'Leave an empty line between steps.\n\nBoil the pasta in salted water.\n\nMeanwhile, fry the garlic…'}
			></textarea>
		</div>

		<div class="field">
			<label for="description">Description <span class="muted">(optional)</span></label>
			<textarea
				id="description"
				rows="2"
				bind:value={description}
				placeholder="Where it's from, what it goes with…"></textarea>
		</div>

		<div class="field">
			<label for="tags">Tags <span class="muted">(comma separated)</span></label>
			<input
				id="tags"
				bind:value={tags}
				placeholder="pasta, weeknight, vegetarian"
				autocapitalize="none"
			/>
		</div>

		<div class="field">
			<label for="source">Source link <span class="muted">(optional)</span></label>
			<input
				id="source"
				type="url"
				bind:value={sourceUrl}
				placeholder="https://…"
				autocapitalize="none"
			/>
		</div>

		{#if imported}
			<div class="field">
				<label for="extra">Notes from the original</label>
				<textarea id="extra" rows="3" bind:value={extraNotes}></textarea>
				<p class="help muted">Saved as a note on the recipe.</p>
			</div>
		{/if}

		<button class="btn block" disabled={saving || uploading}>
			{saving ? 'Saving…' : 'Save recipe'}
		</button>
	</form>

	{#if existing}
		<button class="btn danger block delete" onclick={remove}>
			<Icon name="trash" size={18} /> Delete recipe
		</button>
	{/if}
</main>

<style>
	.topbar h2 {
		font-size: 1.2rem;
	}
	.notice {
		padding: 0.8rem 1rem;
		background: var(--accent-soft);
		border-color: var(--accent);
		font-size: 0.92rem;
		margin: 0 0 1rem;
	}
	.photo {
		display: grid;
		place-items: center;
		aspect-ratio: 16 / 9;
		border-radius: var(--radius);
		border: 2px dashed var(--line);
		background: var(--sunk) center / cover;
		cursor: pointer;
		margin-bottom: 0.4rem;
	}
	.photo-label {
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
		padding: 0.5rem 0.9rem;
		border-radius: 999px;
		background: var(--surface);
		color: var(--ink);
		font-weight: 600;
	}
	.remove-photo {
		min-height: 32px;
		font-size: 0.85rem;
		margin-bottom: 0.4rem;
	}
	.help {
		font-size: 0.8rem;
		margin: 0.35rem 0 0;
	}
	label .muted {
		font-weight: 400;
	}
	.delete {
		margin-top: 1rem;
	}
</style>
