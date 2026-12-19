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
				(RecipeDraft & { extraNotes: string; cover_url?: string | null; via?: 'tiktok' }) | null)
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
	// TikTok thumbnail: shown straight from TikTok, only uploaded when the recipe is saved
	let pendingCover = $state<string | null>(imported?.cover_url ?? null);
	const photoUrl = $derived(imagePath ? imageUrl(imagePath) : pendingCover);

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
			pendingCover = null;
		}
	}

	async function uploadCover(url: string): Promise<string | null> {
		try {
			const res = await fetch(url);
			if (!res.ok) throw new Error(String(res.status));
			const blob = await res.blob();
			const path = await uploadImage(new File([blob], 'cover', { type: blob.type }));
			uploadedThisSession.push(path);
			return path;
		} catch {
			notify('Das TikTok-Bild ließ sich nicht übernehmen', true);
			return null;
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
		if (!title.trim()) return notify('Bitte zuerst einen Namen eingeben', true);
		saving = true;
		if (!imagePath && pendingCover) {
			imagePath = await uploadCover(pendingCover);
			pendingCover = null;
		}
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
			notify('Gespeichert');
			await goto(resolve(`/recipe?id=${saved.id}`), { replaceState: true });
		}
		saving = false;
	}

	async function remove() {
		if (
			!existing ||
			!confirm(`„${existing.title}“ löschen? Das lässt sich nicht rückgängig machen.`)
		)
			return;
		const ok = await attempt(() => deleteRecipe(existing), 'Gelöscht');
		if (ok !== undefined) await goto(resolve('/'), { replaceState: true });
	}

	function cancel() {
		for (const p of uploadedThisSession) void deleteImage(p).catch(() => {});
		history.back();
	}
</script>

<main class="page">
	<header class="topbar">
		<button class="icon-btn" onclick={cancel} aria-label="Abbrechen"><Icon name="x" /></button>
		<h2>{existing ? 'Rezept bearbeiten' : 'Neues Rezept'}</h2>
		<span class="spacer"></span>
		<button class="btn" form="recipe-form" disabled={saving || uploading}>
			{saving ? 'Speichern …' : 'Speichern'}
		</button>
	</header>

	{#if imported}
		<p class="card notice">
			{imported.via === 'tiktok' ? 'Von TikTok' : 'Aus deiner Notiz'} importiert. Prüf kurz, ob Zutaten
			und Schritte im richtigen Feld gelandet sind, und speichere dann.
		</p>
	{/if}

	<form id="recipe-form" onsubmit={save}>
		<label class="photo" style:background-image={photoUrl ? `url("${photoUrl}")` : null}>
			<input type="file" accept="image/*" onchange={pickPhoto} class="sr-only" />
			{#if uploading}
				<span class="photo-label">Wird hochgeladen …</span>
			{:else}
				<span class="photo-label">
					<Icon name="camera" size={20} />
					{photoUrl ? 'Foto ändern' : 'Foto hinzufügen'}
				</span>
			{/if}
		</label>
		{#if photoUrl}
			<button
				type="button"
				class="btn ghost remove-photo"
				onclick={() => {
					imagePath = null;
					pendingCover = null;
				}}
			>
				Foto entfernen
			</button>
		{/if}

		<div class="field">
			<label for="title">Name</label>
			<input id="title" bind:value={title} placeholder="Omas Lasagne" required />
		</div>

		<div class="row">
			<div class="field">
				<label for="servings">Portionen</label>
				<input id="servings" type="number" inputmode="numeric" min="1" bind:value={servings} />
			</div>
			<div class="field">
				<label for="prep">Vorb. (Min.)</label>
				<input id="prep" type="number" inputmode="numeric" min="0" bind:value={prep} />
			</div>
			<div class="field">
				<label for="cook">Kochen (Min.)</label>
				<input id="cook" type="number" inputmode="numeric" min="0" bind:value={cook} />
			</div>
		</div>

		<div class="field">
			<label for="ingredients">Zutaten</label>
			<textarea
				id="ingredients"
				rows="9"
				bind:value={ingredients}
				placeholder={'Eine pro Zeile, Menge zuerst:\n200 g Spaghetti\n2 Zehen Knoblauch\n1½ EL Olivenöl\nSoße:\n400 g Tomaten'}
			></textarea>
			<p class="help muted">
				Menge zuerst, damit sie umgerechnet werden kann. Eine Zeile mit „:“ am Ende wird zur
				Überschrift.
			</p>
		</div>

		<div class="field">
			<label for="steps">Zubereitung</label>
			<textarea
				id="steps"
				rows="10"
				bind:value={steps}
				placeholder={'Zwischen den Schritten eine Leerzeile lassen.\n\nNudeln in Salzwasser kochen.\n\nIn der Zwischenzeit den Knoblauch anbraten …'}
			></textarea>
		</div>

		<div class="field">
			<label for="description">Beschreibung <span class="muted">(optional)</span></label>
			<textarea
				id="description"
				rows="2"
				bind:value={description}
				placeholder="Woher es kommt, wozu es passt …"></textarea>
		</div>

		<div class="field">
			<label for="tags">Tags <span class="muted">(mit Komma getrennt)</span></label>
			<input
				id="tags"
				bind:value={tags}
				placeholder="pasta, schnell, vegetarisch"
				autocapitalize="none"
			/>
		</div>

		<div class="field">
			<label for="source">Link zur Quelle <span class="muted">(optional)</span></label>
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
				<label for="extra">Notizen aus dem Original</label>
				<textarea id="extra" rows="3" bind:value={extraNotes}></textarea>
				<p class="help muted">Wird als Notiz zum Rezept gespeichert.</p>
			</div>
		{/if}

		<button class="btn block" disabled={saving || uploading}>
			{saving ? 'Speichern …' : 'Rezept speichern'}
		</button>
	</form>

	{#if existing}
		<button class="btn danger block delete" onclick={remove}>
			<Icon name="trash" size={18} /> Rezept löschen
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
