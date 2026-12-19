import { formatNumber, isHeading, splitIngredient } from './ingredients.ts';
import { addShoppingItems, app, updateShoppingItem } from './store.svelte.ts';
import type { Recipe } from './types.ts';

interface Line {
	key: string;
	name: string;
	unit: string;
	qty: number | null;
	decimalComma: boolean;
	recipe_id: string | null;
}

const normalize = (name: string) =>
	name
		.toLowerCase()
		.replace(/\(.*?\)/g, '')
		.replace(/,.*$/, '') // "onion, finely chopped" → "onion"
		.replace(/\s+/g, ' ')
		.trim();

function amountText(qty: number | null, unit: string, decimalComma: boolean) {
	if (qty === null) return '';
	const metric = /^(g|gr|kg|mg|ml|cl|dl|l)$/.test(unit);
	return unit
		? `${formatNumber(qty, decimalComma, metric)} ${unit}`
		: formatNumber(qty, decimalComma);
}

/**
 * Adds the ingredients of one or more recipes to the shopping list, scaled,
 * and merges items that are already on the list ("200 g flour" + "100 g flour" → "300 g flour").
 * Returns how many lines were added or updated.
 */
export async function addRecipesToList(entries: { recipe: Recipe; servings: number }[]) {
	const merged = new Map<string, Line>();
	const loose: Line[] = []; // lines we can't add up (different units, no amount)

	for (const { recipe, servings } of entries) {
		const factor = servings / recipe.servings;
		for (const raw of recipe.ingredients) {
			if (!raw.trim() || isHeading(raw)) continue;
			const p = splitIngredient(raw, factor);
			if (!p.name) continue;
			const line: Line = { ...p, key: `${normalize(p.name)}|${p.unit}`, recipe_id: recipe.id };
			const existing = merged.get(line.key);
			if (!existing) merged.set(line.key, line);
			else if (existing.qty !== null && line.qty !== null) existing.qty += line.qty;
			else if (existing.qty === null && line.qty === null)
				continue; // "salt" twice → once
			else loose.push(line);
		}
	}

	const toInsert: { name: string; amount: string; recipe_id: string | null }[] = [];
	const updates: Promise<void>[] = [];

	for (const line of [...merged.values(), ...loose]) {
		const onList = app.shopping.find((i) => {
			if (i.checked) return false;
			const a = splitIngredient(`${i.amount} ${i.name}`);
			return `${normalize(a.name)}|${a.unit}` === line.key;
		});
		if (onList) {
			const a = splitIngredient(`${onList.amount} ${onList.name}`);
			if (a.qty !== null && line.qty !== null) {
				updates.push(
					updateShoppingItem(onList, {
						amount: amountText(a.qty + line.qty, line.unit, line.decimalComma)
					})
				);
			}
			// same item without amounts ("salt") is already on the list: skip
			if (a.qty !== null || line.qty === null) continue;
		}
		toInsert.push({
			name: line.name,
			amount: amountText(line.qty, line.unit, line.decimalComma),
			recipe_id: line.recipe_id
		});
	}

	await Promise.all([...updates, addShoppingItems(toInsert)]);
	return toInsert.length + updates.length;
}
