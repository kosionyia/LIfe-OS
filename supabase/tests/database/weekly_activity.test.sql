begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(11);

select
  '55ab1718-d1b2-4fd0-89dd-5bb219f689dd'::uuid as owner_id,
  'ab320f1b-8730-446b-b0ff-46dce8860e8a'::uuid as category_id,
  'bad55e80-5bb1-4f05-b732-524be98162b2'::uuid as reading_id,
  'd6712b1b-d782-42c6-870c-dd4595b1b76a'::uuid as stretch_id,
  '0fabb395-e51e-44ee-b412-c25743c9a9b3'::uuid as goal_id,
  '14933790-1a3c-4fa1-a3ab-37b63f0f09ac'::uuid as goal_entry_id,
  (statement_timestamp() at time zone 'Africa/Lagos')::date as today,
  date_trunc('week', statement_timestamp() at time zone 'Africa/Lagos')::date as monday
\gset

insert into auth.users (id, email) values (:'owner_id', 'weekly-activity-test@example.test');
insert into public.profiles (id) values (:'owner_id');
insert into public.categories (id, owner_id, name) values (:'category_id', :'owner_id', 'Routine');

insert into public.habits (id, owner_id, category_id, name, tracking_type, daily_target, unit, created_at)
values
  (:'reading_id', :'owner_id', :'category_id', 'Reading', 'numeric', 10, 'pages', now() - interval '40 days'),
  (:'stretch_id', :'owner_id', :'category_id', 'Stretch', 'checkbox', null, null, now() - interval '40 days');
insert into public.goals (id, owner_id, category_id, title, horizon, progress_method, created_at)
values (:'goal_id', :'owner_id', :'category_id', 'Portfolio', 'undated', 'manual', now() - interval '40 days');

insert into public.activity_logs (owner_id, habit_id, quantity, occurred_at, activity_on, idempotency_key)
values
  (:'owner_id', :'reading_id', 3, (:'monday'::date::timestamp at time zone 'Africa/Lagos') - interval '1 second', null, gen_random_uuid()),
  (:'owner_id', :'reading_id', 7, :'monday'::date::timestamp at time zone 'Africa/Lagos', null, gen_random_uuid()),
  (:'owner_id', :'reading_id', 12, now(), :'monday', gen_random_uuid()),
  (:'owner_id', :'reading_id', 30, now(), :'today'::date + 1, gen_random_uuid());
insert into public.habit_checkoffs (owner_id, habit_id, activity_on)
values (:'owner_id', :'stretch_id', :'monday');
insert into public.goal_progress_entries (id, owner_id, goal_id, method, value, request_id, activity_on)
values
  (:'goal_entry_id', :'owner_id', :'goal_id', 'manual', 30, gen_random_uuid(), :'monday'),
  (gen_random_uuid(), :'owner_id', :'goal_id', 'manual', 20, gen_random_uuid(), :'monday'::date - 5),
  (gen_random_uuid(), :'owner_id', :'goal_id', 'manual', 10, gen_random_uuid(), :'monday'::date - 21),
  (gen_random_uuid(), :'owner_id', :'goal_id', 'manual', 5, gen_random_uuid(), :'monday'::date - 22);

set local role authenticated;
set local request.jwt.claim.sub = :'owner_id';

select is(
  (select array[min(local_date), max(local_date), max(week_start)] from public.list_weekly_activity()),
  array[:'monday'::date - 21, :'today'::date, :'monday'::date],
  'The reporting window starts three Mondays ago and ends today in Lagos'
);
select is(
  (select array[habit_entries, goal_entries] from public.list_weekly_activity() where local_date = :'monday'::date - 1),
  array[1, 0],
  'An entry one second before Lagos Monday remains in the previous week'
);
select is(
  (select array[habit_entries, goal_entries] from public.list_weekly_activity() where local_date = :'monday'),
  array[3, 1],
  'Lagos midnight, backdated logs, check-offs, and goal updates count on their activity date'
);
select is(
  (select array[habit_entries, goal_entries] from public.list_weekly_activity() where local_date = :'monday'::date - 3),
  array[0, 0],
  'Days without recorded activity are included with zero entries'
);
select is(
  (select array[sum(habit_entries), sum(goal_entries), count(distinct week_start)] from public.list_weekly_activity()),
  array[4, 3, 4]::bigint[],
  'The four weeks include the first day and exclude older and future entries'
);
select is(
  public.change_activity_entry('goal_progress', :'goal_entry_id', 0, false, :'monday'::date - 5, 30, null),
  'saved',
  'An update can be corrected to a date in the previous week'
);
select is(
  (select array[
    max(goal_entries) filter (where local_date = :'monday'),
    max(goal_entries) filter (where local_date = :'monday'::date - 5)
  ] from public.list_weekly_activity()),
  array[0, 2],
  'Date corrections move the entry between weekly totals'
);
select is(
  public.change_activity_entry('goal_progress', :'goal_entry_id', 1, true, null, null, null),
  'deleted',
  'The corrected entry can be deleted'
);
select is(
  (select goal_entries from public.list_weekly_activity() where local_date = :'monday'::date - 5),
  1,
  'A deleted update is removed from the count'
);

set local request.jwt.claim.sub = '42d0ee8f-fd18-47d3-b72a-7b7091750685';
select is(
  (select sum(habit_entries + goal_entries) from public.list_weekly_activity()),
  0::bigint,
  'A different authenticated user cannot count the owner’s entries'
);
select ok(not has_function_privilege('anon', 'public.list_weekly_activity()', 'execute'), 'Anonymous users cannot call the function');
select * from finish();
rollback;
