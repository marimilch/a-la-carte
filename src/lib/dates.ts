/** Local-date helpers. Dates are stored as YYYY-MM-DD with no time zone. */

export function isoDay(d: Date): string {
	const y = d.getFullYear();
	const m = String(d.getMonth() + 1).padStart(2, '0');
	const day = String(d.getDate()).padStart(2, '0');
	return `${y}-${m}-${day}`;
}

export function fromIso(s: string): Date {
	const [y, m, d] = s.split('-').map(Number);
	return new Date(y, m - 1, d);
}

export function addDays(d: Date, n: number): Date {
	const copy = new Date(d);
	copy.setDate(copy.getDate() + n);
	return copy;
}

/** Monday of the week containing d. */
export function weekStart(d: Date): Date {
	const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate());
	const offset = (copy.getDay() + 6) % 7;
	return addDays(copy, -offset);
}

export function weekDays(start: Date): string[] {
	return Array.from({ length: 7 }, (_, i) => isoDay(addDays(start, i)));
}

export function dayLabel(iso: string, style: 'long' | 'short' = 'long'): string {
	const d = fromIso(iso);
	const today = isoDay(new Date());
	const tomorrow = isoDay(addDays(new Date(), 1));
	if (style === 'long') {
		if (iso === today) return 'Heute';
		if (iso === tomorrow) return 'Morgen';
	}
	return d.toLocaleDateString('de-DE', { weekday: style, day: 'numeric', month: 'short' });
}

export function minutesLabel(min: number | null | undefined): string {
	if (!min) return '';
	if (min < 60) return `${min} Min.`;
	const h = Math.floor(min / 60);
	const m = min % 60;
	return m ? `${h} Std. ${m} Min.` : `${h} Std.`;
}
