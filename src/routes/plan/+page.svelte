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

	// Swiping between weeks: the pane follows the finger, then slides out and the new week slides in.
	const SLIDE_MS = 240;
	let pane: HTMLElement;
	let dx = $state(0);
	let sliding = $state(false);
	let busy = false;
	let swallowClick = false;
	let drag: {
		id: number;
		x: number;
		y: number;
		horizontal: boolean | null;
		samples: { x: number; t: number }[];
	} | null = null;

	const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
	const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

	async function slideTo(x: number) {
		sliding = true;
		dx = x;
		await wait(SLIDE_MS);
		sliding = false;
	}

	/** Slides the current week out towards -dir and the target week in. dir 1 = later, -1 = earlier. */
	async function changeWeek(dir: 1 | -1, target: Date) {
		if (busy) return;
		if (reducedMotion()) {
			dx = 0;
			start = target;
			return;
		}
		busy = true;
		const width = pane.clientWidth;
		await slideTo(-dir * width);
		start = target;
		dx = dir * width;
		await tick();
		void pane.offsetWidth; // commit the off-screen position before animating back in
		await slideTo(0);
		busy = false;
	}

	const shiftWeek = (dir: 1 | -1) => changeWeek(dir, addDays(start, 7 * dir));

	function backToThisWeek() {
		const target = weekStart(new Date());
		void changeWeek(target < start ? -1 : 1, target);
	}

	/**
	 * Touch events rather than pointer events: the direction is decided on the first moves, and
	 * a horizontal gesture cancels scrolling itself, before iOS can claim it as a vertical scroll.
	 */
	function swipeable(node: HTMLElement) {
		const find = (list: TouchList) =>
			drag ? Array.from(list).find((t) => t.identifier === drag!.id) : undefined;

		const onStart = (e: TouchEvent) => {
			swallowClick = false;
			if (busy || e.touches.length !== 1) {
				if (drag?.horizontal) void slideTo(0);
				drag = null;
				return;
			}
			const t = e.touches[0];
			drag = {
				id: t.identifier,
				x: t.clientX,
				y: t.clientY,
				horizontal: null,
				samples: [{ x: t.clientX, t: e.timeStamp }]
			};
		};

		const onMove = (e: TouchEvent) => {
			const t = find(e.changedTouches);
			if (!drag || !t) return;
			const mx = t.clientX - drag.x;
			const my = t.clientY - drag.y;
			if (drag.horizontal === null) {
				if (Math.hypot(mx, my) < 5) return;
				// up to 45° counts as a swipe; if iOS already scrolls, leave it alone
				drag.horizontal = Math.abs(mx) >= Math.abs(my) && e.cancelable;
				if (!drag.horizontal) {
					drag = null;
					return;
				}
			}
			e.preventDefault();
			drag.samples.push({ x: t.clientX, t: e.timeStamp });
			while (drag.samples.length > 2 && e.timeStamp - drag.samples[0].t > 100) drag.samples.shift();
			dx = mx;
		};

		const onEnd = (e: TouchEvent) => {
			if (!drag || !find(e.changedTouches)) return;
			const { horizontal, samples } = drag;
			drag = null;
			if (!horizontal) return;
			swallowClick = true;
			const first = samples[0];
			const last = samples[samples.length - 1];
			const v = last.t > first.t ? (last.x - first.x) / (last.t - first.t) : 0;
			const far = Math.abs(dx) > pane.clientWidth * 0.2;
			const fast = Math.abs(v) > 0.3 && Math.sign(v) === Math.sign(dx) && Math.abs(dx) > 20;
			if (e.type === 'touchend' && (far || fast)) void shiftWeek(dx < 0 ? 1 : -1);
			else void slideTo(0);
		};

		node.addEventListener('touchstart', onStart, { passive: true });
		node.addEventListener('touchmove', onMove, { passive: false });
		node.addEventListener('touchend', onEnd);
		node.addEventListener('touchcancel', onEnd);
		return () => {
			node.removeEventListener('touchstart', onStart);
			node.removeEventListener('touchmove', onMove);
			node.removeEventListener('touchend', onEnd);
			node.removeEventListener('touchcancel', onEnd);
		};
	}

	function onClickCapture(e: MouseEvent) {
		if (!swallowClick) return;
		swallowClick = false;
		e.preventDefault();
		e.stopPropagation();
	}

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

<main class="page swipe-area" {@attach swipeable} onclickcapture={onClickCapture}>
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
		class="pane"
		bind:this={pane}
		style:transform={dx ? `translateX(${dx}px)` : null}
		style:transition={sliding ? `transform ${SLIDE_MS}ms cubic-bezier(0.2, 0.8, 0.2, 1)` : null}
	>
		<ol class="days">
			{#each days as day (day)}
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

		{#if weekEntries.length}
			<button class="btn block" onclick={shopWeek}>
				<Icon name="cart" size={20} />
				{isThisWeek ? 'Restliche Woche auf die Einkaufsliste' : 'Diese Woche auf die Einkaufsliste'}
			</button>
		{/if}
	</div>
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
	.swipe-area {
		min-height: 100dvh;
		overflow-x: clip;
	}
	.pane {
		will-change: transform;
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
