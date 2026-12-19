/**
 * Finds cooking times in a step's text ("20 Minuten köcheln", "1½ Std.", "eine halbe Stunde"),
 * so cook mode can offer a timer for them. Ranges ("5–7 Min.") use the shorter time.
 */

export interface Duration {
	seconds: number;
	label: string;
}

const WORDS: Record<string, number> = {
	ein: 1,
	eine: 1,
	einer: 1,
	einen: 1,
	einem: 1,
	zwei: 2,
	drei: 3,
	vier: 4,
	fünf: 5,
	sechs: 6,
	sieben: 7,
	acht: 8,
	neun: 9,
	zehn: 10,
	elf: 11,
	zwölf: 12,
	fünfzehn: 15,
	zwanzig: 20,
	dreißig: 30,
	vierzig: 40,
	fünfzig: 50,
	sechzig: 60,
	halbe: 0.5,
	halben: 0.5,
	anderthalb: 1.5,
	eineinhalb: 1.5,
	zweieinhalb: 2.5
};
const FRACTIONS: Record<string, number> = { '½': 0.5, '¼': 0.25, '¾': 0.75 };

// longest first, so "eineinhalb" wins over "eine"
const wordAlt = Object.keys(WORDS)
	.sort((a, b) => b.length - a.length)
	.join('|');
const NUM = `(?:\\d+\\s+\\d\\/\\d|\\d+\\/\\d|\\d+(?:[.,]\\d+)?(?:\\s*[½¼¾])?|[½¼¾]|${wordAlt})`;
const UNIT = `(?:stunden|stunde|std\\.?|h|minuten|minute|min\\.?|sekunden|sekunde|sek\\.?|sec\\.?)`;
const PATTERN = new RegExp(
	`(?<![\\p{L}\\d])(${NUM})(?:\\s*(?:-|–|—|bis)\\s*(${NUM}))?\\s*(${UNIT})(?![\\p{L}])` +
		`|(?<![\\p{L}])(?:eine\\s+)?(drei)?viertel\\s*stunde(?![\\p{L}])`,
	'giu'
);

function toNumber(raw: string): number {
	const s = raw.toLowerCase().trim();
	if (s in WORDS) return WORDS[s];
	if (s in FRACTIONS) return FRACTIONS[s];
	let m = s.match(/^(\d+)\s+(\d)\/(\d)$/);
	if (m) return Number(m[1]) + Number(m[2]) / Number(m[3]);
	m = s.match(/^(\d+)\/(\d)$/);
	if (m) return Number(m[1]) / Number(m[2]);
	m = s.match(/^(\d+(?:[.,]\d+)?)\s*([½¼¾])?$/);
	if (m) return Number(m[1].replace(',', '.')) + (m[2] ? FRACTIONS[m[2]] : 0);
	return NaN;
}

function unitSeconds(unit: string): number {
	const u = unit.toLowerCase();
	if (u.startsWith('st') || u === 'h') return 3600;
	if (u.startsWith('m')) return 60;
	return 1;
}

/** "20 Min", "1 Std 30 Min", "45 Sek" */
export function durationLabel(seconds: number): string {
	const h = Math.floor(seconds / 3600);
	const m = Math.floor((seconds % 3600) / 60);
	const s = seconds % 60;
	const parts = [];
	if (h) parts.push(`${h} Std`);
	if (m) parts.push(`${m} Min`);
	if (s || !parts.length) parts.push(`${s} Sek`);
	return parts.join(' ');
}

export function findDurations(text: string): Duration[] {
	const found: { seconds: number; start: number; end: number; unit: number }[] = [];
	for (const m of text.matchAll(PATTERN)) {
		let seconds: number;
		let unit: number;
		if (m[1]) {
			unit = unitSeconds(m[3]);
			const low = Math.min(toNumber(m[1]), m[2] ? toNumber(m[2]) : Infinity);
			seconds = Math.round(low * unit);
		} else {
			unit = 60;
			seconds = m[4] ? 45 * 60 : 15 * 60;
		}
		if (!(seconds > 0) || seconds > 24 * 3600) continue;
		found.push({ seconds, start: m.index, end: m.index + m[0].length, unit });
	}

	// "1 Std. 30 Min." / "1 Stunde und 15 Minuten" is one timer, not two
	const merged: typeof found = [];
	for (const f of found) {
		const prev = merged.at(-1);
		const between = prev ? text.slice(prev.end, f.start) : '';
		if (prev && prev.unit > f.unit && /^\s*(?:und\s*)?$/i.test(between)) {
			prev.seconds += f.seconds;
			prev.end = f.end;
			prev.unit = f.unit;
		} else merged.push({ ...f });
	}
	return merged.map((f) => ({ seconds: f.seconds, label: durationLabel(f.seconds) }));
}
