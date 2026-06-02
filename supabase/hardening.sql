-- Orbit OS — additive hardening. Run AFTER schema.sql, in the Supabase SQL editor.
-- All statements are idempotent and safe to re-run.
-- (schema.sql already provides: tasks.title NOT NULL, tasks.assignee_id FK → people(id).
--  Those are NOT repeated here.)

-- 1) owner_id indexes ---------------------------------------------------------
-- Every RLS policy filters `owner_id = auth.uid()`; without these, each query
-- full-scans the table.
create index if not exists areas_owner_idx on areas (owner_id);
create index if not exists streams_owner_idx on streams (owner_id);
create index if not exists people_owner_idx on people (owner_id);
create index if not exists projects_owner_idx on projects (owner_id);
create index if not exists goals_owner_idx on goals (owner_id);
create index if not exists milestones_owner_idx on milestones (owner_id);
create index if not exists tasks_owner_idx on tasks (owner_id);
create index if not exists habits_owner_idx on habits (owner_id);
create index if not exists habit_logs_owner_idx on habit_logs (owner_id);
create index if not exists notes_owner_idx on notes (owner_id);
create index if not exists decisions_owner_idx on decisions (owner_id);
create index if not exists task_events_owner_idx on task_events (owner_id);
create index if not exists reviews_owner_idx on reviews (owner_id);
create index if not exists brain_proposals_owner_idx on brain_proposals (owner_id);

-- 2) task query accelerators --------------------------------------------------
create index if not exists tasks_due_at_idx on tasks (due_at) where due_at is not null;
create index if not exists tasks_status_idx on tasks (status);
create index if not exists tasks_owner_status_due_idx on tasks (owner_id, status, due_at);
create index if not exists tasks_assignee_idx on tasks (assignee_id) where assignee_id is not null;
create index if not exists tasks_project_idx on tasks (project_id) where project_id is not null;
create index if not exists tasks_stream_idx on tasks (stream_id) where stream_id is not null;

-- 3) relational accelerators --------------------------------------------------
create index if not exists projects_stream_idx on projects (stream_id);
create index if not exists streams_area_idx on streams (area_id);
create index if not exists goals_area_idx on goals (area_id);
create index if not exists habit_logs_habit_date_idx on habit_logs (habit_id, log_date desc);

-- 4) priority domain ----------------------------------------------------------
-- The UI uses High/Medium/Low; the DB stores lowercase. Constrain the set so a
-- bad value can never reach the mapper.
alter table tasks drop constraint if exists tasks_priority_check;
alter table tasks add constraint tasks_priority_check
  check (priority in ('low', 'medium', 'high', 'critical'));

-- 5) keep updated_at fresh on UPDATE -----------------------------------------
create or replace function set_updated_at() returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists tasks_set_updated_at on tasks;
create trigger tasks_set_updated_at before update on tasks
  for each row execute function set_updated_at();

drop trigger if exists projects_set_updated_at on projects;
create trigger projects_set_updated_at before update on projects
  for each row execute function set_updated_at();

drop trigger if exists goals_set_updated_at on goals;
create trigger goals_set_updated_at before update on goals
  for each row execute function set_updated_at();

drop trigger if exists milestones_set_updated_at on milestones;
create trigger milestones_set_updated_at before update on milestones
  for each row execute function set_updated_at();
