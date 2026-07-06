-- Orbit Coach v1: persistent coach signals, reminders, and low-risk automation.
create table if not exists coach_notifications (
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

alter table coach_notifications enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'coach_notifications'
      and policyname = 'owner access'
  ) then
    create policy "owner access" on coach_notifications
      for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
  end if;
end $$;

create index if not exists coach_notifications_owner_status_idx
  on coach_notifications (owner_id, status, created_at desc);

create index if not exists coach_notifications_due_idx
  on coach_notifications (owner_id, due_at)
  where due_at is not null;
