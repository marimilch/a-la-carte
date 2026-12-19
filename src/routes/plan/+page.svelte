<script lang="ts">
	import { resolve } from '$app/paths';
	import { addDays, dayLabel, isoDay, weekDays, weekStart } from '#lib/dates.ts';
	import { addRecipesToList } from '#lib/shopping.ts';
	import {
		addToPlan,
		app,
		recipeById,
		removeFromPlan,
		updatePlanServings
	} from '#lib/store.svelte.ts';
	import { imageUrl } from '#lib/supabase.ts';
	import { attempt } from '#lib/toast.svelte.ts';
	import type { PlanEntry } from '#lib/types.ts';
	import Icon from '#lib/components/Icon.svelte';
	import Sheet from '#lib/components/Sheet.svelte';

	let start = $state(weekStart(new Date()));
	const days = $derived(weekDays(start));
	const today = isoDay(new Date());
	const entriesFor = (day: string) =>
		app.plan.filter((p) => p.day === day).sort((a, b) => a.created_at.localeCompare(b.created_at));
	const weekEntries = $derived(app.plan.filter((p) => days.includes(p.day)));

	const isThisWeek = $derived(isoDay(start) === isoDay(weekStart(new Date())));
	const weekTitle = $derived.by(() => {
		if (isThisWeek) return 'This week';
		if (isoDay(start) === isoDay(addDays(weekStart(new Date()), 7))) return 'Next week';
		if (isoDay(start) === isoDay(addDays(weekStart(new Date()), -7))) return 'Last week';
		return `Week of ${start.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`;
	});

	let pickerDay = $state<string | null>(null);
	let pickerOpen = $state(false);
	let query = $state('');
	const choices = $derived(
		app.recipes.filter((r) => r.title.toLowerCase().includes(query.toLowerCase().trim()))
	);

	function openPicker(day: string) {
		pickerDay = day;
		query = '';
		pickerOpen = true;
	}

	async function pick(recipeId: string) {
		const recipe = recipeById(recipeId);
		if (!recipe || !pickerDay) return;
		pickerOpen = false;
		await attempt(() => addToPlan(pickerDay!, recipe));
	}

	function changeServings(entry: PlanEntry, delta: number) {
		const next = Math.max(1, entry.servings + delta);
		if (next !== entry.servings) void attempt(() => updatePlanServings(entry, next));
	}

	async function shopWeek() {
		const entries = weekEntries
			.filter((e) => e.day >= today || !isThisWeek)
			.map((e) => ({ recipe: recipeById(e.recipe_id)!, servings: e.servings }))
			.filter((e) => e.recipe);
		if (!entries.length) return;
		await attempt(
			() => addRecipesToList(entries),
			`Ingredients for ${entries.length} meal${entries.length === 1 ? '' : 's'} added`
		);
	}
</script>

<main class="page">
	<header class="topbar">
		<button
			class="icon-btn"
			onclick={() => (start = addDays(start, -7))}
			aria-label="Previous week"
		>
			<Icon name="back" />
		</button>
		<h1 class="week">{weekTitle}</h1>
		<button class="icon-btn" onclick={() => (start = addDays(start, 7))} aria-label="Next week">
			<Icon name="next" />
		</button>
	</header>

	{#if !isThisWeek}
		<button class="btn ghost today" onclick={() => (start = weekStart(new Date()))}>
			Back to this week
		</button>
	{/if}

	<ol class="days">
		{#each days as day (day)}
			{const entries = $derived(entriesFor(day))}
			<li class={{ today: day === today, past: day < today }}>
				<div class="day-head">
					<h2>
						{dayLabel(day, 'short')}{#if day === today}<span class="badge">today</span>{/if}
					</h2>
					<button class="btn ghost add" onclick={() => openPicker(day)}>
						<Icon name="plus" size={18} /> Add
					</button>
				</div>
				{#each entries as entry (entry.id)}
					{const r = $derived(recipeById(entry.recipe_id))}
					{#if r}
						{const img = $derived(imageUrl(r.image_path))}
						<div class="meal card">
							<a class="meal-link" href={resolve(`/recipe?id=${r.id}`)}>
								<span class="thumb" style:background-image={img ? `url("${img}")` : null}>
									{#if !img}{r.title[0]}{/if}
								</span>
								<span class="meal-title">{r.title}</span>
							</a>
							<div class="meal-tools">
								<button
									class="mini"
									onclick={() => changeServings(entry, -1)}
									aria-label="Fewer servings"
								>
									<Icon name="minus" size={14} />
								</button>
								<span class="servings" title="servings">
									<Icon name="users" size={14} />
									{entry.servings}
								</span>
								<button
									class="mini"
									onclick={() => changeServings(entry, 1)}
									aria-label="More servings"
								>
									<Icon name="plus" size={14} />
								</button>
								<button
									class="mini"
									onclick={() => attempt(() => removeFromPlan(entry))}
									aria-label="Remove from plan"
								>
									<Icon name="x" size={14} />
								</button>
							</div>
						</div>
					{/if}
				{/each}
			</li>
		{/each}
	</ol>

	{#if weekEntries.length}
		<button class="btn block" onclick={shopWeek}>
			<Icon name="cart" size={20} />
			{isThisWeek ? 'Add the rest of the week to shopping' : 'Add this week to shopping'}
		</button>
	{/if}
</main>

<Sheet
	bind:open={pickerOpen}
	title={pickerDay ? `What's for ${dayLabel(pickerDay).toLowerCase()}?` : ''}
>
	<input type="search" placeholder="Search recipes" bind:value={query} />
	<ul class="choices">
		{#each choices as r (r.id)}
			<li>
				<button onclick={() => pick(r.id)}>
					{r.title}{#if r.favorite}<span class="fav">♥</span>{/if}
				</button>
			</li>
		{:else}
			<li class="muted" style="padding: 1rem 0">No recipes found.</li>
		{/each}
	</ul>
</Sheet>

<style>
	.week {
		flex: 1;
		text-align: center;
		font-size: 1.6rem;
	}
	.today.btn {
		display: block;
		margin: -0.6rem auto 0.4rem;
		min-height: 36px;
	}
	.days {
		list-style: none;
		padding: 0;
		margin: 0 0 1.5rem;
	}
	.days > li {
		padding: 0.6rem 0 0.8rem;
		border-bottom: 1px solid var(--line);
	}
	.days > li.past {
		opacity: 0.55;
	}
	.day-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}
	.day-head h2 {
		font-size: 1.1rem;
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}
	li.today h2 {
		color: var(--accent);
	}
	.badge {
		font-family: var(--sans);
		font-size: 0.7rem;
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 0.05em;
		padding: 0.15rem 0.5rem;
		border-radius: 999px;
		background: var(--accent);
		color: var(--accent-ink);
	}
	.add {
		min-height: 36px;
	}
	.meal {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		padding: 0.45rem 0.5rem;
		margin-top: 0.4rem;
	}
	.meal-link {
		flex: 1;
		min-width: 0;
		display: flex;
		align-items: center;
		gap: 0.7rem;
	}
	.thumb {
		flex: none;
		width: 44px;
		height: 44px;
		border-radius: 10px;
		background: var(--accent-soft) center / cover;
		display: grid;
		place-items: center;
		font-family: var(--serif);
		color: var(--accent);
		font-size: 1.2rem;
	}
	.meal-title {
		font-weight: 600;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.meal-tools {
		display: flex;
		align-items: center;
		gap: 0.2rem;
		flex: none;
	}
	.mini {
		display: grid;
		place-items: center;
		width: 30px;
		height: 30px;
		border: 0;
		border-radius: 999px;
		background: var(--sunk);
		color: var(--ink);
		cursor: pointer;
	}
	.servings {
		display: inline-flex;
		align-items: center;
		gap: 0.2rem;
		min-width: 2.4rem;
		justify-content: center;
		font-size: 0.9rem;
		font-weight: 600;
	}
	.choices {
		list-style: none;
		padding: 0;
		margin: 0.6rem 0 0;
		max-height: 50dvh;
		overflow-y: auto;
	}
	.choices button {
		width: 100%;
		text-align: left;
		border: 0;
		border-bottom: 1px solid var(--line);
		background: none;
		padding: 0.85rem 0.2rem;
		cursor: pointer;
		display: flex;
		justify-content: space-between;
	}
	.fav {
		color: var(--accent);
	}
</style>
