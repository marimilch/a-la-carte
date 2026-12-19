<script lang="ts">
	import Icon from './Icon.svelte';

	const nav = navigator as Navigator & { standalone?: boolean };
	const isIos = /iPhone|iPad|iPod/.test(navigator.userAgent);
	const installed = nav.standalone || matchMedia('(display-mode: standalone)').matches;
	let dismissed = $state(localStorage.getItem('alc:install-dismissed') === '1');

	function dismiss() {
		dismissed = true;
		localStorage.setItem('alc:install-dismissed', '1');
	}
</script>

{#if isIos && !installed && !dismissed}
	<aside class="card">
		<div>
			<strong>Auf den Home-Bildschirm legen</strong>
			<p>
				Unten auf <span class="share"><Icon name="share" size={16} /></span> <b>Teilen</b> tippen,
				dann
				<b>Zum Home-Bildschirm</b>. Dann öffnet sie sich wie eine echte App und geht auch offline.
			</p>
		</div>
		<button class="icon-btn" onclick={dismiss} aria-label="Ausblenden">
			<Icon name="x" size={18} />
		</button>
	</aside>
{/if}

<style>
	aside {
		display: flex;
		gap: 0.6rem;
		align-items: flex-start;
		padding: 0.9rem 0.9rem 0.9rem 1.1rem;
		margin-bottom: 1rem;
		background: var(--accent-soft);
		border-color: var(--accent);
	}
	p {
		margin: 0.25rem 0 0;
		font-size: 0.92rem;
	}
	.share {
		display: inline-flex;
		vertical-align: -3px;
		color: var(--accent);
	}
</style>
