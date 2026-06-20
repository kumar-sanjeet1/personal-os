-- Team Sessions V1
--
-- Lightweight collaboration model:
-- - Company work remains stored under the original owner_id.
-- - Team users can read/write that company board through team_members.
-- - Private assistant state (chat, brain proposals, coach notifications) stays
--   scoped to the signed-in user.

create table if not exists profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  display_name text not null,
  role text not null default 'member' check (role in ('owner', 'manager', 'member', 'viewer')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists team_members (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'manager', 'member', 'viewer')),
  can_write boolean not null default true,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (owner_id, user_id)
);

create table if not exists chat_threads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  owner_id uuid references auth.users(id) on delete cascade,
  title text,
  scope text not null default 'company' check (scope in ('company', 'personal', 'stream', 'project', 'task', 'goal')),
  reference_kind text,
  reference_id uuid,
  visibility text not null default 'private' check (visibility in ('private', 'team')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists chat_messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references chat_threads(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('user', 'assistant', 'system')),
  content text not null,
  metadata jsonb not null default '{}',
  created_at timestamptz not null default now()
);

alter table profiles enable row level security;
alter table team_members enable row level security;
alter table chat_threads enable row level security;
alter table chat_messages enable row level security;

drop policy if exists "profile self read" on profiles;
create policy "profile self read" on profiles
  for select using (id = auth.uid());

drop policy if exists "profile self update" on profiles;
create policy "profile self update" on profiles
  for update using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "profile self insert" on profiles;
create policy "profile self insert" on profiles
  for insert with check (id = auth.uid());

drop policy if exists "team self read" on team_members;
create policy "team self read" on team_members
  for select using (user_id = auth.uid() or owner_id = auth.uid());

drop policy if exists "team owner manage" on team_members;
create policy "team owner manage" on team_members
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

drop policy if exists "chat thread private owner" on chat_threads;
create policy "chat thread private owner" on chat_threads
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "chat message private owner" on chat_messages;
create policy "chat message private owner" on chat_messages
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Helpers intentionally live in public so policies can call them.
create or replace function public.orbit_is_workspace_member(target_owner uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select target_owner = auth.uid()
    or exists (
      select 1
      from public.team_members tm
      where tm.owner_id = target_owner
        and tm.user_id = auth.uid()
        and tm.active
    );
$$;

create or replace function public.orbit_can_write_workspace(target_owner uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select target_owner = auth.uid()
    or exists (
      select 1
      from public.team_members tm
      where tm.owner_id = target_owner
        and tm.user_id = auth.uid()
        and tm.active
        and tm.can_write
        and tm.role <> 'viewer'
    );
$$;

create or replace function public.orbit_is_work_area(target_area uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.areas a
    where a.id = target_area
      and a.kind <> 'personal'
  );
$$;

create or replace function public.orbit_is_work_stream(target_stream uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.streams s
    join public.areas a on a.id = s.area_id
    where s.id = target_stream
      and a.kind <> 'personal'
  );
$$;

create or replace function public.orbit_is_work_project(target_project uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.projects p
    join public.streams s on s.id = p.stream_id
    join public.areas a on a.id = s.area_id
    where p.id = target_project
      and a.kind <> 'personal'
  );
$$;

create or replace function public.orbit_is_work_goal(target_goal uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.goals g
    join public.areas a on a.id = g.area_id
    where g.id = target_goal
      and a.kind <> 'personal'
  );
$$;

create or replace function public.orbit_is_work_task(target_task uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.tasks t
    where t.id = target_task
      and (
        (t.stream_id is not null and public.orbit_is_work_stream(t.stream_id))
        or (t.project_id is not null and public.orbit_is_work_project(t.project_id))
        or (t.goal_id is not null and public.orbit_is_work_goal(t.goal_id))
      )
  );
$$;

-- Shared company-board policies. Owner still has the existing owner policy and
-- can see everything. Team users only see rows linked to Work/custom areas.
do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'areas', 'streams', 'people', 'projects', 'goals', 'milestones',
    'tasks', 'notes', 'decisions', 'task_events', 'reviews', 'goal_plans',
    'goal_plan_revisions'
  ]
  loop
    if to_regclass(format('public.%I', table_name)) is not null then
      execute format('drop policy if exists "team read access" on %I', table_name);
      execute format('drop policy if exists "team write access" on %I', table_name);
    end if;
  end loop;
end $$;

create policy "team read access" on areas
  for select using (public.orbit_is_workspace_member(owner_id) and kind <> 'personal');
create policy "team write access" on areas
  for all using (public.orbit_can_write_workspace(owner_id) and kind <> 'personal')
  with check (public.orbit_can_write_workspace(owner_id) and kind <> 'personal');

create policy "team read access" on streams
  for select using (public.orbit_is_workspace_member(owner_id) and public.orbit_is_work_area(area_id));
create policy "team write access" on streams
  for all using (public.orbit_can_write_workspace(owner_id) and public.orbit_is_work_area(area_id))
  with check (public.orbit_can_write_workspace(owner_id) and public.orbit_is_work_area(area_id));

create policy "team read access" on people
  for select using (public.orbit_is_workspace_member(owner_id));
create policy "team write access" on people
  for all using (public.orbit_can_write_workspace(owner_id))
  with check (public.orbit_can_write_workspace(owner_id));

create policy "team read access" on projects
  for select using (public.orbit_is_workspace_member(owner_id) and public.orbit_is_work_stream(stream_id));
create policy "team write access" on projects
  for all using (public.orbit_can_write_workspace(owner_id) and public.orbit_is_work_stream(stream_id))
  with check (public.orbit_can_write_workspace(owner_id) and public.orbit_is_work_stream(stream_id));

create policy "team read access" on goals
  for select using (public.orbit_is_workspace_member(owner_id) and public.orbit_is_work_area(area_id));
create policy "team write access" on goals
  for all using (public.orbit_can_write_workspace(owner_id) and public.orbit_is_work_area(area_id))
  with check (public.orbit_can_write_workspace(owner_id) and public.orbit_is_work_area(area_id));

create policy "team read access" on milestones
  for select using (
    public.orbit_is_workspace_member(owner_id)
    and (
      (project_id is not null and public.orbit_is_work_project(project_id))
      or (goal_id is not null and public.orbit_is_work_goal(goal_id))
    )
  );
create policy "team write access" on milestones
  for all using (
    public.orbit_can_write_workspace(owner_id)
    and (
      (project_id is not null and public.orbit_is_work_project(project_id))
      or (goal_id is not null and public.orbit_is_work_goal(goal_id))
    )
  )
  with check (
    public.orbit_can_write_workspace(owner_id)
    and (
      (project_id is not null and public.orbit_is_work_project(project_id))
      or (goal_id is not null and public.orbit_is_work_goal(goal_id))
    )
  );

create policy "team read access" on tasks
  for select using (
    public.orbit_is_workspace_member(owner_id)
    and (
      (stream_id is not null and public.orbit_is_work_stream(stream_id))
      or (project_id is not null and public.orbit_is_work_project(project_id))
      or (goal_id is not null and public.orbit_is_work_goal(goal_id))
    )
  );
create policy "team write access" on tasks
  for all using (
    public.orbit_can_write_workspace(owner_id)
    and (
      (stream_id is not null and public.orbit_is_work_stream(stream_id))
      or (project_id is not null and public.orbit_is_work_project(project_id))
      or (goal_id is not null and public.orbit_is_work_goal(goal_id))
    )
  )
  with check (
    public.orbit_can_write_workspace(owner_id)
    and (
      (stream_id is not null and public.orbit_is_work_stream(stream_id))
      or (project_id is not null and public.orbit_is_work_project(project_id))
      or (goal_id is not null and public.orbit_is_work_goal(goal_id))
    )
  );

create policy "team read access" on task_events
  for select using (public.orbit_is_workspace_member(owner_id) and public.orbit_is_work_task(task_id));
create policy "team write access" on task_events
  for all using (public.orbit_can_write_workspace(owner_id) and public.orbit_is_work_task(task_id))
  with check (public.orbit_can_write_workspace(owner_id) and public.orbit_is_work_task(task_id));

create policy "team read access" on notes
  for select using (public.orbit_is_workspace_member(owner_id) and project_id is not null and public.orbit_is_work_project(project_id));
create policy "team write access" on notes
  for all using (public.orbit_can_write_workspace(owner_id) and project_id is not null and public.orbit_is_work_project(project_id))
  with check (public.orbit_can_write_workspace(owner_id) and project_id is not null and public.orbit_is_work_project(project_id));

create policy "team read access" on decisions
  for select using (public.orbit_is_workspace_member(owner_id) and project_id is not null and public.orbit_is_work_project(project_id));
create policy "team write access" on decisions
  for all using (public.orbit_can_write_workspace(owner_id) and project_id is not null and public.orbit_is_work_project(project_id))
  with check (public.orbit_can_write_workspace(owner_id) and project_id is not null and public.orbit_is_work_project(project_id));

-- Reviews are currently owner-only because the row does not carry area/scope.
-- Add a scope column later if team-visible weekly reviews need hard RLS sharing.

do $$
begin
  if to_regclass('public.goal_plans') is not null then
    create policy "team read access" on goal_plans
      for select using (public.orbit_is_workspace_member(owner_id) and public.orbit_is_work_goal(goal_id));
    create policy "team write access" on goal_plans
      for all using (public.orbit_can_write_workspace(owner_id) and public.orbit_is_work_goal(goal_id))
      with check (public.orbit_can_write_workspace(owner_id) and public.orbit_is_work_goal(goal_id));
  end if;

  if to_regclass('public.goal_plan_revisions') is not null then
    create policy "team read access" on goal_plan_revisions
      for select using (public.orbit_is_workspace_member(owner_id) and public.orbit_is_work_goal(goal_id));
    create policy "team write access" on goal_plan_revisions
      for all using (public.orbit_can_write_workspace(owner_id) and public.orbit_is_work_goal(goal_id))
      with check (public.orbit_can_write_workspace(owner_id) and public.orbit_is_work_goal(goal_id));
  end if;
end $$;

-- Private per-user tables. These intentionally keep strict owner access so each
-- teammate gets their own Brain Inbox / Coach queue.
do $$
declare
  table_name text;
begin
  foreach table_name in array array['brain_proposals', 'coach_notifications']
  loop
    execute format('drop policy if exists "team read access" on %I', table_name);
    execute format('drop policy if exists "team write access" on %I', table_name);
    execute format('drop policy if exists "private owner access" on %I', table_name);
    execute format(
      'create policy "private owner access" on %I for all using (owner_id = auth.uid()) with check (owner_id = auth.uid())',
      table_name
    );
  end loop;
end $$;

create index if not exists team_members_user_idx on team_members (user_id, active);
create index if not exists team_members_owner_idx on team_members (owner_id, active);
create index if not exists chat_threads_user_updated_idx on chat_threads (user_id, updated_at desc);
create index if not exists chat_messages_thread_created_idx on chat_messages (thread_id, created_at);
