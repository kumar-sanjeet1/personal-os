-- Workspace-scoped, immutable public identifiers for tasks and goals.
-- UUID primary/foreign keys remain authoritative internally.

create table if not exists public.workspace_entity_counters (
  owner_id uuid not null references auth.users(id) on delete cascade,
  entity_type text not null check (entity_type in ('task', 'goal')),
  last_value bigint not null default 0 check (last_value >= 0),
  updated_at timestamptz not null default now(),
  primary key (owner_id, entity_type)
);

alter table public.workspace_entity_counters enable row level security;
revoke all on public.workspace_entity_counters from anon, authenticated;

alter table public.tasks add column if not exists public_id text;
alter table public.goals add column if not exists public_id text;

-- Backfill oldest-first. On a partial rerun, existing identifiers are preserved
-- and unnumbered rows continue after the current maximum.
do $$
declare
  workspace record;
  current_max bigint;
begin
  for workspace in select distinct owner_id from public.tasks loop
    select coalesce(max(substring(public_id from '[0-9]+$')::bigint), 0)
      into current_max
      from public.tasks
      where owner_id = workspace.owner_id and public_id ~ '^TS-[0-9]+$';

    with missing as (
      select id, row_number() over (order by created_at, id) + current_max as sequence_number
      from public.tasks
      where owner_id = workspace.owner_id and public_id is null
    )
    update public.tasks task
      set public_id = 'TS-' || missing.sequence_number
      from missing
      where task.id = missing.id;
  end loop;

  for workspace in select distinct owner_id from public.goals loop
    select coalesce(max(substring(public_id from '[0-9]+$')::bigint), 0)
      into current_max
      from public.goals
      where owner_id = workspace.owner_id and public_id ~ '^GL-[0-9]+$';

    with missing as (
      select id, row_number() over (order by created_at, id) + current_max as sequence_number
      from public.goals
      where owner_id = workspace.owner_id and public_id is null
    )
    update public.goals goal
      set public_id = 'GL-' || missing.sequence_number
      from missing
      where goal.id = missing.id;
  end loop;
end;
$$;

insert into public.workspace_entity_counters (owner_id, entity_type, last_value)
select owner_id, 'task', coalesce(max(substring(public_id from '[0-9]+$')::bigint), 0)
from public.tasks
group by owner_id
on conflict (owner_id, entity_type) do update
set last_value = greatest(public.workspace_entity_counters.last_value, excluded.last_value),
    updated_at = now();

insert into public.workspace_entity_counters (owner_id, entity_type, last_value)
select owner_id, 'goal', coalesce(max(substring(public_id from '[0-9]+$')::bigint), 0)
from public.goals
group by owner_id
on conflict (owner_id, entity_type) do update
set last_value = greatest(public.workspace_entity_counters.last_value, excluded.last_value),
    updated_at = now();

alter table public.tasks alter column public_id set not null;
alter table public.goals alter column public_id set not null;

create unique index if not exists tasks_owner_public_id_uidx
  on public.tasks (owner_id, public_id);
create unique index if not exists goals_owner_public_id_uidx
  on public.goals (owner_id, public_id);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'tasks_public_id_format_check') then
    alter table public.tasks add constraint tasks_public_id_format_check check (public_id ~ '^TS-[1-9][0-9]*$');
  end if;
  if not exists (select 1 from pg_constraint where conname = 'goals_public_id_format_check') then
    alter table public.goals add constraint goals_public_id_format_check check (public_id ~ '^GL-[1-9][0-9]*$');
  end if;
end;
$$;

create or replace function public.orbit_assign_entity_public_id()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  counter_type text;
  prefix text;
  next_value bigint;
begin
  if tg_op = 'UPDATE' then
    if old.public_id is distinct from new.public_id then
      raise exception 'Readable identifiers are immutable';
    end if;
    return new;
  end if;

  if tg_table_name = 'tasks' then
    counter_type := 'task';
    prefix := 'TS-';
  elsif tg_table_name = 'goals' then
    counter_type := 'goal';
    prefix := 'GL-';
  else
    raise exception 'Unsupported readable-id table: %', tg_table_name;
  end if;

  insert into public.workspace_entity_counters (owner_id, entity_type, last_value)
  values (new.owner_id, counter_type, 1)
  on conflict (owner_id, entity_type) do update
    set last_value = public.workspace_entity_counters.last_value + 1,
        updated_at = now()
  returning last_value into next_value;

  new.public_id := prefix || next_value;
  return new;
end;
$$;

drop trigger if exists orbit_assign_task_public_id on public.tasks;
create trigger orbit_assign_task_public_id
before insert or update of public_id on public.tasks
for each row execute function public.orbit_assign_entity_public_id();

drop trigger if exists orbit_assign_goal_public_id on public.goals;
create trigger orbit_assign_goal_public_id
before insert or update of public_id on public.goals
for each row execute function public.orbit_assign_entity_public_id();

alter table public.task_events add column if not exists entity_public_id text;
alter table public.goal_events add column if not exists entity_public_id text;
alter table public.goal_events add column if not exists actor_agent_key text;
alter table public.goal_events add column if not exists actor_source text;

update public.task_events event
set entity_public_id = task.public_id
from public.tasks task
where event.task_id = task.id and event.entity_public_id is null;

update public.goal_events event
set entity_public_id = goal.public_id
from public.goals goal
where event.goal_id = goal.id and event.entity_public_id is null;

create or replace function public.orbit_stamp_event_public_id()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_table_name = 'task_events' then
    select public_id into new.entity_public_id from public.tasks where id = new.task_id and owner_id = new.owner_id;
  elsif tg_table_name = 'goal_events' then
    select public_id into new.entity_public_id from public.goals where id = new.goal_id and owner_id = new.owner_id;
  end if;
  return new;
end;
$$;

drop trigger if exists orbit_stamp_task_event_public_id on public.task_events;
create trigger orbit_stamp_task_event_public_id
before insert on public.task_events
for each row execute function public.orbit_stamp_event_public_id();

drop trigger if exists orbit_stamp_goal_event_public_id on public.goal_events;
create trigger orbit_stamp_goal_event_public_id
before insert on public.goal_events
for each row execute function public.orbit_stamp_event_public_id();

-- A view created with g.* does not automatically acquire later base-table
-- columns, so recreate it inside this transaction to expose goals.public_id.
drop view if exists public.goals_with_rollup;
create view public.goals_with_rollup
with (security_invoker = true)
as
select
  g.*,
  coalesce(r.included_count, 0)::integer as task_included_count,
  coalesce(r.completed_count, 0)::integer as task_completed_count,
  coalesce(r.blocked_count, 0)::integer as task_blocked_count,
  coalesce(r.skipped_count, 0)::integer as task_skipped_count,
  coalesce(r.excluded_count, 0)::integer as task_excluded_count,
  case
    when g.progress_mode = 'task' then coalesce(r.completed_count, 0)::numeric
    else g.current_value
  end as effective_current_value,
  case
    when g.progress_mode = 'task' and g.target_value is null then coalesce(r.included_count, 0)::numeric
    else g.target_value
  end as effective_target_value,
  case
    when g.progress_mode = 'task' and g.target_value is not null and g.target_value > 0
      then least(100, greatest(0, round((coalesce(r.completed_count, 0)::numeric / g.target_value) * 100)))
    when g.progress_mode = 'task' and g.target_value is null and coalesce(r.included_count, 0) > 0
      then least(100, greatest(0, round((coalesce(r.completed_count, 0)::numeric / r.included_count) * 100)))
    when g.progress_mode = 'metric' and g.target_value is not null and g.target_value > 0
      then least(100, greatest(0, round((g.current_value / g.target_value) * 100)))
    else 0
  end::integer as effective_progress,
  case
    when g.status = 'completed' then 'completed'
    when g.progress_mode = 'task' and g.target_value is not null and coalesce(r.completed_count, 0) >= g.target_value then 'ready'
    when g.progress_mode = 'task' and g.target_value is null and coalesce(r.included_count, 0) > 0 and r.completed_count = r.included_count then 'ready'
    when coalesce(r.blocked_count, 0) > 0 then 'blocked'
    when coalesce(r.included_count, 0) = 0 then 'empty'
    else 'in_progress'
  end as rollup_health
from public.goals g
left join lateral (
  select
    count(*) filter (where t.contributes_to_goal and t.status <> 'skipped') as included_count,
    count(*) filter (where t.contributes_to_goal and t.status = 'done') as completed_count,
    count(*) filter (where t.contributes_to_goal and t.status = 'blocked') as blocked_count,
    count(*) filter (where t.contributes_to_goal and t.status = 'skipped') as skipped_count,
    count(*) filter (where not t.contributes_to_goal) as excluded_count
  from public.tasks t
  where t.goal_id = g.id
) r on true;

grant select on public.goals_with_rollup to authenticated;

comment on column public.tasks.public_id is 'Workspace-scoped immutable identifier shown as TS-###.';
comment on column public.goals.public_id is 'Workspace-scoped immutable identifier shown as GL-###.';
comment on table public.workspace_entity_counters is 'Internal atomic counters for readable workspace entity identifiers.';
