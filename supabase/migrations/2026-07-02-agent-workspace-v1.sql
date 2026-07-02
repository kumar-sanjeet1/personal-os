-- Agent Workspace V1
--
-- Admin-only planning surface for agent-generated execution briefs. These rows
-- are intentionally owner-private in v1; approved items convert into normal
-- shared work tasks through the app/Brain API.

do $$
begin
  if not exists (select 1 from pg_type where typname = 'workspace_proposal_status') then
    create type workspace_proposal_status as enum ('needs_review', 'discussing', 'approved', 'rejected', 'converted');
  end if;
end $$;

create table if not exists public.workspace_proposals (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  title text not null,
  summary text not null default '',
  status workspace_proposal_status not null default 'needs_review',
  priority text not null default 'medium',
  source_agent_key text,
  source_channel source_channel not null default 'mcp',
  area text not null default 'work',
  stream_id uuid references public.streams(id),
  project_id uuid references public.projects(id),
  client_name text,
  product_name text,
  impact text,
  evidence jsonb not null default '[]',
  risks jsonb not null default '[]',
  plan_md text,
  expected_outcome text,
  metadata jsonb not null default '{}',
  approved_at timestamptz,
  rejected_at timestamptz,
  converted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.workspace_proposal_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  proposal_id uuid not null references public.workspace_proposals(id) on delete cascade,
  title text not null,
  description text,
  priority text not null default 'medium',
  effort_minutes integer,
  suggested_assignee_id uuid references public.people(id),
  suggested_agent_key text,
  stream_id uuid references public.streams(id),
  project_id uuid references public.projects(id),
  goal_id uuid references public.goals(id),
  tags text[] not null default '{}',
  sort_order integer not null default 0,
  approved_at timestamptz,
  converted_task_id uuid references public.tasks(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.workspace_comments (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  proposal_id uuid not null references public.workspace_proposals(id) on delete cascade,
  author_user_id uuid references auth.users(id),
  author_agent_key text,
  body text not null,
  source source_channel not null default 'pwa',
  created_at timestamptz not null default now()
);

create table if not exists public.workspace_events (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  proposal_id uuid not null references public.workspace_proposals(id) on delete cascade,
  event_type text not null,
  note text,
  before_value jsonb,
  after_value jsonb,
  source source_channel not null default 'system',
  created_at timestamptz not null default now()
);

alter table public.workspace_proposals enable row level security;
alter table public.workspace_proposal_items enable row level security;
alter table public.workspace_comments enable row level security;
alter table public.workspace_events enable row level security;

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'workspace_proposals',
    'workspace_proposal_items',
    'workspace_comments',
    'workspace_events'
  ]
  loop
    execute format('drop policy if exists "owner access" on public.%I', table_name);
    execute format(
      'create policy "owner access" on public.%I for all using (owner_id = auth.uid()) with check (owner_id = auth.uid())',
      table_name
    );
  end loop;
end $$;

create index if not exists workspace_proposals_owner_status_idx
  on public.workspace_proposals (owner_id, status, updated_at desc);
create index if not exists workspace_proposals_source_agent_idx
  on public.workspace_proposals (owner_id, source_agent_key, updated_at desc)
  where source_agent_key is not null;
create index if not exists workspace_items_proposal_idx
  on public.workspace_proposal_items (proposal_id, sort_order, created_at);
create index if not exists workspace_comments_proposal_idx
  on public.workspace_comments (proposal_id, created_at);
create index if not exists workspace_events_proposal_idx
  on public.workspace_events (proposal_id, created_at);
