<script lang="ts">
	import { parseIngredient } from '#lib/ingredients.ts';
	import {
		addShoppingItems,
		app,
		recipeById,
		removeShoppingItems,
		updateShoppingItem
	} from '#lib/store.svelte.ts';
	import { attempt } from '#lib/toast.svelte.ts';
	import type { ShoppingItem } from '#lib/types.ts';
	import Icon from '#lib/components/Icon.svelte';

	let text = $state('');
	const byName = (a: ShoppingItem, b: ShoppingItem) =>
		a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
	const todo = $derived(app.shopping.filter((i) => !i.checked).sort(byName));
	const done = $derived(app.shopping.filter((i) => i.checked).sort(byName));

	async function add(e: SubmitEvent) {
		e.preventDefault();
		const line = text.trim();
		if (!line) return;
		// "2 l milk" → amount "2 l", name "milk"
		const p = parseIngredient(line);
		let amount = '';
		let name = line;
		if (p.qty !== null) {
			const unit = p.rest.match(/^\s*(\S+)\s+(.+)$/);
			const looksLikeUnit = unit && unit[1].length <= 6 && /^[a-zäöü.]+$/i.test(unit[1]);
			const num = line.slice(0, line.length - p.rest.length).trim();
			amount = looksLikeUnit ? `${num} ${unit[1]}` : num;
			name = (looksLikeUnit ? unit[2] : p.rest).trim();
		}
		text = '';
		await attempt(() => addShoppingItems([{ name, amount, recipe_id: null }]));
	}

	const toggle = (item: ShoppingItem) =>
		attempt(() => updateShoppingItem(item, { checked: !item.checked }));
</script>

<main class="page">
	<header class="topbar">
		<h1>Einkaufsliste</h1>
	</header>

	<form class="add" onsubmit={add}>
		<input bind:value={text} placeholder="Etwas hinzufügen, z. B. 2 l Milch" enterkeyhint="done" />
		<button class="icon-btn" aria-label="Hinzufügen" disabled={!text.trim()}>
			<Icon name="plus" />
		</button>
	</form>

	{#if app.shopping.length === 0}
		<div class="empty">
			<p style="font-size: 3rem; margin: 0">🧺</p>
			<h2>Nichts zu kaufen</h2>
			<p>Hier eintragen oder bei einem Rezept auf <b>Einkaufen</b> tippen.</p>
		</div>
	{:else}
		<ul class="items card">
			{#each todo as item (item.id)}
				{const from = $derived(item.recipe_id ? recipeById(item.recipe_id) : null)}
				<li>
					<button class="item" onclick={() => toggle(item)}>
						<span class="box"></span>
						<span class="text">
							<span><b>{item.amount}</b> {item.name}</span>
							{#if from}<small class="muted">{from.title}</small>{/if}
						</span>
					</button>
					<button
						class="remove"
						onclick={() => attempt(() => removeShoppingItems([item.id]))}
						aria-label="{item.name} entfernen"
					>
						<Icon name="x" size={16} />
					</button>
				</li>
			{:else}
				<li class="all-done muted">Alles erledigt! 🎉</li>
			{/each}
		</ul>

		{#if done.length}
			<div class="done-head">
				<h2>Im Korb</h2>
				<button
					class="btn ghost"
					onclick={() => attempt(() => removeShoppingItems(done.map((i) => i.id)))}
				>
					Leeren
				</button>
			</div>
			<ul class="items card done">
				{#each done as item (item.id)}
					<li>
						<button class="item" onclick={() => toggle(item)}>
							<span class="box"><Icon name="check" size={16} /></span>
							<span class="text"><span>{item.amount} {item.name}</span></span>
						</button>
					</li>
				{/each}
			</ul>
		{/if}
	{/if}
</main>

<style>
	.add {
		display: flex;
		gap: 0.5rem;
		margin-bottom: 1rem;
	}
	.add .icon-btn {
		background: var(--accent);
		color: var(--accent-ink);
	}
	.add .icon-btn:disabled {
		opacity: 0.4;
	}
	.items {
		list-style: none;
		margin: 0;
		padding: 0 0.4rem;
	}
	.items li {
		display: flex;
		align-items: center;
		border-bottom: 1px solid var(--line);
	}
	.items li:last-child {
		border-bottom: 0;
	}
	.item {
		flex: 1;
		display: flex;
		align-items: center;
		gap: 0.8rem;
		padding: 0.75rem 0.5rem;
		border: 0;
		background: none;
		text-align: left;
		cursor: pointer;
		min-height: 52px;
	}
	.text {
		display: flex;
		flex-direction: column;
	}
	.text small {
		font-size: 0.78rem;
	}
	.box {
		flex: none;
		display: grid;
		place-items: center;
		width: 26px;
		height: 26px;
		border-radius: 999px;
		border: 2px solid var(--line);
		color: var(--accent-ink);
	}
	.done .box {
		background: var(--herb);
		border-color: var(--herb);
	}
	.done .text {
		color: var(--muted);
		text-decoration: line-through;
	}
	.remove {
		border: 0;
		background: none;
		color: var(--muted);
		width: 40px;
		height: 40px;
		display: grid;
		place-items: center;
		cursor: pointer;
	}
	.all-done {
		padding: 1rem;
		justify-content: center;
	}
	.done-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin: 1.6rem 0 0.5rem;
	}
	.done-head h2 {
		font-size: 1.1rem;
	}
</style>
