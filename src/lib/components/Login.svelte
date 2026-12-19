<script lang="ts">
	import { asset } from '$app/paths';
	import { supabase } from '#lib/supabase.ts';

	let mode = $state<'signin' | 'signup'>('signin');
	let email = $state('');
	let password = $state('');
	let busy = $state(false);
	let error = $state('');

	async function submit(e: SubmitEvent) {
		e.preventDefault();
		busy = true;
		error = '';
		const { data, error: err } =
			mode === 'signin'
				? await supabase.auth.signInWithPassword({ email, password })
				: await supabase.auth.signUp({ email, password });
		busy = false;
		if (err) error = err.message;
		else if (!data.session)
			error = 'Account created. Check your email to confirm it, then sign in.';
	}
</script>

<main>
	<img src={asset('icons/icon-192.png')} alt="" width="88" height="88" />
	<h1>à la carte</h1>
	<p class="muted">Our recipes, our week, our shopping list.</p>

	<form onsubmit={submit} class="card">
		<div class="field">
			<label for="email">Email</label>
			<input id="email" type="email" autocomplete="username" bind:value={email} required />
		</div>
		<div class="field">
			<label for="password">Password</label>
			<input
				id="password"
				type="password"
				autocomplete={mode === 'signin' ? 'current-password' : 'new-password'}
				minlength="8"
				bind:value={password}
				required
			/>
		</div>
		{#if error}<p class="error">{error}</p>{/if}
		<button class="btn block" disabled={busy}>
			{busy ? 'One moment…' : mode === 'signin' ? 'Sign in' : 'Create account'}
		</button>
	</form>

	<button class="btn ghost" onclick={() => (mode = mode === 'signin' ? 'signup' : 'signin')}>
		{mode === 'signin' ? 'First time here? Create an account' : 'Already have an account? Sign in'}
	</button>
</main>

<style>
	main {
		max-width: 400px;
		margin: 0 auto;
		padding: calc(env(safe-area-inset-top) + 3rem) 1.2rem 2rem;
		text-align: center;
	}
	img {
		border-radius: 22px;
		margin-bottom: 1rem;
	}
	p.muted {
		margin: 0.4rem 0 2rem;
	}
	form {
		padding: 1.2rem;
		text-align: left;
		margin-bottom: 1rem;
	}
	.error {
		color: var(--danger);
		font-size: 0.9rem;
	}
</style>
