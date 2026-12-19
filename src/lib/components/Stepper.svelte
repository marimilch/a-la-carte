<script lang="ts">
	import Icon from './Icon.svelte';

	let {
		value = $bindable(1),
		min = 1,
		max = 50,
		label = ''
	}: { value: number; min?: number; max?: number; label?: string } = $props();
</script>

<div class="stepper">
	<button
		type="button"
		class="icon-btn"
		onclick={() => (value = Math.max(min, value - 1))}
		disabled={value <= min}
		aria-label="Weniger"
	>
		<Icon name="minus" size={18} />
	</button>
	<span><b>{value}</b> {label}</span>
	<button
		type="button"
		class="icon-btn"
		onclick={() => (value = Math.min(max, value + 1))}
		disabled={value >= max}
		aria-label="Mehr"
	>
		<Icon name="plus" size={18} />
	</button>
</div>

<style>
	.stepper {
		display: inline-flex;
		align-items: center;
		gap: 0.6rem;
	}
	.icon-btn {
		width: 36px;
		height: 36px;
	}
	.icon-btn:disabled {
		opacity: 0.4;
	}
	span {
		min-width: 5.5rem;
		text-align: center;
	}
</style>
