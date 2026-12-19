export interface Recipe {
	id: string;
	title: string;
	description: string;
	servings: number;
	prep_minutes: number | null;
	cook_minutes: number | null;
	tags: string[];
	ingredients: string[];
	steps: string[];
	image_path: string | null;
	source_url: string | null;
	favorite: boolean;
	created_at: string;
	updated_at: string;
}

export type RecipeDraft = Omit<Recipe, 'id' | 'created_at' | 'updated_at'>;

export interface RecipeNote {
	id: string;
	recipe_id: string;
	body: string;
	author_email: string | null;
	created_at: string;
}

export interface PlanEntry {
	id: string;
	day: string; // YYYY-MM-DD
	recipe_id: string;
	servings: number;
	created_at: string;
}

export interface ShoppingItem {
	id: string;
	name: string;
	amount: string;
	checked: boolean;
	recipe_id: string | null;
	created_at: string;
}
