import type { RealtimeChannel, Session } from '@supabase/supabase-js';
import { deleteImage, supabase } from './supabase.ts';
import type { PlanEntry, Recipe, RecipeDraft, RecipeNote, ShoppingItem } from './types.ts';

// ─── Offline cache ──────────────────────────────────────────────────────
// Everything we fetch is mirrored to localStorage, so the app opens instantly
// and stays readable without signal (the supermarket basement problem).

function load<T>(key: string, fallback: T): T {
	try {
		const raw = localStorage.getItem(`alc:${key}`);
		return raw ? (JSON.parse(raw) as T) : fallback;
	} catch {
		return fallback;
	}
}
function save(key: string, value: unknown) {
	try {
		localStorage.setItem(`alc:${key}`, JSON.stringify(value));
	} catch {
		/* storage full: the cache is only a convenience */
	}
}

// ─── State ──────────────────────────────────────────────────────────────

export const app = $state({
	ready: false,
	session: null as Session | null,
	member: load<boolean | null>('member', null),
	online: typeof navigator === 'undefined' ? true : navigator.onLine,
	recipes: load<Recipe[]>('recipes', []),
	notes: load<Record<string, RecipeNote[]>>('notes', {}),
	plan: load<PlanEntry[]>('plan', []),
	shopping: load<ShoppingItem[]>('shopping', [])
});

export function recipeById(id: string | null) {
	return app.recipes.find((r) => r.id === id);
}

export function sortRecipes(list: Recipe[]) {
	return list.sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }));
}

// ─── Startup / auth ─────────────────────────────────────────────────────

let channel: RealtimeChannel | null = null;

export async function init() {
	window.addEventListener('online', () => {
		app.online = true;
		void refreshAll();
	});
	window.addEventListener('offline', () => (app.online = false));

	const { data } = await supabase.auth.getSession();
	app.session = data.session;
	supabase.auth.onAuthStateChange((_event, session) => {
		const changedUser = session?.user.id !== app.session?.user.id;
		app.session = session;
		if (changedUser) void onSignedIn();
	});
	app.ready = true;
	if (app.session) void onSignedIn();
}

async function onSignedIn() {
	if (!app.session) {
		channel?.unsubscribe();
		channel = null;
		return;
	}
	if (app.online) {
		const { data, error } = await supabase.rpc('is_member');
		if (!error) {
			app.member = data === true;
			save('member', app.member);
		}
	}
	if (app.member) {
		subscribe();
		await refreshAll();
	}
}

export async function signOut() {
	await supabase.auth.signOut();
	localStorage.clear();
	location.reload();
}

export async function refreshAll() {
	if (!app.session || !app.online) return;
	await Promise.all([refreshRecipes(), refreshPlan(), refreshShopping()]);
}

// ─── Live sync ──────────────────────────────────────────────────────────

type Row = { id: string };
function applyChange<T extends Row>(list: T[], event: string, row: T, old: { id?: string }): T[] {
	if (event === 'DELETE') return list.filter((x) => x.id !== old.id);
	const i = list.findIndex((x) => x.id === row.id);
	if (i === -1) return [...list, row];
	const copy = [...list];
	copy[i] = row;
	return copy;
}

function subscribe() {
	if (channel) return;
	channel = supabase
		.channel('everything')
		.on('postgres_changes', { event: '*', schema: 'public', table: 'recipes' }, (p) => {
			app.recipes = sortRecipes(applyChange(app.recipes, p.eventType, p.new as Recipe, p.old));
			save('recipes', app.recipes);
		})
		.on('postgres_changes', { event: '*', schema: 'public', table: 'recipe_notes' }, (p) => {
			const row = (p.eventType === 'DELETE' ? p.old : p.new) as RecipeNote;
			const rid =
				row.recipe_id ??
				Object.keys(app.notes).find((k) => app.notes[k].some((n) => n.id === row.id));
			if (!rid) return;
			app.notes[rid] = applyChange(app.notes[rid] ?? [], p.eventType, p.new as RecipeNote, p.old);
			save('notes', app.notes);
		})
		.on('postgres_changes', { event: '*', schema: 'public', table: 'meal_plan' }, (p) => {
			app.plan = applyChange(app.plan, p.eventType, p.new as PlanEntry, p.old);
			save('plan', app.plan);
		})
		.on('postgres_changes', { event: '*', schema: 'public', table: 'shopping_items' }, (p) => {
			app.shopping = applyChange(app.shopping, p.eventType, p.new as ShoppingItem, p.old);
			save('shopping', app.shopping);
		})
		.subscribe((status) => {
			// After a reconnect we may have missed changes: catch up.
			if (status === 'SUBSCRIBED') void refreshAll();
		});
}

function check<T>(res: { data: T; error: { message: string } | null }): T {
	if (res.error)
		throw new Error(
			app.online ? res.error.message : 'Du bist offline. Versuch es nochmal, wenn du Empfang hast.'
		);
	return res.data;
}

// ─── Recipes ────────────────────────────────────────────────────────────

export async function refreshRecipes() {
	const data = check(await supabase.from('recipes').select('*'));
	app.recipes = sortRecipes(data as Recipe[]);
	save('recipes', app.recipes);
}

export async function saveRecipe(id: string | null, draft: RecipeDraft): Promise<Recipe> {
	const query = id
		? supabase.from('recipes').update(draft).eq('id', id).select().single()
		: supabase.from('recipes').insert(draft).select().single();
	const row = check(await query) as Recipe;
	app.recipes = sortRecipes(applyChange(app.recipes, 'UPSERT', row, {}));
	save('recipes', app.recipes);
	return row;
}

export async function setFavorite(recipe: Recipe, favorite: boolean) {
	recipe.favorite = favorite;
	check(await supabase.from('recipes').update({ favorite }).eq('id', recipe.id));
	save('recipes', app.recipes);
}

export async function deleteRecipe(recipe: Recipe) {
	check(await supabase.from('recipes').delete().eq('id', recipe.id));
	await deleteImage(recipe.image_path).catch(() => {});
	app.recipes = app.recipes.filter((r) => r.id !== recipe.id);
	app.plan = app.plan.filter((p) => p.recipe_id !== recipe.id);
	save('recipes', app.recipes);
	save('plan', app.plan);
}

// ─── Notes ("more garlic next time") ────────────────────────────────────

export async function refreshNotes(recipeId: string) {
	if (!app.online) return;
	const data = check(
		await supabase.from('recipe_notes').select('*').eq('recipe_id', recipeId).order('created_at')
	);
	app.notes[recipeId] = data as RecipeNote[];
	save('notes', app.notes);
}

export async function addNote(recipeId: string, body: string) {
	const row = check(
		await supabase.from('recipe_notes').insert({ recipe_id: recipeId, body }).select().single()
	) as RecipeNote;
	app.notes[recipeId] = applyChange(app.notes[recipeId] ?? [], 'INSERT', row, {});
	save('notes', app.notes);
}

export async function deleteNote(note: RecipeNote) {
	check(await supabase.from('recipe_notes').delete().eq('id', note.id));
	app.notes[note.recipe_id] = (app.notes[note.recipe_id] ?? []).filter((n) => n.id !== note.id);
	save('notes', app.notes);
}

// ─── Weekly planner ─────────────────────────────────────────────────────

export async function refreshPlan() {
	// Keep a window around today: 4 weeks back, 8 weeks ahead.
	const from = new Date(Date.now() - 28 * 864e5).toISOString().slice(0, 10);
	const to = new Date(Date.now() + 56 * 864e5).toISOString().slice(0, 10);
	const data = check(await supabase.from('meal_plan').select('*').gte('day', from).lte('day', to));
	app.plan = data as PlanEntry[];
	save('plan', app.plan);
}

export async function addToPlan(day: string, recipe: Recipe, servings = recipe.servings) {
	const row = check(
		await supabase
			.from('meal_plan')
			.insert({ day, recipe_id: recipe.id, servings })
			.select()
			.single()
	) as PlanEntry;
	app.plan = applyChange(app.plan, 'INSERT', row, {});
	save('plan', app.plan);
}

export async function updatePlanServings(entry: PlanEntry, servings: number) {
	entry.servings = servings;
	check(await supabase.from('meal_plan').update({ servings }).eq('id', entry.id));
	save('plan', app.plan);
}

export async function removeFromPlan(entry: PlanEntry) {
	check(await supabase.from('meal_plan').delete().eq('id', entry.id));
	app.plan = app.plan.filter((p) => p.id !== entry.id);
	save('plan', app.plan);
}

// ─── Shopping list ──────────────────────────────────────────────────────

export async function refreshShopping() {
	const data = check(await supabase.from('shopping_items').select('*').order('created_at'));
	app.shopping = data as ShoppingItem[];
	save('shopping', app.shopping);
}

export async function addShoppingItems(
	items: Pick<ShoppingItem, 'name' | 'amount' | 'recipe_id'>[]
) {
	if (!items.length) return;
	const rows = check(
		await supabase.from('shopping_items').insert(items).select()
	) as ShoppingItem[];
	for (const row of rows) app.shopping = applyChange(app.shopping, 'INSERT', row, {});
	save('shopping', app.shopping);
}

export async function updateShoppingItem(
	item: ShoppingItem,
	patch: Partial<Pick<ShoppingItem, 'name' | 'amount' | 'checked'>>
) {
	const before = { ...item };
	Object.assign(item, patch);
	save('shopping', app.shopping);
	const res = await supabase.from('shopping_items').update(patch).eq('id', item.id);
	if (res.error) {
		Object.assign(item, before);
		check(res);
	}
}

export async function removeShoppingItems(ids: string[]) {
	if (!ids.length) return;
	check(await supabase.from('shopping_items').delete().in('id', ids));
	app.shopping = app.shopping.filter((i) => !ids.includes(i.id));
	save('shopping', app.shopping);
}
