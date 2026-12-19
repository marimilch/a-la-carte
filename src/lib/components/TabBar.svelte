<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import Icon from './Icon.svelte';
	import { app } from '#lib/store.svelte.ts';

	const unchecked = $derived(app.shopping.filter((i) => !i.checked).length);
	const tabs = $derived([
		{
			href: resolve('/'),
			label: 'Recipes',
			icon: 'book' as const,
			match: ['/', '/recipe', '/edit', '/import']
		},
		{ href: resolve('/plan'), label: 'This week', icon: 'calendar' as const, match: ['/plan'] },
		{
			href: resolve('/shopping'),
			label: 'Shopping',
			icon: 'cart' as const,
			match: ['/shopping'],
			badge: unchecked
		}
	]);
</script>

<nav>
	{#each tabs as tab (tab.label)}
		<a href={tab.href} class={{ active: tab.match.includes(page.route.id ?? '') }}>
			<span class="icon">
				<Icon name={tab.icon} size={24} />
				{#if tab.badge}<span class="badge">{tab.badge}</span>{/if}
			</span>
			<span>{tab.label}</span>
		</a>
	{/each}
</nav>

<style>
	nav {
		position: fixed;
		inset: auto 0 0 0;
		height: var(--tabbar);
		padding-bottom: env(safe-area-inset-bottom);
		display: flex;
		background: color-mix(in srgb, var(--bg) 88%, transparent);
		backdrop-filter: blur(16px);
		-webkit-backdrop-filter: blur(16px);
		border-top: 1px solid var(--line);
		z-index: 20;
	}
	a {
		flex: 1;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 2px;
		font-size: 0.72rem;
		font-weight: 600;
		color: var(--muted);
	}
	a.active {
		color: var(--accent);
	}
	.icon {
		position: relative;
		display: grid;
	}
	.badge {
		position: absolute;
		top: -4px;
		right: -12px;
		min-width: 18px;
		height: 18px;
		padding: 0 5px;
		border-radius: 999px;
		background: var(--accent);
		color: var(--accent-ink);
		font-size: 0.7rem;
		line-height: 18px;
		text-align: center;
	}
</style>
