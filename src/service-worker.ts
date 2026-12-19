/// <reference types="@sveltejs/kit" />
/// <reference no-default-lib="true"/>
/// <reference lib="esnext" />
/// <reference lib="webworker" />
import { self } from '$app/service-worker';
import { assets, immutable, prerendered } from '$app/manifest';
import { version } from '$app/env';

// The app shell (code, styles, icons, pages) is cached on install, so the app
// opens with no signal. Recipe photos are cached as they are first seen.
// Recipe data itself is cached by the app in localStorage (see store.svelte.ts).

const SHELL = `shell-${version}`;
const PHOTOS = 'photos-v1';
const scope = self.registration.scope; // e.g. https://marimilch.github.io/a-la-carte/
const abs = (path: string) => new URL(path.replace(/^\//, ''), scope).href;

const shellFiles = [
	...immutable.map((f) => abs(f.path)),
	// skip dotfiles like .nojekyll: one failed fetch would abort the whole offline install
	...assets.filter((f) => !f.path.split('/').pop()!.startsWith('.')).map((f) => abs(f.path)),
	...prerendered.map((f) => abs(f.path)),
	scope
];

self.addEventListener('install', (event) => {
	event.waitUntil(
		caches
			.open(SHELL)
			.then((cache) => cache.addAll([...new Set(shellFiles)]))
			.then(() => self.skipWaiting())
	);
});

self.addEventListener('activate', (event) => {
	event.waitUntil(
		caches
			.keys()
			.then((keys) =>
				Promise.all(keys.filter((k) => k !== SHELL && k !== PHOTOS).map((k) => caches.delete(k)))
			)
			.then(() => self.clients.claim())
	);
});

self.addEventListener('fetch', (event) => {
	const req = event.request;
	if (req.method !== 'GET') return;
	const url = new URL(req.url);

	// Recipe photos from Supabase storage: cache first, they never change (random file names).
	if (url.pathname.includes('/storage/v1/object/public/')) {
		event.respondWith(
			caches.open(PHOTOS).then(async (cache) => {
				const hit = await cache.match(req);
				if (hit) return hit;
				const res = await fetch(req);
				if (res.ok || res.type === 'opaque') cache.put(req, res.clone());
				return res;
			})
		);
		return;
	}

	if (url.origin !== location.origin) return; // Supabase API: always live

	event.respondWith(
		(async () => {
			const cache = await caches.open(SHELL);
			const cached = await cache.match(req, { ignoreSearch: true });
			if (cached && !req.url.endsWith('version.json')) return cached;
			try {
				return await fetch(req);
			} catch (err) {
				// Offline navigation to anything: serve the app shell, the router takes it from there.
				if (req.mode === 'navigate') {
					const shell = await cache.match(scope);
					if (shell) return shell;
				}
				throw err;
			}
		})()
	);
});
