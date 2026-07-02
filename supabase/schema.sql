create extension if not exists vector;
create extension if not exists pgcrypto;

create type task_status as enum ('todo', 'in_progress', 'done', 'blocked', 'skipped');
create type source_channel as enum ('pwa', 'pwa_chat', 'mcp', 'external_api', 'import', 'system');
create type proposal_status as enum ('pending', 'approved', 'rejected');
create type workspace_proposal_status as enum ('needs_review', 'discussing', 'approved', 'rejected', 'converted');

create table areas (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  name text not null,
  kind text not null check (kind in ('work', 'personal', 'custom')),
  created_at timestamptz not null default now()
);

create table streams (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  area_id uuid not null references areas(id) on delete cascade,
  name text not null,
  color text,
  created_at timestamptz not null default now()
);

create table people (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  name text not null,
  role text,
  notes text,
  follow_up_at timestamptz,
  created_at timestamptz not null default now()
);

create table projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  stream_id uuid not null references streams(id),
  name text not null,
  objective text,
  current_focus text,
  health text not null default 'on_track',
  target_date date,
  summary text,
  embedding vector(1536),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table goals (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  area_id uuid not null references areas(id),
  title text not null,
  metric text,
  current_value numeric not null default 0,
  target_value numeric,
  target_date date,
  tags text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table milestones (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  project_id uuid references projects(id),
  goal_id uuid references goals(id),
  title text not null,
  status task_status not null default 'todo',
  target_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table tasks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  project_id uuid references projects(id),
  stream_id uuid references streams(id),
  goal_id uuid references goals(id),
  assignee_id uuid references people(id),
  title text not null,
  description text,
  status task_status not null default 'todo',
  priority text not null default 'medium',
  due_at timestamptz,
  effort_minutes integer,
  recurrence jsonb,
  flexibility text not null default 'flexible',
  tags text[] not null default '{}',
  embedding vector(1536),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table habits (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  area_id uuid not null references areas(id),
  title text not null,
  category text,
  target_frequency integer not null default 1,
  recurrence jsonb not null default '{}',
  tags text[] not null default '{}',
  created_at timestamptz not null default now()
);

create table habit_logs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  habit_id uuid not null references habits(id) on delete cascade,
  log_date date not null,
  status text not null check (status in ('done', 'skipped', 'missed')),
  reason text,
  notes text,
  created_at timestamptz not null default now(),
  unique (habit_id, log_date)
);

create table notes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  project_id uuid references projects(id),
  kind text not null default 'progress',
  title text,
  content text not null,
  tags text[] not null default '{}',
  embedding vector(1536),
  created_at timestamptz not null default now()
);

create table decisions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  project_id uuid references projects(id),
  decision text not null,
  rationale text,
  reconsider_at date,
  embedding vector(1536),
  created_at timestamptz not null default now()
);

create table task_events (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  task_id uuid not null references tasks(id) on delete cascade,
  event_type text not null,
  note text,
  before_value jsonb,
  after_value jsonb,
  source source_channel not null default 'pwa',
  created_at timestamptz not null default now()
);

create table reviews (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  kind text not null check (kind in ('daily', 'weekly')),
  period_start date not null,
  content jsonb not null default '{}',
  approved_at timestamptz,
  created_at timestamptz not null default now()
);

create table brain_proposals (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  title text not null,
  reason text not null,
  changes jsonb not null default '[]',
  status proposal_status not null default 'pending',
  source source_channel not null default 'system',
  decided_at timestamptz,
  created_at timestamptz not null default now()
);

create table coach_notifications (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  kind text not null,
  title text not null,
  body text,
  severity text not null default 'info' check (severity in ('info', 'warning', 'urgent', 'success')),
  status text not null default 'unread' check (status in ('unread', 'read', 'dismissed')),
  area text,
  entity_type text,
  entity_id uuid,
  action_url text,
  fingerprint text not null,
  metadata jsonb not null default '{}',
  due_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, fingerprint)
);

create table workspace_proposals (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  title text not null,
  summary text not null default '',
  status workspace_proposal_status not null default 'needs_review',
  priority text not null default 'medium',
  source_agent_key text,
  source_channel source_channel not null default 'mcp',
  area text not null default 'work',
  stream_id uuid references streams(id),
  project_id uuid references projects(id),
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

create table workspace_proposal_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  proposal_id uuid not null references workspace_proposals(id) on delete cascade,
  title text not null,
  description text,
  priority text not null default 'medium',
  effort_minutes integer,
  suggested_assignee_id uuid references people(id),
  suggested_agent_key text,
  stream_id uuid references streams(id),
  project_id uuid references projects(id),
  goal_id uuid references goals(id),
  tags text[] not null default '{}',
  sort_order integer not null default 0,
  approved_at timestamptz,
  converted_task_id uuid references tasks(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table workspace_comments (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  proposal_id uuid not null references workspace_proposals(id) on delete cascade,
  author_user_id uuid references auth.users(id),
  author_agent_key text,
  body text not null,
  source source_channel not null default 'pwa',
  created_at timestamptz not null default now()
);

create table workspace_events (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  proposal_id uuid not null references workspace_proposals(id) on delete cascade,
  event_type text not null,
  note text,
  before_value jsonb,
  after_value jsonb,
  source source_channel not null default 'system',
  created_at timestamptz not null default now()
);

create table stream_knowledge (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  stream_id uuid not null references streams(id) on delete cascade,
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

create table stream_knowledge_update_proposals (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  stream_id uuid not null references streams(id) on delete cascade,
  knowledge_id uuid references stream_knowledge(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  patch_md text not null,
  reason text not null,
  source source_channel not null default 'mcp',
  source_task_id uuid references tasks(id) on delete set null,
  source_proposal_id uuid references workspace_proposals(id) on delete set null,
  author_user_id uuid references auth.users(id),
  author_agent_key text,
  decided_by_user_id uuid references auth.users(id),
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table stream_knowledge_events (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  stream_id uuid not null references streams(id) on delete cascade,
  knowledge_id uuid references stream_knowledge(id) on delete cascade,
  update_proposal_id uuid references stream_knowledge_update_proposals(id) on delete set null,
  event_type text not null,
  note text,
  patch_md text,
  before_version integer,
  after_version integer,
  source source_channel not null default 'system',
  source_task_id uuid references tasks(id) on delete set null,
  source_proposal_id uuid references workspace_proposals(id) on delete set null,
  author_user_id uuid references auth.users(id),
  author_agent_key text,
  created_at timestamptz not null default now()
);

alter table areas enable row level security;
alter table streams enable row level security;
alter table people enable row level security;
alter table projects enable row level security;
alter table goals enable row level security;
alter table milestones enable row level security;
alter table tasks enable row level security;
alter table habits enable row level security;
alter table habit_logs enable row level security;
alter table notes enable row level security;
alter table decisions enable row level security;
alter table task_events enable row level security;
alter table reviews enable row level security;
alter table brain_proposals enable row level security;
alter table coach_notifications enable row level security;
alter table workspace_proposals enable row level security;
alter table workspace_proposal_items enable row level security;
alter table workspace_comments enable row level security;
alter table workspace_events enable row level security;
alter table stream_knowledge enable row level security;
alter table stream_knowledge_update_proposals enable row level security;
alter table stream_knowledge_events enable row level security;

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'areas', 'streams', 'people', 'projects', 'goals', 'milestones', 'tasks',
    'habits', 'habit_logs', 'notes', 'decisions', 'task_events', 'reviews', 'brain_proposals',
    'coach_notifications', 'workspace_proposals', 'workspace_proposal_items',
    'workspace_comments', 'workspace_events', 'stream_knowledge',
    'stream_knowledge_update_proposals', 'stream_knowledge_events'
  ]
  loop
    execute format(
      'create policy "owner access" on %I for all using (owner_id = auth.uid()) with check (owner_id = auth.uid())',
      table_name
    );
  end loop;
end $$;

create index tasks_embedding_idx on tasks using hnsw (embedding vector_cosine_ops);
create index projects_embedding_idx on projects using hnsw (embedding vector_cosine_ops);
create index notes_embedding_idx on notes using hnsw (embedding vector_cosine_ops);
create index decisions_embedding_idx on decisions using hnsw (embedding vector_cosine_ops);
create index task_events_task_created_idx on task_events (task_id, created_at desc);
create index coach_notifications_owner_status_idx on coach_notifications (owner_id, status, created_at desc);
create index coach_notifications_due_idx on coach_notifications (owner_id, due_at) where due_at is not null;
create index workspace_proposals_owner_status_idx on workspace_proposals (owner_id, status, updated_at desc);
create index workspace_proposals_source_agent_idx on workspace_proposals (owner_id, source_agent_key, updated_at desc) where source_agent_key is not null;
create index workspace_items_proposal_idx on workspace_proposal_items (proposal_id, sort_order, created_at);
create index workspace_comments_proposal_idx on workspace_comments (proposal_id, created_at);
create index workspace_events_proposal_idx on workspace_events (proposal_id, created_at);
create index stream_knowledge_owner_stream_idx on stream_knowledge (owner_id, stream_id);
create index stream_knowledge_updated_idx on stream_knowledge (owner_id, updated_at desc);
create index stream_knowledge_updates_stream_status_idx on stream_knowledge_update_proposals (owner_id, stream_id, status, updated_at desc);
create index stream_knowledge_events_stream_created_idx on stream_knowledge_events (owner_id, stream_id, created_at desc);
