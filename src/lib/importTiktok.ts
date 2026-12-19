import { supabase } from './supabase.ts';

/**
 * TikTok import: the caption is fetched by the `tiktok` Edge Function
 * (supabase/functions/tiktok), then tidied here into something parseNote understands.
 */

export interface TiktokVideo {
	caption: string;
	author: string | null;
	cover: string | null;
	url: string;
}

const LINK = /^https?:\/\/(?:[\w-]+\.)*tiktok\.com\/\S+$/i;

/** The pasted text is just a TikTok link (maybe with "Schau dir das an" chatter around it). */
export function tiktokLink(text: string): string | null {
	const t = text.trim();
	if (t.length > 300) return null;
	return t.split(/\s+/).find((w) => LINK.test(w)) ?? null;
}

const ERRORS: Record<string, string> = {
	not_found: 'Video nicht gefunden. Ist es privat oder gelöscht?',
	bad_url: 'Das sieht nicht nach einem TikTok-Link aus.',
	unauthorized: 'Bitte neu anmelden.',
	fetch_failed: 'TikTok hat nicht geantwortet. Versuch es gleich nochmal.'
};

export async function fetchTiktok(url: string): Promise<TiktokVideo> {
	const { data, error } = await supabase.functions.invoke('tiktok', { body: { url } });
	if (!error) return data as TiktokVideo;
	let code = '';
	try {
		code = (await (error as { context?: Response }).context?.json())?.error ?? '';
	} catch {
		/* not JSON: function missing or network */
	}
	throw new Error(ERRORS[code] ?? 'TikTok-Import gerade nicht möglich.');
}

// ─── Caption → note text ────────────────────────────────────────────────

const EMOJI =
	/(?:[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}][\u{FE0F}\u{200D}\u{1F3FB}-\u{1F3FF}]*)+/gu;
const HEADERS =
	'Zutaten|Zubereitung|Anleitung|Ingredients|Instructions|Directions|Method|Steps|Tipps?|Tips?|Notes?';
const UNIT =
	'(?:g|gr|kg|mg|ml|cl|dl|l|EL|TL|el|tl|Tl|Msp|Prise[n]?|Bund|Stück|Stk|Pck|Päckchen|Packung|Dose[n]?|Becher|Zehe[n]?|Scheibe[n]?|Tasse[n]?|cups?|tbsp|tsp|oz|lb)';
const QTY = '(?:\\d+(?:[.,/]\\d+)?|[½⅓⅔¼¾⅛])(?:\\s*[-–]\\s*\\d+(?:[.,]\\d+)?)?';
/** Words after which a number belongs to the same phrase: "für 6 Personen", "die 1 Gramm". */
const GLUE =
	'für|for|ca\\.?|circa|etwa|je|von|bis|zu|à|die|der|das|den|dem|des|ein|eine|mit|und|oder|auf|in|nach|alle';
/** A new ingredient starts: "200 g Mehl", "200g Mehl", "2 Eier", "1-3 Lorbeerblätter". */
const NEXT_INGREDIENT = new RegExp(
	`(?<!(?:^|\\s)(?:${GLUE}))\\s+(?=${QTY}\\s?(?:${UNIT}\\.?\\s+)?\\p{Lu})`,
	'giu'
);
const NEXT_STEP = /\s+(?=\d{1,2}[.)]\s+\p{Lu})/gu;
const SERVINGS_LINE = /^(?:rezept |zutaten )?(?:für|for) \d+\s*[\p{L}.]*\s*:?$/iu;
const STARTS_WITH_QTY = new RegExp(`^${QTY}\\s?(?:${UNIT}\\b|\\p{L})`, 'u');
const JUNK =
	/link in (?:der |meiner )?bio|rezept (?:folgt|im kommentar|in den kommentaren)|follow for more|folg(?:e|t) (?:mir )?für mehr|speicher(?:e|t)? (?:dir )?(?:das|dieses) (?:video|rezept)/i;

/** "Rezept für 9 Brötchen :" → "für 9 Brötchen", which parseNote reads as servings and skips. */
function servingsLine(line: string) {
	const t = line.trim();
	return SERVINGS_LINE.test(t)
		? t
				.replace(/^(?:rezept|zutaten)\s+/i, '')
				.replace(/\s*:$/, '')
				.replace(/^F/, 'f')
		: t;
}

/** Splits at the pattern's matches, but never inside parentheses. */
function splitOutsideParens(line: string, at: RegExp): string[] {
	const parts: string[] = [];
	let start = 0;
	for (const m of line.matchAll(at)) {
		const before = line.slice(0, m.index);
		if ((before.match(/\(/g)?.length ?? 0) > (before.match(/\)/g)?.length ?? 0)) continue;
		parts.push(line.slice(start, m.index));
		start = m.index + m[0].length;
	}
	parts.push(line.slice(start));
	return parts.filter((p) => p.trim());
}

function kindOf(line: string): 'ingredients' | 'steps' | 'other' | null {
	const m = line.match(/^(\p{L}+)/u);
	if (!m || !new RegExp(`^(?:${HEADERS})$`, 'i').test(m[1]) || line.length > 30) return null;
	if (/^(zutaten|ingredients)/i.test(m[1])) return 'ingredients';
	if (/^(zubereitung|anleitung|instructions|directions|method|steps)/i.test(m[1])) return 'steps';
	return 'other';
}

/**
 * TikTok flattens line breaks into (usually double) spaces, and captions are full of
 * emojis and hashtags. This rebuilds lines so parseNote can find title, ingredients and steps.
 */
export function captionToNote(caption: string): string {
	const t = caption
		.replace(/\r/g, '')
		// trailing hashtag run, then single inline ones become plain words
		.replace(/(?:\s*#[\p{L}\p{N}_]+)+\s*$/u, '')
		.replace(/#([\p{L}\p{N}_]+)/gu, '$1')
		// 1️⃣ → "1."
		.replace(/(\d)\u{FE0F}?\u{20E3}/gu, '\n$1. ')
		// former line breaks
		.replace(/[ \t\u00A0]{2,}/g, '\n')
		.replace(EMOJI, '\n')
		.replace(/\s*[•▪◦●]\s*/g, '\n• ')
		// "Zutaten:", "ZUTATEN 2 …", "Zubereitung 1. …" get their own line
		.replace(
			new RegExp(`(^|[^\\p{L}])(${HEADERS})(?:\\s*:|(?=\\s+(?:\\d|für\\b|for\\b)))\\s*`, 'gu'),
			(all, before: string, word: string) => (/^\p{Lu}/u.test(word) ? `${before}\n${word}:\n` : all)
		);

	const out: string[] = [];
	let section: 'ingredients' | 'steps' | 'other' | null = null;
	let hasIngredientHeader = false;
	for (const raw of t.split('\n')) {
		const line = raw.replace(/\s+/g, ' ').trim();
		if (!line || /^[.\-–_,:;!?•]+$/.test(line) || JUNK.test(line)) continue;
		const kind = kindOf(line);
		if (kind) {
			section = kind;
			if (kind === 'ingredients') hasIngredientHeader = true;
			out.push(line);
			continue;
		}
		// No "Zutaten" heading: start one at the first line that begins with an amount.
		if (!hasIngredientHeader && section === null && out.length > 0 && STARTS_WITH_QTY.test(line)) {
			out.push('Zutaten:');
			section = 'ingredients';
			hasIngredientHeader = true;
		}
		if (section === 'ingredients')
			out.push(...splitOutsideParens(line.replace(/^• /, ''), NEXT_INGREDIENT).map(servingsLine));
		else if (section === 'steps') out.push(...splitOutsideParens(line, NEXT_STEP));
		else out.push(servingsLine(line));
	}
	return out.join('\n');
}
