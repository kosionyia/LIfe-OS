create table public.categories (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id),
  name text not null,
  created_at timestamptz not null default now(),
  constraint categories_valid_name check (
    char_length(name) between 1 and 80
    and name = btrim(name)
    and name ~ '[^[:space:]]'
    and name !~ '[[:cntrl:]]'
  )
);

create unique index categories_owner_name_key
on public.categories (owner_id, lower(name));

alter table public.categories enable row level security;
revoke all on public.categories from public, anon, authenticated;
grant select, insert (owner_id, name) on public.categories to authenticated;

create policy "Owner can read their categories"
on public.categories
for select
to authenticated
using (owner_id = (select auth.uid()));

create policy "Owner can create their categories"
on public.categories
for insert
to authenticated
with check (owner_id = (select auth.uid()));
