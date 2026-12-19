/**
 * Cooking timers. They live outside the cook page, so they keep running (and ring) when you
 * move to the next step or peek at the recipe, and they are saved so a reload keeps them.
 * Times are stored as end timestamps: iOS pauses web apps in the background, and on return
 * the remaining time is still right.
 */

export interface Timer {
	id: string; // recipe:step:n
	recipeId: string;
	recipeTitle: string;
	servings: number;
	step: number; // 1-based, as in cook mode
	label: string;
	endsAt: number | null; // running
	left: number; // ms left while paused; 0 once done
	done: boolean;
}

const KEY = 'alc-timers';

function load(): Timer[] {
	if (typeof localStorage === 'undefined') return [];
	try {
		const saved: Timer[] = JSON.parse(localStorage.getItem(KEY) ?? '[]');
		// a timer that ran out long ago shouldn't ring the next time the app opens
		return saved.filter((t) => !t.endsAt || t.endsAt > Date.now() - 60 * 60 * 1000);
	} catch {
		return [];
	}
}

export const timers = $state<Timer[]>(load());
export const clock = $state({ now: Date.now() });

const save = () => localStorage.setItem(KEY, JSON.stringify(timers));

export const remaining = (t: Timer) => (t.endsAt ? Math.max(0, t.endsAt - clock.now) : t.left);
export const ringing = () => timers.filter((t) => t.done);

/** 12:34 or 1:02:03 */
export function countdown(ms: number) {
	const total = Math.ceil(ms / 1000);
	const h = Math.floor(total / 3600);
	const m = Math.floor((total % 3600) / 60);
	const s = String(total % 60).padStart(2, '0');
	return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

export function startTimer(t: Omit<Timer, 'endsAt' | 'left' | 'done'>, seconds: number) {
	unlockAudio();
	stopTimer(t.id);
	timers.push({ ...t, endsAt: Date.now() + seconds * 1000, left: 0, done: false });
	save();
}

export function pauseTimer(t: Timer) {
	if (!t.endsAt) return;
	t.left = remaining(t);
	t.endsAt = null;
	save();
}

export function resumeTimer(t: Timer) {
	unlockAudio();
	if (t.endsAt || t.done) return;
	t.endsAt = Date.now() + t.left;
	save();
}

export function addMinute(t: Timer, minutes = 1) {
	const ms = minutes * 60 * 1000;
	if (t.endsAt) t.endsAt = Math.max(Date.now() + 1000, t.endsAt + ms);
	else t.left = Math.max(1000, t.left + ms);
	save();
}

export function stopTimer(id: string) {
	const i = timers.findIndex((t) => t.id === id);
	if (i >= 0) timers.splice(i, 1);
	save();
}

export function dismissRinging() {
	for (const t of ringing()) stopTimer(t.id);
}

// --- ticking and the alarm ---------------------------------------------------------------

let audio: AudioContext | null = null;

/** Sound may only start from a tap on iOS, so the audio is set up on the first one. */
function unlockAudio() {
	try {
		// play even with the ring/silent switch on (Safari 17+)
		const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
		if (session) session.type = 'playback';
		audio ??= new AudioContext();
		if (audio.state !== 'running') void audio.resume();
	} catch {
		audio = null;
	}
}

function beep() {
	if (!audio) return;
	if (audio.state !== 'running') void audio.resume();
	const t0 = audio.currentTime;
	for (const offset of [0, 0.22, 0.44]) {
		const osc = audio.createOscillator();
		const gain = audio.createGain();
		osc.type = 'sine';
		osc.frequency.value = 880;
		gain.gain.setValueAtTime(0.0001, t0 + offset);
		gain.gain.exponentialRampToValueAtTime(0.5, t0 + offset + 0.02);
		gain.gain.exponentialRampToValueAtTime(0.0001, t0 + offset + 0.18);
		osc.connect(gain).connect(audio.destination);
		osc.start(t0 + offset);
		osc.stop(t0 + offset + 0.2);
	}
	navigator.vibrate?.([200, 100, 200]);
}

function tick() {
	clock.now = Date.now();
	let changed = false;
	for (const t of timers) {
		if (t.endsAt && t.endsAt <= clock.now) {
			t.endsAt = null;
			t.left = 0;
			t.done = true;
			changed = true;
		}
	}
	if (changed) save();
}

/** Called once from the layout; returns the cleanup. */
export function runTimers() {
	tick();
	const ticker = setInterval(tick, 250);
	const alarm = setInterval(() => ringing().length && beep(), 1500);
	window.addEventListener('click', unlockAudio, { once: true });
	document.addEventListener('visibilitychange', tick);
	return () => {
		clearInterval(ticker);
		clearInterval(alarm);
		window.removeEventListener('click', unlockAudio);
		document.removeEventListener('visibilitychange', tick);
	};
}
