-- Durable, actor-scoped TripzOS Brain conversations.
-- Additive: the client/server continue to fall back to local history when this
-- migration has not been applied yet.

create table if not exists public.brain_conversations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  actor_user_id uuid references auth.users(id) on delete cascade,
  actor_key text not null,
  scope_key text not null,
  surface text not null default 'global_chat',
  focus_kind text,
  focus_id text,
  focus_label text,
  title text,
  summary text,
  last_message_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, actor_key, scope_key)
);

create table if not exists public.brain_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.brain_conversations(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  actor_user_id uuid references auth.users(id) on delete cascade,
  client_message_id text,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  parts jsonb not null default '{}'::jsonb,
  request_id text,
  context_meta jsonb,
  status text not null default 'completed' check (status in ('pending', 'completed', 'cancelled', 'error')),
  created_at timestamptz not null default now()
);

create unique index if not exists brain_messages_client_id_unique
  on public.brain_messages (conversation_id, client_message_id)
  where client_message_id is not null;

create index if not exists brain_conversations_actor_recent_idx
  on public.brain_conversations (owner_id, actor_key, updated_at desc);

create index if not exists brain_messages_conversation_recent_idx
  on public.brain_messages (conversation_id, created_at desc);

alter table public.brain_conversations enable row level security;
alter table public.brain_messages enable row level security;

drop policy if exists "actors read own brain conversations" on public.brain_conversations;
create policy "actors read own brain conversations" on public.brain_conversations
  for select using (owner_id = auth.uid() or actor_user_id = auth.uid());

drop policy if exists "actors create own brain conversations" on public.brain_conversations;
create policy "actors create own brain conversations" on public.brain_conversations
  for insert with check (owner_id = auth.uid() or actor_user_id = auth.uid());

drop policy if exists "actors update own brain conversations" on public.brain_conversations;
create policy "actors update own brain conversations" on public.brain_conversations
  for update using (owner_id = auth.uid() or actor_user_id = auth.uid())
  with check (owner_id = auth.uid() or actor_user_id = auth.uid());

drop policy if exists "actors delete own brain conversations" on public.brain_conversations;
create policy "actors delete own brain conversations" on public.brain_conversations
  for delete using (owner_id = auth.uid() or actor_user_id = auth.uid());

drop policy if exists "actors read own brain messages" on public.brain_messages;
create policy "actors read own brain messages" on public.brain_messages
  for select using (owner_id = auth.uid() or actor_user_id = auth.uid());

drop policy if exists "actors create own brain messages" on public.brain_messages;
create policy "actors create own brain messages" on public.brain_messages
  for insert with check (owner_id = auth.uid() or actor_user_id = auth.uid());

drop policy if exists "actors update own brain messages" on public.brain_messages;
create policy "actors update own brain messages" on public.brain_messages
  for update using (owner_id = auth.uid() or actor_user_id = auth.uid())
  with check (owner_id = auth.uid() or actor_user_id = auth.uid());

drop policy if exists "actors delete own brain messages" on public.brain_messages;
create policy "actors delete own brain messages" on public.brain_messages
  for delete using (owner_id = auth.uid() or actor_user_id = auth.uid());

comment on table public.brain_conversations is 'Actor- and focus-scoped durable TripzOS Brain threads.';
comment on table public.brain_messages is 'Durable text turns plus validated draft/context metadata for Brain conversations.';
