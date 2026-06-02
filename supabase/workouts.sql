-- Orbit OS — Phase 6B: gym / strength tracking (progressive overload).
-- Additive migration. Apply AFTER schema.sql. Mirrors its conventions:
-- owner_id → auth.users, RLS "owner access" policy, owner_id indexes.

create table if not exists exercises (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  name text not null,
  muscle_group text,
  created_at timestamptz not null default now(),
  unique (owner_id, name)
);

create table if not exists workout_sessions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  session_date date not null default current_date,
  category text,
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists workout_sets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  session_id uuid not null references workout_sessions(id) on delete cascade,
  exercise_id uuid not null references exercises(id),
  set_index integer not null default 1,
  weight_kg numeric not null default 0,
  reps integer not null default 0,
  rpe numeric,
  created_at timestamptz not null default now()
);

alter table exercises enable row level security;
alter table workout_sessions enable row level security;
alter table workout_sets enable row level security;

do $$
declare
  table_name text;
begin
  foreach table_name in array array['exercises', 'workout_sessions', 'workout_sets']
  loop
    -- idempotent: drop a prior policy of the same name before re-creating.
    execute format('drop policy if exists "owner access" on %I', table_name);
    execute format(
      'create policy "owner access" on %I for all using (owner_id = auth.uid()) with check (owner_id = auth.uid())',
      table_name
    );
  end loop;
end $$;

create index if not exists exercises_owner_idx on exercises (owner_id);
create index if not exists workout_sessions_owner_idx on workout_sessions (owner_id);
create index if not exists workout_sessions_date_idx on workout_sessions (owner_id, session_date desc);
create index if not exists workout_sets_owner_idx on workout_sets (owner_id);
create index if not exists workout_sets_session_idx on workout_sets (session_id);
create index if not exists workout_sets_exercise_idx on workout_sets (exercise_id, created_at desc);
