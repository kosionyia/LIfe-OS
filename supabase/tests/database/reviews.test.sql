begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(15);

select
  '56369e42-c611-45b5-bf8e-8a0e51cc1071'::uuid as owner_id,
  'a4c079f0-fb55-4f16-9862-25c93444f25a'::uuid as category_id,
  '79488741-8492-487e-99e8-9992e2743dae'::uuid as habit_id,
  '8887635b-ddab-4571-8ec3-163cd14389a6'::uuid as total_id,
  '074d47cd-b3fb-430d-87d9-55487817d052'::uuid as snapshot_id,
  'ec1ac022-ae27-4b05-9540-6d508a0792da'::uuid as entry_id,
  (statement_timestamp() at time zone 'Africa/Lagos')::date as today,
  date_trunc('week', statement_timestamp() at time zone 'Africa/Lagos')::date as monday,
  date_trunc('month', statement_timestamp() at time zone 'Africa/Lagos')::date as month_start
\gset

insert into auth.users (id, email) values (:'owner_id', 'reviews-test@example.test');
insert into public.profiles (id) values (:'owner_id');
insert into public.categories (id, owner_id, name) values (:'category_id', :'owner_id', 'Routine');
insert into public.habits (id, owner_id, category_id, name, tracking_type, daily_target, unit, created_at)
values (:'habit_id', :'owner_id', :'category_id', 'Reading', 'numeric', 10, 'pages', now() - interval '45 days');
insert into public.activity_logs (owner_id, habit_id, quantity, activity_on, idempotency_key)
values (:'owner_id', :'habit_id', 12, :'today', gen_random_uuid());
insert into public.habit_day_exceptions (owner_id, habit_id, local_date, kind)
values (:'owner_id', :'habit_id', :'today'::date - 1, 'rest');

insert into public.goals (id, owner_id, category_id, title, horizon, progress_method, progress_target, progress_unit)
values
  (:'total_id', :'owner_id', :'category_id', 'Read more', 'undated', 'accumulation', 50, 'pages'),
  (:'snapshot_id', :'owner_id', :'category_id', 'Savings', 'undated', 'snapshot', 100000, '₦');
insert into public.goal_progress_entries (id, owner_id, goal_id, method, value, unit, request_id, activity_on, recorded_at)
values
  (:'entry_id', :'owner_id', :'total_id', 'accumulation', 2, 'pages', gen_random_uuid(), :'today', clock_timestamp()),
  (gen_random_uuid(), :'owner_id', :'total_id', 'accumulation', 3, 'pages', gen_random_uuid(), :'today', clock_timestamp()),
  (gen_random_uuid(), :'owner_id', :'snapshot_id', 'snapshot', 50000, '₦', gen_random_uuid(), :'today', clock_timestamp()),
  (gen_random_uuid(), :'owner_id', :'snapshot_id', 'snapshot', 70000, '₦', gen_random_uuid(), :'today', clock_timestamp() + interval '1 second');
insert into public.tasks (owner_id, goal_id, title, completed_at) values (:'owner_id', :'total_id', 'Find book', now());
insert into public.milestones (owner_id, goal_id, title, completed_at)
values (:'owner_id', :'total_id', 'Make the reading list', :'monday'::date::timestamp at time zone 'Africa/Lagos');

set local role authenticated;
set local request.jwt.claim.sub = :'owner_id';

select public.preview_review('weekly', :'today') as weekly \gset
select public.preview_review('monthly', :'month_start') as monthly \gset
select public.preview_review('monthly', :'month_start'::date - 1) as last_month \gset

select is(
  array[:'weekly'::jsonb->>'starts_on', :'weekly'::jsonb->>'ends_on', :'weekly'::jsonb->>'through_on'],
  array[:'monday'::text, (:'monday'::date + 6)::text, :'today'::text],
  'Weekly reviews start Monday and cut off today in Lagos'
);
select is(
  array[:'monthly'::jsonb->>'starts_on', :'monthly'::jsonb->>'ends_on', :'monthly'::jsonb->>'through_on'],
  array[:'month_start'::text, ((:'month_start'::date + interval '1 month')::date - 1)::text, :'today'::text],
  'Monthly reviews use calendar months'
);
select is(
  :'last_month'::jsonb->>'through_on', (:'month_start'::date - 1)::text,
  'Closed months include the last day of that month'
);
select is(
  array[:'weekly'::jsonb#>>'{metrics,habit_entries}', :'weekly'::jsonb#>>'{metrics,goal_entries}',
    :'weekly'::jsonb#>>'{metrics,active_days}', :'weekly'::jsonb#>>'{metrics,tasks_done}', :'weekly'::jsonb#>>'{metrics,milestones_done}'],
  array['1','4','1','1','1'],
  'Metrics count saved activity and completions within the reviewed dates'
);
select is(
  array[:'weekly'::jsonb#>>'{metrics,habits,0,completed_days}', :'weekly'::jsonb#>>'{metrics,habits,0,eligible_days}'],
  array['1', greatest(1, extract(isodow from :'today'::date)::integer - 1)::text],
  'Habit metrics include the completed current day and exclude planned rest'
);
select is(
  array[:'weekly'::jsonb#>>'{metrics,goal_updates,0,value}', :'weekly'::jsonb#>>'{metrics,goal_updates,1,value}',
    :'weekly'::jsonb#>>'{metrics,goal_updates,1,target}'],
  array['5','70000','100000'],
  'Running totals sum the period and snapshots keep the latest amount and its target'
);

select public.save_review('weekly', :'today', '{"worked":"Made time to read"}') as review_id \gset
select is(
  (select reflection->>'worked' from public.reviews where id = :'review_id'),
  'Made time to read',
  'Saving persists the reflection'
);
select is(
  public.save_review('weekly', :'today', '{"worked":"A second submit"}'), :'review_id'::uuid,
  'A retry opens the snapshot already saved for that period and cutoff'
);
select is(
  public.change_activity_entry('goal_progress', :'entry_id', 0, true, null, null, null), 'deleted',
  'A source entry can be corrected after saving a review'
);
select is(
  (select metrics_snapshot from public.reviews where id = :'review_id'),
  :'weekly'::jsonb->'metrics', 'Saved metrics are frozen after a source entry changes'
);
select is(
  public.preview_review('weekly', :'today')->>'saved_id', :'review_id',
  'The period selector can reopen the saved snapshot'
);
select is(
  public.preview_review('monthly', :'today')#>>'{metrics,goal_updates,0,value}',
  '3', 'A fresh review uses corrected source data'
);
select throws_ok(
  format('select public.save_review(%L, %L, %L)', 'monthly', :'today', '{"worked":123}'),
  '22023', 'Invalid reflection.', 'Reflection fields must be text'
);
select ok(
  not has_table_privilege('authenticated', 'public.reviews', 'UPDATE')
    and not has_function_privilege('anon', 'public.save_review(text,date,jsonb)', 'execute'),
  'Saved snapshots cannot be changed by direct writes and anonymous users cannot save'
);
set local request.jwt.claim.sub = 'a5c23967-0073-45d7-9d4a-560c3aa76c29';
select ok(
  (select count(*) from public.reviews) = 0 and public.preview_review('weekly', :'today') is null
    and public.save_review('weekly', :'today', '{}') is null,
  'Another authenticated user cannot read, generate or save the owner’s reviews'
);

select * from finish();
rollback;
