-- à la carte: database schema
-- Run once in Supabase: Dashboard → SQL Editor → New query → paste → Run.
-- Safe to re-run: it only creates what is missing.

-- ─── Who may use the app ────────────────────────────────────────────────
-- Only emails in this table can read or write anything.
-- Add your two addresses separately (see README), not in this file: the repo is public.
create table if not exists public.members (
  email text primary key
);
alter table public.members enable row level security;
-- no policies on members: nobody can read or change it through the API.

create or replace function public.is_member()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.members
    where lower(email) = lower(auth.jwt() ->> 'email')
  );
$$;
grant execute on function public.is_member() to authenticated;

-- ─── Recipes ────────────────────────────────────────────────────────────
create table if not exists public.recipes (
  id            uuid primary key default gen_random_uuid(),
  title         text not null,
  description   text not null default '',
  servings      int  not null default 2 check (servings > 0),
  prep_minutes  int check (prep_minutes >= 0),
  cook_minutes  int check (cook_minutes >= 0),
  tags          text[] not null default '{}',
  ingredients   text[] not null default '{}',  -- one line each, e.g. "200 g flour"; "Sauce:" = section heading
  steps         text[] not null default '{}',
  image_path    text,
  source_url    text,
  favorite      boolean not null default false,
  created_by    uuid default auth.uid() references auth.users on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table if not exists public.recipe_notes (
  id           uuid primary key default gen_random_uuid(),
  recipe_id    uuid not null references public.recipes on delete cascade,
  body         text not null,
  author_email text default (auth.jwt() ->> 'email'),
  created_at   timestamptz not null default now()
);
create index if not exists recipe_notes_recipe_idx on public.recipe_notes (recipe_id);

-- ─── Weekly planner ─────────────────────────────────────────────────────
create table if not exists public.meal_plan (
  id         uuid primary key default gen_random_uuid(),
  day        date not null,
  recipe_id  uuid not null references public.recipes on delete cascade,
  servings   int not null default 2 check (servings > 0),
  created_at timestamptz not null default now()
);
create index if not exists meal_plan_day_idx on public.meal_plan (day);

-- ─── Shopping list ──────────────────────────────────────────────────────
create table if not exists public.shopping_items (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  amount     text not null default '',
  checked    boolean not null default false,
  recipe_id  uuid references public.recipes on delete set null,
  created_at timestamptz not null default now()
);

-- ─── Keep updated_at fresh ──────────────────────────────────────────────
create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;
drop trigger if exists recipes_touch on public.recipes;
create trigger recipes_touch before update on public.recipes
  for each row execute function public.touch_updated_at();

-- ─── Access rules: members only ─────────────────────────────────────────
do $$
declare t text;
begin
  foreach t in array array['recipes', 'recipe_notes', 'meal_plan', 'shopping_items'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('drop policy if exists "members only" on public.%I', t);
    execute format(
      'create policy "members only" on public.%I for all to authenticated
         using (public.is_member()) with check (public.is_member())', t);
  end loop;
end $$;

-- ─── Live sync between your phones ──────────────────────────────────────
do $$
declare t text;
begin
  foreach t in array array['recipes', 'recipe_notes', 'meal_plan', 'shopping_items'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- ─── Recipe photos ──────────────────────────────────────────────────────
-- Public bucket so photos load fast and can be cached offline.
-- File names are random UUIDs; only members can upload or delete.
insert into storage.buckets (id, name, public)
values ('recipe-images', 'recipe-images', true)
on conflict (id) do nothing;

drop policy if exists "members read photos" on storage.objects;
create policy "members read photos" on storage.objects for select to authenticated
  using (bucket_id = 'recipe-images' and public.is_member());

drop policy if exists "members upload photos" on storage.objects;
create policy "members upload photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'recipe-images' and public.is_member());

drop policy if exists "members update photos" on storage.objects;
create policy "members update photos" on storage.objects for update to authenticated
  using (bucket_id = 'recipe-images' and public.is_member());

drop policy if exists "members delete photos" on storage.objects;
create policy "members delete photos" on storage.objects for delete to authenticated
  using (bucket_id = 'recipe-images' and public.is_member());
