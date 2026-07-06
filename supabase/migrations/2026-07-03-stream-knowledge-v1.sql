-- Stream Knowledge V1
--
-- Canonical markdown knowledge per stream, plus reviewable update proposals
-- and append-only history. Work stream knowledge is readable by team members;
-- mutations remain owner/admin-only in v1.

create table if not exists public.stream_knowledge (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  stream_id uuid not null references public.streams(id) on delete cascade,
  title text not null default 'Stream Knowledge',
  summary text not null default '',
  body_md text not null default '',
  version integer not null default 1,
  source source_channel not null default 'system',
  created_by_user_id uuid references auth.users(id),
  updated_by_user_id uuid references auth.users(id),
  updated_by_agent_key text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, stream_id)
);

create table if not exists public.stream_knowledge_update_proposals (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  stream_id uuid not null references public.streams(id) on delete cascade,
  knowledge_id uuid references public.stream_knowledge(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  patch_md text not null,
  reason text not null,
  source source_channel not null default 'mcp',
  source_task_id uuid references public.tasks(id) on delete set null,
  source_proposal_id uuid references public.workspace_proposals(id) on delete set null,
  author_user_id uuid references auth.users(id),
  author_agent_key text,
  decided_by_user_id uuid references auth.users(id),
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.stream_knowledge_events (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  stream_id uuid not null references public.streams(id) on delete cascade,
  knowledge_id uuid references public.stream_knowledge(id) on delete cascade,
  update_proposal_id uuid references public.stream_knowledge_update_proposals(id) on delete set null,
  event_type text not null,
  note text,
  patch_md text,
  before_version integer,
  after_version integer,
  source source_channel not null default 'system',
  source_task_id uuid references public.tasks(id) on delete set null,
  source_proposal_id uuid references public.workspace_proposals(id) on delete set null,
  author_user_id uuid references auth.users(id),
  author_agent_key text,
  created_at timestamptz not null default now()
);

alter table public.stream_knowledge enable row level security;
alter table public.stream_knowledge_update_proposals enable row level security;
alter table public.stream_knowledge_events enable row level security;

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'stream_knowledge',
    'stream_knowledge_update_proposals',
    'stream_knowledge_events'
  ]
  loop
    execute format('drop policy if exists "owner access" on public.%I', table_name);
    execute format(
      'create policy "owner access" on public.%I for all using (owner_id = auth.uid()) with check (owner_id = auth.uid())',
      table_name
    );
  end loop;
end $$;

drop policy if exists "team read access" on public.stream_knowledge;
create policy "team read access" on public.stream_knowledge
  for select using (public.orbit_is_workspace_member(owner_id) and public.orbit_is_work_stream(stream_id));

drop policy if exists "team read access" on public.stream_knowledge_update_proposals;
create policy "team read access" on public.stream_knowledge_update_proposals
  for select using (public.orbit_is_workspace_member(owner_id) and public.orbit_is_work_stream(stream_id));

drop policy if exists "team read access" on public.stream_knowledge_events;
create policy "team read access" on public.stream_knowledge_events
  for select using (public.orbit_is_workspace_member(owner_id) and public.orbit_is_work_stream(stream_id));

create index if not exists stream_knowledge_owner_stream_idx
  on public.stream_knowledge (owner_id, stream_id);
create index if not exists stream_knowledge_updated_idx
  on public.stream_knowledge (owner_id, updated_at desc);
create index if not exists stream_knowledge_updates_stream_status_idx
  on public.stream_knowledge_update_proposals (owner_id, stream_id, status, updated_at desc);
create index if not exists stream_knowledge_events_stream_created_idx
  on public.stream_knowledge_events (owner_id, stream_id, created_at desc);

