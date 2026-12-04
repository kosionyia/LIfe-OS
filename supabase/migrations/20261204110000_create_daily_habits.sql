alter table public.categories
add constraint categories_owner_id_key unique (owner_id, id);

create table public.habits (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  category_id uuid not null,
  name text not null,
  daily_target numeric not null,
  unit text not null,
  created_at timestamptz not null default now(),
  constraint habits_category_owner_fkey foreign key (owner_id, category_id)
    references public.categories (owner_id, id),
  constraint habits_valid_name check (
    char_length(name) between 1 and 80
    and name = btrim(name)
    and name ~ '[^[:space:]]'
    and name !~ '[[:cntrl:]]'
  ),
  constraint habits_valid_unit check (
    char_length(unit) between 1 and 32
    and unit = btrim(unit)
    and unit ~ '[^[:space:]]'
    and unit !~ '[[:cntrl:]]'
  ),
  constraint habits_valid_daily_target check (
    daily_target > 0 and daily_target < 1000000000
    and daily_target = round(daily_target, 3)
  )
);

create unique index habits_owner_category_name_key
on public.habits (owner_id, category_id, lower(name));

alter table public.habits enable row level security;
revoke all on public.habits from public, anon, authenticated;
grant select, insert (owner_id, category_id, name, daily_target, unit)
on public.habits to authenticated;

create policy "Owner can read their habits"
on public.habits for select to authenticated
using (owner_id = (select auth.uid()));

create policy "Owner can create their habits"
on public.habits for insert to authenticated
with check (owner_id = (select auth.uid()));
