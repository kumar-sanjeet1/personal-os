-- Actor Attribution V1
--
-- Add readable "who did this" metadata to audit/history rows.
-- Nullable + additive: old history remains valid and no backfill is attempted.

alter table public.task_events
  add column if not exists actor_user_id uuid references auth.users(id),
  add column if not exists actor_agent_key text,
  add column if not exists actor_name text,
  add column if not exists actor_role text,
  add column if not exists actor_source source_channel;

alter table public.workspace_events
  add column if not exists actor_user_id uuid references auth.users(id),
  add column if not exists actor_agent_key text,
  add column if not exists actor_name text,
  add column if not exists actor_role text,
  add column if not exists actor_source source_channel;

alter table public.goal_plan_revisions
  add column if not exists actor_user_id uuid references auth.users(id),
  add column if not exists actor_agent_key text,
  add column if not exists actor_name text,
  add column if not exists actor_role text,
  add column if not exists actor_source source_channel;

alter table public.workspace_comments
  add column if not exists author_name text,
  add column if not exists author_role text;

alter table public.stream_knowledge_update_proposals
  add column if not exists author_name text,
  add column if not exists author_role text;

alter table public.stream_knowledge_events
  add column if not exists author_name text,
  add column if not exists author_role text;

create index if not exists task_events_actor_user_idx
  on public.task_events (actor_user_id)
  where actor_user_id is not null;

create index if not exists task_events_actor_agent_idx
  on public.task_events (actor_agent_key)
  where actor_agent_key is not null;

create index if not exists workspace_events_actor_user_idx
  on public.workspace_events (actor_user_id)
  where actor_user_id is not null;

create index if not exists workspace_events_actor_agent_idx
  on public.workspace_events (actor_agent_key)
  where actor_agent_key is not null;

create index if not exists stream_knowledge_events_author_user_idx
  on public.stream_knowledge_events (author_user_id)
  where author_user_id is not null;

create index if not exists stream_knowledge_events_author_agent_idx
  on public.stream_knowledge_events (author_agent_key)
  where author_agent_key is not null;
