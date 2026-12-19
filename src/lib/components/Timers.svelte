<script lang="ts">
	import { resolve } from '$app/paths';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import {
		countdown,
		dismissRinging,
		remaining,
		ringing,
		runTimers,
		timers,
		type Timer
	} from '#lib/timers.svelte.ts';
	import Icon from './Icon.svelte';

	onMount(runTimers);

	const done = $derived(ringing());
	const running = $derived(
		timers.filter((t) => !t.done).sort((a, b) => remaining(a) - remaining(b))
	);
	const next = $derived(running[0]);
	const inCook = $derived(page.route.id === '/cook');

	const cookHref = (t: Timer) =>
		resolve(`/cook?id=${t.recipeId}&servings=${t.servings}&step=${t.step}`);

	function showStep(t: Timer) {
		dismissRinging();
		void goto(cookHref(t));
	}
</script>

{#if done.length}
	<div class="alarm" role="alertdialog" aria-labelledby="alarm-title">
		<div class="ring"><Icon name="bell" size={56} /></div>
		<h2 id="alarm-title">Zeit ist um!</h2>
		<ul>
			{#each done as t (t.id)}
				<li>
					<strong>{t.label}</strong>
					<span>Schritt {t.step} · {t.recipeTitle}</span>
				</li>
			{/each}
		</ul>
		<button class="btn big" onclick={dismissRinging}>Alarm aus</button>
		{#if !inCook || page.url.searchParams.get('id') !== done[0].recipeId}
			<button class="btn ghost" onclick={() => showStep(done[0])}>Zum Schritt</button>
		{/if}
	</div>
{/if}

{#if !inCook && next}
	<a class="pill" href={cookHref(next)} aria-label="Zurück zum Kochmodus">
		<Icon name="clock" size={18} />
		<span class="time">{countdown(remaining(next))}</span>
		{#if running.length > 1}<span class="more">+{running.length - 1}</span>{/if}
	</a>
{/if}

<style>
	.alarm {
		position: fixed;
		inset: 0;
		z-index: 60;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 1rem;
		padding: 2rem;
		text-align: center;
		/* fixed colours: white on terracotta reads well in light and dark mode */
		background: #c4532d;
		color: #fff;
		animation: flash 0.8s ease-in-out infinite alternate;
	}
	@keyframes flash {
		to {
			background: #8a3418;
		}
	}
	.ring {
		animation: wobble 0.5s ease-in-out infinite alternate;
	}
	@keyframes wobble {
		from {
			transform: rotate(-14deg);
		}
		to {
			transform: rotate(14deg);
		}
	}
	h2 {
		font-size: 2.4rem;
	}
	ul {
		list-style: none;
		padding: 0;
		margin: 0;
		display: grid;
		gap: 0.6rem;
	}
	li {
		display: flex;
		flex-direction: column;
	}
	li strong {
		font-size: 1.5rem;
	}
	.btn.big {
		margin-top: 1rem;
		min-width: 14rem;
		min-height: 60px;
		font-size: 1.2rem;
		background: #fff;
		color: #c4532d;
	}
	.btn.ghost {
		color: inherit;
	}
	.pill {
		position: fixed;
		right: 1rem;
		bottom: calc(var(--tabbar) + 0.8rem);
		z-index: 21;
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
		padding: 0.55rem 0.95rem;
		border-radius: 999px;
		background: var(--accent);
		color: var(--accent-ink);
		font-weight: 700;
		box-shadow: 0 6px 18px rgb(0 0 0 / 0.2);
	}
	.time {
		font-variant-numeric: tabular-nums;
	}
	.more {
		font-size: 0.8rem;
		opacity: 0.85;
	}
</style>
