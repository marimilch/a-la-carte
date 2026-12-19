<script lang="ts">
	import '../app.css';
	import favicon from '#lib/assets/favicon.svg';
	import { onMount } from 'svelte';
	import type { LayoutProps } from './$types';
	import { page } from '$app/state';
	import { app, init, signOut } from '#lib/store.svelte.ts';
	import { toast } from '#lib/toast.svelte.ts';
	import Login from '#lib/components/Login.svelte';
	import TabBar from '#lib/components/TabBar.svelte';
	import Timers from '#lib/components/Timers.svelte';

	let { children }: LayoutProps = $props();

	onMount(() => {
		void init();
	});
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

{#if !app.ready}
	<!-- reading the saved session: a split second -->
{:else if !app.session}
	<Login />
{:else if app.member === false}
	<main class="page empty">
		<h1>Nicht auf der Gästeliste</h1>
		<p>
			Du bist als <b>{app.session.user.email}</b> angemeldet, aber diese Adresse ist noch nicht für die
			App freigeschaltet. Sie muss erst in Supabase eingetragen werden.
		</p>
		<button class="btn secondary" onclick={signOut}>Abmelden</button>
	</main>
{:else}
	{#if !app.online}
		<div class="offline">Offline: gespeicherte Kopie</div>
	{/if}
	<!-- a timer alarm can open another recipe's cook mode: start that page fresh -->
	{#key page.route.id === '/cook' ? page.url.searchParams.get('id') : null}
		{@render children()}
	{/key}
	{#if page.route.id !== '/cook'}<TabBar />{/if}
	<Timers />
{/if}

{#if toast.message}
	<div class={['toast', { error: toast.error }]} role="status">{toast.message}</div>
{/if}

<style>
	.offline {
		position: sticky;
		top: 0;
		z-index: 30;
		padding: calc(env(safe-area-inset-top) + 0.3rem) 1rem 0.3rem;
		background: var(--ink);
		color: var(--bg);
		font-size: 0.8rem;
		font-weight: 600;
		text-align: center;
	}
	.toast {
		position: fixed;
		left: 50%;
		bottom: calc(var(--tabbar) + 1rem);
		transform: translateX(-50%);
		z-index: 50;
		max-width: calc(100% - 2rem);
		padding: 0.7rem 1.1rem;
		border-radius: 12px;
		background: var(--ink);
		color: var(--bg);
		font-weight: 600;
		font-size: 0.92rem;
		box-shadow: 0 8px 24px rgb(0 0 0 / 0.2);
		animation: pop 0.18s ease-out;
	}
	.toast.error {
		background: var(--danger);
		color: #fff;
	}
	@keyframes pop {
		from {
			opacity: 0;
			transform: translate(-50%, 8px);
		}
	}
</style>
