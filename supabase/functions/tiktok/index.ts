// Supabase Edge Function: fetch the caption ("description") of a TikTok video.
//
// The browser can't read TikTok pages itself (no CORS), and TikTok's oEmbed
// endpoint no longer includes the caption. The video page embeds it as JSON in
// <script id="__UNIVERSAL_DATA_FOR_REHYDRATION__">, so we fetch that here.
//
// Deploy (see README): npx supabase functions deploy tiktok --remote=<project-ref> --no-verify-jwt --use-api
// Access is checked below: only signed-in members (public.is_member()) may call it.

const CORS = {
	'Access-Control-Allow-Origin': '*',
	'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
	'Access-Control-Allow-Methods': 'POST, OPTIONS'
};

const UA =
	'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

function json(body: unknown, status = 200) {
	return new Response(JSON.stringify(body), {
		status,
		headers: { ...CORS, 'Content-Type': 'application/json' }
	});
}

function isTiktok(url: URL) {
	return url.protocol === 'https:' && /(^|\.)tiktok\.com$/i.test(url.hostname);
}

/** Only signed-in users listed in public.members get through. */
async function isMember(req: Request) {
	const auth = req.headers.get('authorization');
	const apikey = req.headers.get('apikey');
	if (!auth || !apikey) return false;
	const res = await fetch(`${Deno.env.get('SUPABASE_URL')}/rest/v1/rpc/is_member`, {
		method: 'POST',
		headers: { authorization: auth, apikey, 'content-type': 'application/json' },
		body: '{}'
	});
	return res.ok && (await res.json()) === true;
}

/** Follows short links (vm.tiktok.com/…) by hand so we never leave tiktok.com. */
async function fetchPage(start: URL) {
	let url = start;
	for (let hop = 0; hop < 5; hop++) {
		const res = await fetch(url, {
			redirect: 'manual',
			headers: { 'user-agent': UA, 'accept-language': 'de-DE,de;q=0.9,en;q=0.8' }
		});
		const location = res.headers.get('location');
		if (res.status >= 300 && res.status < 400 && location) {
			await res.body?.cancel();
			url = new URL(location, url);
			if (!isTiktok(url)) throw new Error('redirect away from tiktok.com');
			continue;
		}
		if (!res.ok) throw new Error(`TikTok answered ${res.status}`);
		return { html: await res.text(), url };
	}
	throw new Error('too many redirects');
}

interface Item {
	desc?: string;
	id?: string;
	author?: { uniqueId?: string; nickname?: string };
	video?: { cover?: string; originCover?: string };
}

function findItem(html: string): Item | null {
	const m = html.match(
		/<script[^>]*id="__UNIVERSAL_DATA_FOR_REHYDRATION__"[^>]*>([\s\S]*?)<\/script>/
	);
	if (!m) return null;
	const scope = JSON.parse(m[1])?.__DEFAULT_SCOPE__ ?? {};
	// The key differs by device: "webapp.video-detail" or "webapp.reflow.video.detail".
	for (const [key, value] of Object.entries(scope)) {
		if (!/video[.-]detail$/.test(key)) continue;
		const item = (value as { itemInfo?: { itemStruct?: Item } })?.itemInfo?.itemStruct;
		if (item) return item;
	}
	return null;
}

Deno.serve(async (req) => {
	if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
	if (req.method !== 'POST') return json({ error: 'method' }, 405);
	if (!(await isMember(req))) return json({ error: 'unauthorized' }, 401);

	let target: URL;
	try {
		target = new URL(String((await req.json()).url ?? '').trim());
	} catch {
		return json({ error: 'bad_url' }, 400);
	}
	if (!isTiktok(target)) return json({ error: 'bad_url' }, 400);

	try {
		const { html, url } = await fetchPage(target);
		const item = findItem(html);
		if (!item) return json({ error: 'not_found' }, 502);
		const user = item.author?.uniqueId;
		return json({
			caption: item.desc ?? '',
			author: user ?? null,
			cover: item.video?.cover || item.video?.originCover || null,
			url:
				user && item.id
					? `https://www.tiktok.com/@${user}/video/${item.id}`
					: `${url.origin}${url.pathname}`
		});
	} catch (e) {
		console.error(e);
		return json({ error: 'fetch_failed' }, 502);
	}
});
