# à la carte

Our recipe box: recipes, a weekly meal plan and a shared shopping list.
An installable web app (PWA) that works offline and syncs between our phones.

**Live:** https://marimilch.github.io/a-la-carte

## Features

- Recipes with photo, ingredients, steps, servings, times, tags, favorites
- **Scale servings**: amounts adjust (fractions for cups and spoons, decimals for grams and liters)
- **Cook mode**: one step at a time in big text; the screen stays on; ingredients used in each step are shown
- **Notes** per recipe ("more garlic next time"), dated and signed
- **Weekly planner**: put recipes on days, with servings per meal
- **Shopping list**: built from a recipe or the week's plan, duplicates combined, synced live
- **Import**: paste a recipe from Apple Notes (or anywhere), or a TikTok link (the caption is read), and check the result
- Works offline: the app and your last-synced data are kept on the phone

## Stack

SvelteKit 3 (static, client-only) · Supabase (Postgres, auth, storage, realtime) · GitHub Pages

## Develop

```sh
npm install
npm run dev     # http://localhost:5173
npm run check   # types
npm run build   # static site in build/
```

Pushing to `main` deploys via GitHub Actions.

## Supabase setup (one time)

1. **SQL Editor → New query**: paste `supabase/schema.sql` and run it.
2. Add your email addresses (in the SQL editor; they're not stored in this repo):
   ```sql
   insert into public.members (email) values ('you@example.com'), ('partner@example.com');
   ```
3. **Authentication → Sign In / Providers → Email**: turn **off** "Confirm email".
4. Both of you create an account in the app.
5. **Authentication → Sign In / Providers**: turn **off** "Allow new users to sign up".

Only addresses in `members` can see or change anything, enforced by row-level security in the database.

## TikTok import (Edge Function)

The browser can't read TikTok pages, so `supabase/functions/tiktok` fetches a video's caption.
Only signed-in members can call it. Deploy it once (and again after changing it):

```sh
npx supabase login
npx supabase functions deploy tiktok --project-ref xxinbjlogwxvqjlfhtlo --no-verify-jwt --use-api
```

`--no-verify-jwt` is fine: the function checks the caller itself via `public.is_member()`.
