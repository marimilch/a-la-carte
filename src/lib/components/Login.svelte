<script lang="ts">
	import { asset } from '$app/paths';
	import { supabase } from '#lib/supabase.ts';

	let mode = $state<'signin' | 'signup'>('signin');
	let email = $state('');
	let password = $state('');
	let busy = $state(false);
	let error = $state('');

	// Supabase answers in English: translate the ones you are likely to see.
	const AUTH_ERRORS: Record<string, string> = {
		invalid_credentials: 'E-Mail oder Passwort stimmt nicht.',
		user_already_exists: 'Für diese E-Mail gibt es schon ein Konto. Melde dich an.',
		weak_password: 'Das Passwort ist zu schwach. Nimm mindestens 8 Zeichen.',
		email_address_invalid: 'Diese E-Mail-Adresse sieht nicht gültig aus.',
		over_request_rate_limit: 'Zu viele Versuche. Warte kurz und probier es dann nochmal.',
		over_email_send_rate_limit: 'Zu viele Versuche. Warte kurz und probier es dann nochmal.'
	};

	async function submit(e: SubmitEvent) {
		e.preventDefault();
		busy = true;
		error = '';
		const { data, error: err } =
			mode === 'signin'
				? await supabase.auth.signInWithPassword({ email, password })
				: await supabase.auth.signUp({ email, password });
		busy = false;
		if (err) error = AUTH_ERRORS[err.code ?? ''] ?? err.message;
		else if (!data.session)
			error = 'Konto erstellt. Bitte bestätige es über die E-Mail und melde dich dann an.';
	}
</script>

<main>
	<img src={asset('icons/icon-192.png')} alt="" width="88" height="88" />
	<h1>à la carte</h1>
	<p class="muted">Unsere Rezepte, unsere Woche, unsere Einkaufsliste.</p>

	<form onsubmit={submit} class="card">
		<div class="field">
			<label for="email">E-Mail</label>
			<input id="email" type="email" autocomplete="username" bind:value={email} required />
		</div>
		<div class="field">
			<label for="password">Passwort</label>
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
			{busy ? 'Einen Moment …' : mode === 'signin' ? 'Anmelden' : 'Konto erstellen'}
		</button>
	</form>

	<button class="btn ghost" onclick={() => (mode = mode === 'signin' ? 'signup' : 'signin')}>
		{mode === 'signin' ? 'Zum ersten Mal hier? Konto erstellen' : 'Schon ein Konto? Anmelden'}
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
