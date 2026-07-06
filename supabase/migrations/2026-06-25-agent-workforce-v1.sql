-- Agent Workforce V1
--
-- Agents are assignable people. This keeps humans and OpenClaw agents on the
-- same task ownership model (`tasks.assignee_id -> people.id`) while adding
-- just enough metadata for queues, status, capabilities, and MCP check-ins.

alter table public.people
  add column if not exists kind text not null default 'human',
  add column if not exists agent_key text,
  add column if not exists status text not null default 'idle',
  add column if not exists capabilities text[] not null default '{}',
  add column if not exists last_seen_at timestamptz;

alter table public.people
  drop constraint if exists people_kind_check;

alter table public.people
  add constraint people_kind_check check (kind in ('human', 'agent'));

alter table public.people
  drop constraint if exists people_status_check;

alter table public.people
  add constraint people_status_check check (status in ('idle', 'working', 'blocked', 'offline'));

create unique index if not exists people_owner_agent_key_uidx
  on public.people (owner_id, agent_key)
  where agent_key is not null;

create index if not exists people_owner_kind_idx
  on public.people (owner_id, kind);

create index if not exists people_agent_status_idx
  on public.people (owner_id, kind, status)
  where kind = 'agent';
