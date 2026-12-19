<script lang="ts">
	import { tick } from 'svelte';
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
		if (isThisWeek) return 'Diese Woche';
		if (isoDay(start) === isoDay(addDays(weekStart(new Date()), 7))) return 'Nächste Woche';
		if (isoDay(start) === isoDay(addDays(weekStart(new Date()), -7))) return 'Letzte Woche';
		return `Woche ab ${start.toLocaleDateString('de-DE', { day: 'numeric', month: 'short' })}`;
	});

	/**
	 * Swiping between weeks is a native horizontal scroller with scroll snap: previous, current and
	 * next week side by side, so iOS's own direction lock decides between swipe and vertical scroll.
	 * Once it settles on a neighbour, `start` moves by a week and the scroller jumps back to the middle.
	 */
	const weeks = $derived([addDays(start, -7), start, addDays(start, 7)]);
	let scroller: HTMLElement;
	let height = $state<number>();

	const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
	const center = () => scroller.scrollTo({ left: scroller.clientWidth, behavior: 'instant' });

	async function settle() {
		const w = scroller.clientWidth;
		const i = Math.round(scroller.scrollLeft / w);
		if (i === 1 || Math.abs(scroller.scrollLeft - i * w) > 2) return;
		start = addDays(start, i === 0 ? -7 : 7);
		await tick();
		center();
	}

	function swipeable(node: HTMLElement) {
		center();
		let timer: ReturnType<typeof setTimeout>;
		// scrollend where available; otherwise wait for scroll events to go quiet
		const native = 'onscrollend' in window;
		const onScroll = () => {
			clearTimeout(timer);
			timer = setTimeout(settle, 150);
		};
		const onResize = () => center();
		node.addEventListener(native ? 'scrollend' : 'scroll', native ? settle : onScroll);
		window.addEventListener('resize', onResize);
		return () => {
			clearTimeout(timer);
			node.removeEventListener(native ? 'scrollend' : 'scroll', native ? settle : onScroll);
			window.removeEventListener('resize', onResize);
		};
	}

	/** The scroller takes the current week's height, so a longer neighbour leaves no gap below. */
	function measure(node: HTMLElement) {
		const ro = new ResizeObserver(() => (height = node.offsetHeight));
		ro.observe(node);
		return () => ro.disconnect();
	}

	function shiftWeek(dir: 1 | -1) {
		if (reducedMotion()) {
			start = addDays(start, 7 * dir);
			return;
		}
		const w = scroller.clientWidth;
		const i = Math.min(2, Math.max(0, Math.round(scroller.scrollLeft / w) + dir));
		scroller.scrollTo({ left: i * w, behavior: 'smooth' });
	}

	const backToThisWeek = () => (start = weekStart(new Date()));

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
			`Zutaten für ${entries.length} ${entries.length === 1 ? 'Gericht' : 'Gerichte'} hinzugefügt`
		);
	}
</script>

<main class="page">
	<header class="topbar">
		<button class="icon-btn" onclick={() => shiftWeek(-1)} aria-label="Vorherige Woche">
			<Icon name="back" />
		</button>
		<h1 class="week">{weekTitle}</h1>
		<button class="icon-btn" onclick={() => shiftWeek(1)} aria-label="Nächste Woche">
			<Icon name="next" />
		</button>
	</header>

	{#if !isThisWeek}
		<button class="btn ghost today" onclick={backToThisWeek}> Zurück zu dieser Woche </button>
	{/if}

	<div
		class="weeks"
		bind:this={scroller}
		{@attach swipeable}
		style:height={height ? `${height}px` : null}
	>
		{#each weeks as week, i (isoDay(week))}
			<section class="week-panel" inert={i !== 1} {@attach i === 1 && measure}>
				<ol class="days">
					{#each weekDays(week) as day (day)}
						{const entries = $derived(entriesFor(day))}
						<li class={{ today: day === today, past: day < today }}>
							<div class="day-head">
								<h2>
									{dayLabel(day, 'short')}{#if day === today}<span class="badge">heute</span>{/if}
								</h2>
								<button class="btn ghost add" onclick={() => openPicker(day)}>
									<Icon name="plus" size={18} /> Hinzufügen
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
												aria-label="Weniger Portionen"
											>
												<Icon name="minus" size={14} />
											</button>
											<span class="servings" title="Portionen">
												<Icon name="users" size={14} />
												{entry.servings}
											</span>
											<button
												class="mini"
												onclick={() => changeServings(entry, 1)}
												aria-label="Mehr Portionen"
											>
												<Icon name="plus" size={14} />
											</button>
											<button
												class="mini"
												onclick={() => attempt(() => removeFromPlan(entry))}
												aria-label="Aus dem Plan entfernen"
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
			</section>
		{/each}
	</div>

	{#if weekEntries.length}
		<button class="btn block" onclick={shopWeek}>
			<Icon name="cart" size={20} />
			{isThisWeek ? 'Restliche Woche auf die Einkaufsliste' : 'Diese Woche auf die Einkaufsliste'}
		</button>
	{/if}
</main>

<Sheet bind:open={pickerOpen} title={pickerDay ? `${dayLabel(pickerDay)}: Was gibt’s?` : ''}>
	<input type="search" placeholder="Rezepte suchen" bind:value={query} />
	<ul class="choices">
		{#each choices as r (r.id)}
			<li>
				<button onclick={() => pick(r.id)}>
					{r.title}{#if r.favorite}<span class="fav">♥</span>{/if}
				</button>
			</li>
		{:else}
			<li class="muted" style="padding: 1rem 0">Keine Rezepte gefunden.</li>
		{/each}
	</ul>
</Sheet>

<style>
	.weeks {
		display: flex;
		align-items: flex-start;
		overflow-x: auto;
		overflow-y: hidden;
		scroll-snap-type: x mandatory;
		overscroll-behavior-x: contain;
		scrollbar-width: none;
		/* bleed to the screen edges so the neighbouring week slides in from there */
		margin-inline: -1.1rem;
	}
	.weeks::-webkit-scrollbar {
		display: none;
	}
	.week-panel {
		flex: 0 0 100%;
		box-sizing: border-box;
		padding-inline: 1.1rem;
		scroll-snap-align: start;
		scroll-snap-stop: always;
	}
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
