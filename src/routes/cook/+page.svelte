<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import { headingText, isHeading, scaleIngredient, splitIngredient } from '#lib/ingredients.ts';
	import { recipeById } from '#lib/store.svelte.ts';
	import Icon from '#lib/components/Icon.svelte';
	import { findDurations } from '#lib/durations.ts';
	import {
		addMinute,
		countdown,
		pauseTimer,
		remaining,
		resumeTimer,
		startTimer,
		stopTimer,
		timers,
		type Timer
	} from '#lib/timers.svelte.ts';

	const recipe = recipeById(page.url.searchParams.get('id'));
	const servings = Number(page.url.searchParams.get('servings')) || recipe?.servings || 1;
	const factor = recipe ? servings / recipe.servings : 1;
	const steps = recipe?.steps.filter((s) => s.trim()) ?? [];
	const ingredients = (recipe?.ingredients ?? []).filter((l) => l.trim());

	// step 0 = "get everything ready", then the real steps, then "done"
	// a running timer can link straight back to its step
	const startStep = Number(page.url.searchParams.get('step'));
	let index = $state(startStep > 0 && startStep <= steps.length ? startStep : 0);
	let gathered = $state<boolean[]>(ingredients.map(() => false));
	let showIngredients = $state(false);
	let awake = $state(false);

	/** Ingredients whose name shows up in a step's text, so you don't have to scroll back. */
	function mentioned(step: string) {
		const text = step.toLowerCase();
		return ingredients.filter((line) => {
			if (isHeading(line)) return false;
			const words = splitIngredient(line)
				.name.toLowerCase()
				.split(/[\s,()]+/)
				.filter((w) => w.length > 3);
			return words.some((w) => text.includes(w.replace(/(en|es|n|s|e)$/, '')));
		});
	}

	const timerId = (step: number, n: number) => `${recipe?.id}:${step}:${n}`;
	const timerFor = (step: number, n: number) => timers.find((t) => t.id === timerId(step, n));
	/** Timers of this recipe on other steps, shown at the top so you can jump back. */
	const elsewhere = $derived(
		timers
			.filter((t) => t.recipeId === recipe?.id && t.step !== index)
			.sort((a, b) => remaining(a) - remaining(b))
	);

	function start(n: number, seconds: number, label: string) {
		if (!recipe) return;
		startTimer(
			{
				id: timerId(index, n),
				recipeId: recipe.id,
				recipeTitle: recipe.title,
				servings,
				step: index,
				label
			},
			seconds
		);
	}

	function jumpTo(t: Timer) {
		showIngredients = false;
		index = t.step;
	}

	// Keep the screen on while cooking.
	let lock: WakeLockSentinel | null = null;
	async function keepAwake() {
		try {
			lock = await navigator.wakeLock?.request('screen');
			awake = !!lock;
			lock?.addEventListener('release', () => (awake = false));
		} catch {
			awake = false;
		}
	}
	onMount(() => {
		void keepAwake();
		const again = () => document.visibilityState === 'visible' && keepAwake();
		document.addEventListener('visibilitychange', again);
		return () => {
			document.removeEventListener('visibilitychange', again);
			void lock?.release();
		};
	});

	const go = (d: number) => (index = Math.min(steps.length + 1, Math.max(0, index + d)));

	// swipe left/right to move between steps
	let startX = 0;
	function touchStart(e: TouchEvent) {
		startX = e.touches[0].clientX;
	}
	function touchEnd(e: TouchEvent) {
		const dx = e.changedTouches[0].clientX - startX;
		if (Math.abs(dx) > 60) go(dx < 0 ? 1 : -1);
	}
</script>

<svelte:window
	onkeydown={(e) => (e.key === 'ArrowRight' ? go(1) : e.key === 'ArrowLeft' ? go(-1) : null)}
/>

{#if !recipe}
	<main class="page empty">
		<a class="btn secondary" href={resolve('/')}>Zurück zu den Rezepten</a>
	</main>
{:else}
	<div class="cook" ontouchstart={touchStart} ontouchend={touchEnd} role="presentation">
		<header>
			<a
				class="icon-btn"
				href={resolve(`/recipe?id=${recipe.id}`)}
				aria-label="Kochmodus schließen"
			>
				<Icon name="x" />
			</a>
			<div class="title">
				<strong>{recipe.title}</strong>
				<span class="muted">
					{servings}
					{servings === 1 ? 'Portion' : 'Portionen'}{awake ? ' · Display bleibt an' : ''}
				</span>
			</div>
			<button
				class={['icon-btn', { on: showIngredients }]}
				onclick={() => (showIngredients = !showIngredients)}
				aria-label="Zutaten anzeigen"
			>
				<Icon name="book" />
			</button>
		</header>

		<div class="progress"><div style:width="{(index / (steps.length + 1)) * 100}%"></div></div>

		{#if elsewhere.length}
			<div class="running">
				{#each elsewhere as t (t.id)}
					<button class={['chip', { paused: !t.endsAt }]} onclick={() => jumpTo(t)}>
						<Icon name="clock" size={15} />
						Schritt {t.step} · {countdown(remaining(t))}
					</button>
				{/each}
			</div>
		{/if}

		<main class={{ centered: !showIngredients && index > 0 && index <= steps.length }}>
			{#if showIngredients || index === 0}
				<h2>{index === 0 ? 'Alles bereitlegen' : 'Zutaten'}</h2>
				<ul class="gather">
					{#each ingredients as line, i (i)}
						{#if isHeading(line)}
							<li class="heading">{headingText(line)}</li>
						{:else}
							<li>
								<button class={{ done: gathered[i] }} onclick={() => (gathered[i] = !gathered[i])}>
									<span class="box">
										{#if gathered[i]}<Icon name="check" size={18} />{/if}
									</span>
									{scaleIngredient(line, factor)}
								</button>
							</li>
						{/if}
					{/each}
				</ul>
			{:else if index <= steps.length}
				<div class="step-wrap">
					<p class="step-no">Schritt {index} von {steps.length}</p>
					<p class="step">{steps[index - 1]}</p>
					{const durations = $derived(findDurations(steps[index - 1]))}
					{#if durations.length}
						<div class="timers">
							{#each durations as d, n (n)}
								{const t = $derived(timerFor(index, n))}
								{#if t}
									<div class={['timer', { paused: !t.endsAt }]}>
										<span class="clock">{countdown(remaining(t))}</span>
										<div class="controls">
											<button
												class="icon-btn"
												onclick={() => (t.endsAt ? pauseTimer(t) : resumeTimer(t))}
												aria-label={t.endsAt ? 'Timer pausieren' : 'Timer fortsetzen'}
											>
												<Icon name={t.endsAt ? 'pause' : 'play'} />
											</button>
											<button class="btn secondary" onclick={() => addMinute(t)}>+1 Min</button>
											<button
												class="icon-btn"
												onclick={() => stopTimer(t.id)}
												aria-label="Timer abbrechen"
											>
												<Icon name="x" />
											</button>
										</div>
									</div>
								{:else}
									<button class="btn start" onclick={() => start(n, d.seconds, d.label)}>
										<Icon name="clock" /> Timer {d.label}
									</button>
								{/if}
							{/each}
						</div>
					{/if}
					{const uses = $derived(mentioned(steps[index - 1]))}
					{#if uses.length}
						<div class="uses">
							{#each uses as line (line)}<span class="chip">
									{scaleIngredient(line, factor)}
								</span>{/each}
						</div>
					{/if}
				</div>
			{:else}
				<div class="done-screen">
					<p class="big">🍽️</p>
					<h2>Guten Appetit!</h2>
					<p class="muted">Etwas, das ihr euch fürs nächste Mal merken wollt?</p>
					<a class="btn" href={resolve(`/recipe?id=${recipe.id}`)}>Notiz hinzufügen</a>
				</div>
			{/if}
		</main>

		<footer>
			<button class="btn secondary" onclick={() => go(-1)} disabled={index === 0}>
				<Icon name="back" /> Zurück
			</button>
			{#if index <= steps.length}
				<button
					class="btn"
					onclick={() => {
						showIngredients = false;
						go(1);
					}}
				>
					{index === 0 ? 'Los geht’s' : index === steps.length ? 'Fertig' : 'Weiter'}
					<Icon name="next" />
				</button>
			{/if}
		</footer>
	</div>
{/if}

<style>
	.cook {
		min-height: 100dvh;
		display: flex;
		flex-direction: column;
		padding: calc(env(safe-area-inset-top) + 0.6rem) 1.2rem
			calc(env(safe-area-inset-bottom) + 0.8rem);
		background: var(--bg);
		position: relative;
		z-index: 25; /* covers the tab bar */
	}
	header {
		display: flex;
		align-items: center;
		gap: 0.8rem;
	}
	.title {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
	}
	.title strong {
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.title .muted {
		font-size: 0.8rem;
	}
	.icon-btn.on {
		background: var(--accent-soft);
		color: var(--accent);
	}
	.progress {
		height: 4px;
		border-radius: 2px;
		background: var(--sunk);
		margin: 0.9rem 0 0;
		overflow: hidden;
	}
	.progress div {
		height: 100%;
		background: var(--accent);
		transition: width 0.25s;
	}
	main {
		flex: 1;
		overflow-y: auto;
		padding: 1.6rem 0;
	}
	/* margin: auto centers vertically but still scrolls from the top when a step is long */
	main.centered {
		display: flex;
		flex-direction: column;
	}
	.step-wrap {
		margin: auto 0;
		text-align: center;
	}
	.step-no {
		color: var(--accent);
		font-weight: 700;
		margin: 0 0 0.8rem;
	}
	.step {
		font-family: var(--serif);
		font-size: clamp(1.8rem, 7.5vw, 2.8rem);
		line-height: 1.3;
		margin: 0;
		white-space: pre-line;
		text-wrap: balance;
	}
	.running {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
		margin-top: 0.8rem;
	}
	.running .chip {
		gap: 0.35rem;
		background: var(--accent);
		color: var(--accent-ink);
		font-variant-numeric: tabular-nums;
	}
	.running .chip.paused {
		background: var(--sunk);
		color: var(--ink);
	}
	.timers {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.8rem;
		margin-top: 1.8rem;
	}
	.btn.start {
		font-size: 1.1rem;
		min-height: 52px;
		padding-inline: 1.4rem;
	}
	.timer {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.5rem;
	}
	.clock {
		font-size: 3.2rem;
		font-weight: 700;
		line-height: 1;
		font-variant-numeric: tabular-nums;
		color: var(--accent);
	}
	.timer.paused .clock {
		color: var(--muted);
	}
	.controls {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}
	.uses {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 0.4rem;
		margin-top: 1.5rem;
	}
	.uses .chip {
		cursor: default;
		font-size: 0.95rem;
		white-space: normal;
	}
	.gather {
		list-style: none;
		padding: 0;
		margin: 1rem 0 0;
	}
	.gather .heading {
		font-family: var(--serif);
		font-weight: 600;
		color: var(--accent);
		margin: 1rem 0 0.3rem;
	}
	.gather button {
		display: flex;
		align-items: center;
		gap: 0.8rem;
		width: 100%;
		text-align: left;
		border: 0;
		background: none;
		padding: 0.6rem 0;
		font-size: 1.2rem;
		cursor: pointer;
	}
	.gather button.done {
		color: var(--muted);
		text-decoration: line-through;
	}
	.box {
		flex: none;
		display: grid;
		place-items: center;
		width: 28px;
		height: 28px;
		border-radius: 8px;
		border: 2px solid var(--line);
		color: var(--accent-ink);
	}
	.done .box {
		background: var(--herb);
		border-color: var(--herb);
	}
	.done-screen {
		text-align: center;
		padding-top: 3rem;
	}
	.big {
		font-size: 4rem;
		margin: 0;
	}
	footer {
		display: flex;
		gap: 0.6rem;
	}
	footer .btn {
		flex: 1;
		min-height: 56px;
		font-size: 1.05rem;
	}
</style>
