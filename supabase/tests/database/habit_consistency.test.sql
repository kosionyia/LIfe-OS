begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(15);

select
  'ec3dbc24-a880-4620-a729-93ce9c21aa40'::uuid as owner_id,
  'b15b2e42-477c-49cf-8883-84fcc476a83c'::uuid as category_id,
  'a4766188-e791-41bd-a975-1fe796fa3301'::uuid as reading_id,
  'da67b5c1-b53e-483b-b328-b5a6259fb07b'::uuid as stretch_id,
  (statement_timestamp() at time zone 'Africa/Lagos')::date as today
\gset

insert into auth.users (id, email) values (:'owner_id', 'habit-test@example.test');
insert into public.profiles (id) values (:'owner_id');
insert into public.categories (id, owner_id, name) values (:'category_id', :'owner_id', 'Routine');

insert into public.habits (id, owner_id, category_id, name, tracking_type, daily_target, unit, weekdays, created_at)
values (
  :'reading_id', :'owner_id', :'category_id', 'Reading', 'numeric', 10, 'pages',
  array(select d::smallint from generate_series(1, 7) as days(d) where d <> extract(isodow from :'today'::date - 4)),
  (:'today'::date - 6)::timestamp at time zone 'Africa/Lagos'
);
insert into public.habits (id, owner_id, category_id, name, tracking_type, created_at)
values (:'stretch_id', :'owner_id', :'category_id', 'Stretch', 'checkbox',
  (:'today'::date - 40)::timestamp at time zone 'Africa/Lagos');
insert into public.habits (owner_id, category_id, name, tracking_type, weekdays)
values (:'owner_id', :'category_id', 'New habit', 'checkbox',
  array[extract(isodow from :'today'::date + 1)::smallint]);

insert into public.habit_versions (owner_id, habit_id, valid_from, weekdays, tracking_type, daily_target)
values (:'owner_id', :'reading_id', :'today'::date - 3, array[1,2,3,4,5,6,7], 'numeric', 20);
insert into public.activity_logs (owner_id, habit_id, activity_on, quantity, idempotency_key)
select :'owner_id', :'reading_id', :'today'::date - days_back, quantity, gen_random_uuid()
from (values (6, 12), (5, 5), (5, 5), (4, 30), (3, 20), (2, 20), (1, 10), (0, 10), (-1, 20)) as logs(days_back, quantity);
insert into public.habit_day_exceptions (owner_id, habit_id, local_date, kind)
values (:'owner_id', :'reading_id', :'today'::date - 3, 'rest');
insert into public.habit_checkoffs (owner_id, habit_id, activity_on)
select :'owner_id', :'stretch_id', :'today'::date - days_back
from generate_series(1, 40) as days(days_back);

set local role authenticated;
set local request.jwt.claim.sub = :'owner_id';

select is(
  (select array_agg(local_date order by local_date)
    from public.eligible_habit_days(:'reading_id', :'today'::date - 5, :'today'::date - 2)),
  array[:'today'::date - 5, :'today'::date - 2],
  'Both range endpoints count, but unscheduled and rest days between them do not'
);
select is(
  (select count(*) from public.eligible_habit_days(:'reading_id', :'today', :'today'::date + 7)),
  0::bigint,
  'Neither a partially completed day today nor a future entry that meets its target counts'
);

select is(
  (select array[completed_days, eligible_days, current_streak, longest_streak]
    from public.list_habit_consistency() where name = 'Reading'),
  array[3, 4, 0, 3],
  'Older targets apply on their dates, and off-schedule days and rest leave streaks intact'
);
select is(
  (select array_agg(day->>'status' order by position)
    from public.list_habit_consistency(),
      jsonb_array_elements(recent_days) with ordinality as history(day, position)
    where name = 'Reading' and position >= 22),
  array['completed', 'completed', 'unscheduled', 'rest', 'completed', 'partial', 'partial'],
  'The 28-day grid uses the same daily statuses as habit history'
);
select is(
  (select array[completed_days, eligible_days, current_streak, longest_streak]
    from public.list_habit_consistency() where name = 'Stretch'),
  array[27, 27, 40, 40],
  'A pending today leaves the streak intact, and streaks extend beyond the consistency window'
);
select is(
  (select array[completed_days, eligible_days, jsonb_array_length(recent_days)]
    from public.list_habit_consistency() where name = 'New habit'),
  array[0, 0, 28],
  'New off-schedule habits have zero eligible days and still show the full date window'
);
select is(
  (select recent_days->0->>'status' from public.list_habit_consistency() where name = 'New habit'),
  'before-start',
  'Dates before a habit starts have their own status'
);

select lives_ok(
  format('select public.change_habit_day_exception(%L, %L, %L)', :'stretch_id', :'today', 'skip'),
  'The owner can skip a scheduled habit today'
);
select is(
  (select array[completed_days, eligible_days, current_streak, longest_streak]
    from public.list_habit_consistency() where name = 'Stretch'),
  array[27, 28, 0, 40],
  'A skip takes effect immediately and preserves the longest streak'
);
select is(
  (select array[(habit->>'completed_days')::integer, (habit->>'eligible_days')::integer]
    from jsonb_array_elements(public.preview_review('weekly', :'today')#>'{metrics,habits}') as habit
    where habit->>'id' = :'stretch_id'),
  array[extract(isodow from :'today'::date)::integer - 1, extract(isodow from :'today'::date)::integer],
  'The weekly review also counts today as eligible and unmet after a skip'
);

select is(
  public.record_habit_activity(:'reading_id', gen_random_uuid(), :'today', 10, null),
  'saved',
  'The owner can finish today by adding to previous numeric progress'
);
select is(
  (select array[completed_days, eligible_days, current_streak, longest_streak]
    from public.list_habit_consistency() where name = 'Reading'),
  array[4, 5, 1, 3],
  'A completed today updates the rate and starts a new streak after an unmet day'
);

set local request.jwt.claim.sub = 'ca5c0e92-6ca0-4919-b691-237d60e65341';
select is((select count(*) from public.list_habit_consistency()), 0::bigint, 'A different user cannot read the owner’s habit metrics');
select is((select count(*) from public.eligible_habit_days(:'stretch_id')), 0::bigint,
  'A different user cannot read eligible dates for a known habit');
select ok(not has_function_privilege('anon', 'public.eligible_habit_days(uuid,date,date)', 'execute'),
  'Anonymous users cannot query eligible days');
select * from finish();
rollback;
