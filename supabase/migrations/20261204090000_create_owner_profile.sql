create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade
);

-- An administrator assigns the one owner after creating their Auth account.
create unique index profiles_single_owner on public.profiles ((true));

alter table public.profiles enable row level security;
revoke all on public.profiles from public, anon, authenticated;
grant select on public.profiles to authenticated;

create policy "Owner can read their profile"
on public.profiles
for select
to authenticated
using (id = (select auth.uid()));
