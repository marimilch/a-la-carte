/**
 * Ingredients are stored as plain text lines ("200 g flour", "1 1/2 cups milk", "Sauce:").
 * This module finds the quantity at the start of a line so it can be scaled,
 * and splits lines into amount + name for the shopping list.
 */

const VULGAR: Record<string, number> = {
	'½': 1 / 2,
	'⅓': 1 / 3,
	'⅔': 2 / 3,
	'¼': 1 / 4,
	'¾': 3 / 4,
	'⅕': 1 / 5,
	'⅖': 2 / 5,
	'⅗': 3 / 5,
	'⅘': 4 / 5,
	'⅙': 1 / 6,
	'⅚': 5 / 6,
	'⅛': 1 / 8,
	'⅜': 3 / 8,
	'⅝': 5 / 8,
	'⅞': 7 / 8
};
const V = Object.keys(VULGAR).join('');

// "1 1/2" | "1/2" | "1,5" | "1.5" | "1½" | "½"
const NUM = `(?:\\d+\\s+\\d+\\/\\d+|\\d+\\/\\d+|\\d+(?:[.,]\\d+)?[${V}]?|[${V}])`;
const LEADING = new RegExp(
	`^(\\s*(?:[-*•·]\\s*)?)(${NUM})(?:\\s*(?:-|–|to|bis)\\s*(${NUM}))?(?=\\s|[a-zA-ZäöüÄÖÜ]|$)(.*)$`
);

export function parseNumber(raw: string): number {
	const s = raw.trim();
	let m = s.match(/^(\d+)\s+(\d+)\/(\d+)$/);
	if (m) return +m[1] + +m[2] / +m[3];
	m = s.match(/^(\d+)\/(\d+)$/);
	if (m) return +m[1] / +m[2];
	const last = s.slice(-1);
	if (VULGAR[last] !== undefined) {
		const whole = s.slice(0, -1);
		return (whole ? +whole : 0) + VULGAR[last];
	}
	return +s.replace(',', '.');
}

const FRACTIONS: [number, string][] = [
	[1 / 8, '⅛'],
	[1 / 4, '¼'],
	[1 / 3, '⅓'],
	[3 / 8, '⅜'],
	[1 / 2, '½'],
	[5 / 8, '⅝'],
	[2 / 3, '⅔'],
	[3 / 4, '¾'],
	[7 / 8, '⅞']
];

const METRIC = /^\s*(g|gr|kg|mg|ml|cl|dl|l)\.?(?=\s|$)/i;

/** Pretty number: fractions for small amounts ("1½"), decimals for metric ("2,25 kg"), whole numbers for big ones. */
export function formatNumber(n: number, decimalComma = false, metric = false): string {
	if (n >= 100) return String(Math.round(n / 5) * 5);
	if (n >= 10) return String(Math.round(n));
	if (metric) {
		const s = String(Math.round(n * 100) / 100);
		return decimalComma ? s.replace('.', ',') : s;
	}
	const whole = Math.floor(n);
	const frac = n - whole;
	if (frac < 0.06) return String(whole || n.toFixed(2).replace(/0+$/, ''));
	if (frac > 0.94) return String(whole + 1);
	for (const [value, glyph] of FRACTIONS) {
		if (Math.abs(frac - value) < 0.04) return whole ? `${whole}${glyph}` : glyph;
	}
	const s = (Math.round(n * 10) / 10).toString();
	return decimalComma ? s.replace('.', ',') : s;
}

export function isHeading(line: string): boolean {
	const t = line.trim();
	return t.startsWith('#') || (t.endsWith(':') && !LEADING.test(t));
}

export function headingText(line: string): string {
	return line
		.trim()
		.replace(/^#+\s*/, '')
		.replace(/:$/, '');
}

export interface ParsedIngredient {
	qty: number | null;
	qtyMax: number | null;
	rest: string; // everything after the number, e.g. " g flour"
	decimalComma: boolean;
}

export function parseIngredient(line: string): ParsedIngredient {
	const m = line.match(LEADING);
	if (!m)
		return {
			qty: null,
			qtyMax: null,
			rest: line.trim().replace(/^[-*•·]\s*/, ''),
			decimalComma: false
		};
	return {
		qty: parseNumber(m[2]),
		qtyMax: m[3] ? parseNumber(m[3]) : null,
		rest: m[4],
		decimalComma: m[2].includes(',')
	};
}

/** "200 g flour" × 1.5 → "300 g flour". Lines without a number are left alone. */
export function scaleIngredient(line: string, factor: number): string {
	const p = parseIngredient(line);
	if (p.qty === null) return p.rest;
	const metric = METRIC.test(p.rest);
	const fmt = (n: number) => formatNumber(n * factor, p.decimalComma, metric);
	const amount = p.qtyMax !== null ? `${fmt(p.qty)}–${fmt(p.qtyMax)}` : fmt(p.qty);
	return `${amount}${p.rest}`;
}

const UNITS = [
	'g',
	'gr',
	'kg',
	'mg',
	'ml',
	'cl',
	'dl',
	'l',
	'oz',
	'lb',
	'lbs',
	'tsp',
	'tbsp',
	'tl',
	'el',
	'cup',
	'cups',
	'pinch',
	'prise',
	'dash',
	'clove',
	'cloves',
	'zehe',
	'zehen',
	'can',
	'cans',
	'dose',
	'dosen',
	'pck',
	'pkg',
	'packet',
	'pack',
	'päckchen',
	'bunch',
	'bund',
	'slice',
	'slices',
	'scheibe',
	'scheiben',
	'stück',
	'stk',
	'handful',
	'handvoll',
	'msp',
	'becher'
];
const UNIT_RE = new RegExp(`^\\s*(${UNITS.join('|')})\\.?(?=\\s|$)`, 'i');

/** Splits a line into amount + unit + name, for combining shopping-list items. */
export function splitIngredient(line: string, factor = 1) {
	const p = parseIngredient(line);
	let rest = p.rest;
	let unit = '';
	const u = rest.match(UNIT_RE);
	if (p.qty !== null && u) {
		unit = u[1].toLowerCase();
		rest = rest.slice(u[0].length);
	}
	const name = rest.trim().replace(/^of\s+/i, '');
	const qty = p.qty === null ? null : (p.qtyMax ?? p.qty) * factor;
	return { qty, unit, name, decimalComma: p.decimalComma };
}
