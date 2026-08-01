-- TripzOS stability hardening v1
-- Additive goal rollups, trusted task capabilities, audit events, and voice vocabulary.

alter table public.goals add column if not exists status text not null default 'active';
alter table public.goals add column if not exists progress_mode text not null default 'metric';
alter table public.goals add column if not exists completed_at timestamptz;
alter table public.goals add column if not exists completed_by_user_id uuid references auth.users(id);

do $$
begin
  alter table public.goals add constraint goals_status_check
    check (status in ('active', 'completed'));
exception when duplicate_object then null;
end $$;

do $$
begin
  alter table public.goals add constraint goals_progress_mode_check
    check (progress_mode in ('metric', 'task'));
exception when duplicate_object then null;
end $$;

-- Existing measurable goals keep their metric values. Targetless goals become task-driven.
update public.goals
set progress_mode = case when target_value is null then 'task' else 'metric' end
where progress_mode = 'metric' and target_value is null;

alter table public.tasks add column if not exists contributes_to_goal boolean not null default true;

alter table public.team_members add column if not exists task_scope text not null default 'assigned';
alter table public.team_members add column if not exists can_finalize_tasks boolean not null default false;

do $$
begin
  alter table public.team_members add constraint team_members_task_scope_check
    check (task_scope in ('assigned', 'all'));
exception when duplicate_object then null;
end $$;

-- Arya and Kajal are trusted task operators, without broader manager/admin rights.
update public.team_members tm
set task_scope = 'all', can_finalize_tasks = true
from public.profiles p
where p.id = tm.user_id
  and lower(p.display_name) in ('arya', 'kajal');

create table if not exists public.goal_events (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  goal_id uuid not null references public.goals(id) on delete cascade,
  event_type text not null,
  note text,
  before_value jsonb,
  after_value jsonb,
  actor_user_id uuid references auth.users(id),
  actor_name text,
  actor_role text,
  source text not null default 'pwa',
  created_at timestamptz not null default now()
);

create index if not exists goal_events_goal_created_idx
  on public.goal_events (goal_id, created_at desc);

create table if not exists public.workspace_vocabulary (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  canonical_text text not null,
  aliases text[] not null default '{}',
  term_type text not null default 'workspace',
  entity_id uuid,
  pronunciation_hint text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, canonical_text)
);

create index if not exists workspace_vocabulary_owner_active_idx
  on public.workspace_vocabulary (owner_id, active);

alter table public.goal_events enable row level security;
alter table public.workspace_vocabulary enable row level security;

drop policy if exists "workspace members read goal events" on public.goal_events;
create policy "workspace members read goal events" on public.goal_events
  for select using (public.orbit_is_workspace_member(owner_id));

drop policy if exists "workspace writers add goal events" on public.goal_events;
create policy "workspace writers add goal events" on public.goal_events
  for insert with check (public.orbit_can_write_workspace(owner_id));

drop policy if exists "workspace members read vocabulary" on public.workspace_vocabulary;
create policy "workspace members read vocabulary" on public.workspace_vocabulary
  for select using (public.orbit_is_workspace_member(owner_id));

drop policy if exists "workspace owner manages vocabulary" on public.workspace_vocabulary;
create policy "workspace owner manages vocabulary" on public.workspace_vocabulary
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

create or replace function public.orbit_can_finalize_tasks(target_owner uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select target_owner = auth.uid()
    or exists (
      select 1 from public.team_members tm
      where tm.owner_id = target_owner
        and tm.user_id = auth.uid()
        and tm.active
        and tm.can_write
        and tm.can_finalize_tasks
    );
$$;

create or replace function public.orbit_task_scope(target_owner uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select case
    when target_owner = auth.uid() then 'all'
    else coalesce((
      select tm.task_scope from public.team_members tm
      where tm.owner_id = target_owner and tm.user_id = auth.uid() and tm.active
      limit 1
    ), 'assigned')
  end;
$$;

create or replace function public.orbit_task_visible(target_owner uuid, target_assignee uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select target_owner = auth.uid()
    or public.orbit_task_scope(target_owner) = 'all'
    or exists (
      select 1
      from public.people person
      join public.profiles profile on regexp_replace(lower(profile.display_name), '[^a-z0-9]+', '', 'g') = regexp_replace(lower(person.name), '[^a-z0-9]+', '', 'g')
      where person.id = target_assignee and profile.id = auth.uid()
    );
$$;

drop policy if exists "team read access" on public.tasks;
drop policy if exists "team write access" on public.tasks;
drop policy if exists "scoped team task read" on public.tasks;
drop policy if exists "scoped team task insert" on public.tasks;
drop policy if exists "scoped team task update" on public.tasks;
drop policy if exists "workspace owner deletes tasks" on public.tasks;

create policy "scoped team task read" on public.tasks
  for select using (
    public.orbit_is_workspace_member(owner_id)
    and public.orbit_task_visible(owner_id, assignee_id)
    and (
      (stream_id is not null and public.orbit_is_work_stream(stream_id))
      or (project_id is not null and public.orbit_is_work_project(project_id))
      or (goal_id is not null and public.orbit_is_work_goal(goal_id))
    )
  );

create policy "scoped team task insert" on public.tasks
  for insert with check (
    public.orbit_can_write_workspace(owner_id)
    and public.orbit_task_visible(owner_id, assignee_id)
  );

create policy "scoped team task update" on public.tasks
  for update using (
    public.orbit_can_write_workspace(owner_id)
    and public.orbit_task_visible(owner_id, assignee_id)
  ) with check (
    public.orbit_can_write_workspace(owner_id)
    and public.orbit_task_visible(owner_id, assignee_id)
  );

create policy "workspace owner deletes tasks" on public.tasks
  for delete using (owner_id = auth.uid());

-- Prevent ordinary members from bypassing the review workflow with direct writes.
create or replace function public.orbit_guard_task_finalization()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.status is distinct from new.status
     and new.status in ('done', 'skipped')
     and auth.uid() is not null
     and not public.orbit_can_finalize_tasks(new.owner_id) then
    raise exception 'Task completion requires owner review';
  end if;
  return new;
end;
$$;

drop trigger if exists orbit_guard_task_finalization on public.tasks;
create trigger orbit_guard_task_finalization
before update of status on public.tasks
for each row execute function public.orbit_guard_task_finalization();

-- Goal lifecycle remains owner/admin controlled even when teammates can edit goal details.
create or replace function public.orbit_guard_goal_lifecycle()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (old.status, old.completed_at, old.completed_by_user_id)
       is distinct from
     (new.status, new.completed_at, new.completed_by_user_id)
     and auth.uid() is not null
     and new.owner_id <> auth.uid() then
    raise exception 'Only the workspace owner can change goal lifecycle';
  end if;
  return new;
end;
$$;

drop trigger if exists orbit_guard_goal_lifecycle on public.goals;
create trigger orbit_guard_goal_lifecycle
before update on public.goals
for each row execute function public.orbit_guard_goal_lifecycle();

drop policy if exists "team write access" on public.goals;
drop policy if exists "team create goals" on public.goals;
drop policy if exists "team update goal details" on public.goals;
drop policy if exists "workspace owner deletes goals" on public.goals;
create policy "team create goals" on public.goals
  for insert with check (public.orbit_can_write_workspace(owner_id) and public.orbit_is_work_area(area_id));
create policy "team update goal details" on public.goals
  for update using (public.orbit_can_write_workspace(owner_id) and public.orbit_is_work_area(area_id))
  with check (public.orbit_can_write_workspace(owner_id) and public.orbit_is_work_area(area_id));
create policy "workspace owner deletes goals" on public.goals
  for delete using (owner_id = auth.uid());

-- Rollups are derived on every read so task and goal progress cannot drift apart.
create or replace view public.goals_with_rollup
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

insert into public.workspace_vocabulary (owner_id, canonical_text, aliases, term_type)
select owners.owner_id, seed.canonical_text, seed.aliases, seed.term_type
from (select distinct owner_id from public.team_members) owners
cross join (values
  ('Arya'::text, array['area', 'aarya']::text[], 'person'::text),
  ('Kajal', array['kaajal', 'casual'], 'person'),
  ('Sanjeet', array['sanjit', 'sanjeeth'], 'person'),
  ('TripzOS', array['trips os', 'trip os', 'tripz os'], 'brand'),
  ('TripzSearch', array['trips search', 'trip search'], 'brand'),
  ('Claude Engineer', array['cloud engineer', 'claud engineer'], 'agent'),
  ('OpenClaw', array['open claw'], 'agent')
) as seed(canonical_text, aliases, term_type)
on conflict (owner_id, canonical_text) do update
set aliases = excluded.aliases, term_type = excluded.term_type, updated_at = now();
