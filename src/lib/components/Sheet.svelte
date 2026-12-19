<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		open = $bindable(false),
		title,
		children
	}: { open: boolean; title: string; children: Snippet } = $props();
	let dialog: HTMLDialogElement;

	$effect(() => {
		if (open && !dialog.open) dialog.showModal();
		if (!open && dialog.open) dialog.close();
	});
</script>

<dialog
	bind:this={dialog}
	onclose={() => (open = false)}
	onclick={(e) => e.target === dialog && (open = false)}
>
	<div class="sheet">
		<div class="handle"></div>
		<h2>{title}</h2>
		{@render children()}
	</div>
</dialog>

<style>
	dialog {
		margin: auto auto 0;
		width: 100%;
		max-width: 560px;
		max-height: 85dvh;
		border: 0;
		padding: 0;
		border-radius: 20px 20px 0 0;
		background: var(--bg);
		color: var(--ink);
	}
	dialog[open] {
		animation: up 0.22s ease-out;
	}
	dialog::backdrop {
		background: rgb(0 0 0 / 0.35);
	}
	.sheet {
		padding: 0.6rem 1.1rem calc(env(safe-area-inset-bottom) + 1.2rem);
	}
	.handle {
		width: 40px;
		height: 5px;
		border-radius: 3px;
		background: var(--line);
		margin: 0 auto 0.8rem;
	}
	h2 {
		margin-bottom: 0.8rem;
	}
	@keyframes up {
		from {
			transform: translateY(40px);
			opacity: 0;
		}
	}
</style>
