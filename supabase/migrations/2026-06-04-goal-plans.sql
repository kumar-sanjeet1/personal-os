-- goal_plans + goal_plan_revisions: markdown plans with full revision history.
-- Additive + idempotent. source_channel enum already exists — not recreated.

create table if not exists goal_plans (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  goal_id uuid not null references goals(id) on delete cascade,
  content_md text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (goal_id)
);
create index if not exists goal_plans_goal_id_idx on goal_plans(goal_id);

create table if not exists goal_plan_revisions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  goal_plan_id uuid not null references goal_plans(id) on delete cascade,
  goal_id uuid not null references goals(id) on delete cascade,
  content_md text not null,
  note text,
  source source_channel not null default 'pwa',
  created_at timestamptz not null default now()
);
create index if not exists goal_plan_revisions_idx on goal_plan_revisions(goal_plan_id, created_at desc);

alter table goal_plans enable row level security;
alter table goal_plan_revisions enable row level security;

do $$ begin
  create policy "owner access" on goal_plans
    for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
exception when duplicate_object then null;
end $$;

do $$ begin
  create policy "owner access" on goal_plan_revisions
    for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
exception when duplicate_object then null;
end $$;
