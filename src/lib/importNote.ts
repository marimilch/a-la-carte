import { parseIngredient } from './ingredients.ts';
import type { RecipeDraft } from './types.ts';

/**
 * Best-effort conversion of a pasted note (Apple Notes, a website, a message)
 * into a recipe draft. The result always goes to the edit screen to be checked.
 */

const SECTION_PATTERNS: [RegExp, 'ingredients' | 'steps' | 'notes'][] = [
	[/^(ingredients?|zutaten|you('| wi)ll need|what you need|einkauf)\b/i, 'ingredients'],
	[
		/^(steps?|method|instructions?|directions?|preparation|zubereitung|anleitung|so geht'?s|how to)\b/i,
		'steps'
	],
	[/^(notes?|tips?|notizen|hinweise?|tipps?)\b/i, 'notes']
];

const BULLET = /^\s*(?:[-*•·◦▪–]|\d+[.)]|\[[ x]\])\s+/;
const STEP_NUMBER = /^\s*(?:step|schritt)?\s*\d+[.):]\s*/i;

function sectionOf(line: string) {
	const t = line
		.trim()
		.replace(/^#+\s*/, '')
		.replace(/[:：]$/, '');
	if (t.length > 40) return null;
	for (const [re, kind] of SECTION_PATTERNS) if (re.test(t)) return kind;
	return null;
}

function findServings(text: string): number | null {
	const m =
		text.match(/(?:serves|servings|portions?|yield|makes|für)\s*:?\s*(\d+)/i) ??
		text.match(/(\d+)\s*(?:servings|portions?|portionen|personen|people|persons)/i);
	return m ? Math.min(50, Math.max(1, +m[1])) : null;
}

function findMinutes(text: string, words: string): number | null {
	const re = new RegExp(
		`(?:${words})\\s*(?:time|zeit)?\\s*:?\\s*(\\d+)\\s*(min|minutes|minuten|h|hours?|std|stunden?)`,
		'i'
	);
	const m = text.match(re);
	if (!m) return null;
	return /^(h|hour|std|stund)/i.test(m[2]) ? +m[1] * 60 : +m[1];
}

function looksLikeIngredient(line: string) {
	return parseIngredient(line.replace(BULLET, '')).qty !== null || /^\s*[-*•·◦▪]\s+/.test(line);
}

export function parseNote(text: string): RecipeDraft & { extraNotes: string } {
	const lines = text.replace(/\r/g, '').split('\n');
	const nonEmpty = lines.map((l) => l.trim()).filter(Boolean);
	const title = (nonEmpty[0] ?? 'Ohne Titel').replace(/^#+\s*/, '');

	const ingredients: string[] = [];
	const steps: string[] = [];
	const notes: string[] = [];
	const intro: string[] = [];
	let section: 'intro' | 'ingredients' | 'steps' | 'notes' = 'intro';
	let sawHeader = false;

	for (const raw of lines.slice(lines.findIndex((l) => l.trim()) + 1)) {
		const line = raw.trim();
		if (!line) continue;
		const s = sectionOf(line);
		if (s) {
			section = s;
			sawHeader = true;
			continue;
		}
		if (/^(serves|servings|portions?|yield|prep|cook|total|für \d)/i.test(line) && line.length < 60)
			continue;
		if (section === 'ingredients') ingredients.push(line.replace(BULLET, ''));
		else if (section === 'steps') steps.push(line.replace(STEP_NUMBER, '').replace(BULLET, ''));
		else if (section === 'notes') notes.push(line);
		else intro.push(line);
	}

	// No headings at all: guess line by line.
	if (!sawHeader) {
		for (const line of intro) {
			if (looksLikeIngredient(line) && steps.length === 0)
				ingredients.push(line.replace(BULLET, ''));
			else steps.push(line.replace(STEP_NUMBER, '').replace(BULLET, ''));
		}
		intro.length = 0;
	}

	const url = text.match(/https?:\/\/\S+/)?.[0] ?? null;

	return {
		title,
		description: intro.filter((l) => !l.startsWith('http')).join('\n'),
		servings: findServings(text) ?? 2,
		prep_minutes: findMinutes(text, 'prep|vorbereitung'),
		cook_minutes: findMinutes(text, 'cook|bake|koch|back|garzeit'),
		tags: [],
		ingredients,
		steps,
		image_path: null,
		source_url: url,
		favorite: false,
		extraNotes: notes.join('\n')
	};
}
