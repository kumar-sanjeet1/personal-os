-- 2026-06-04-goal-stream-link.sql — goals may attach to a stream and/or project.
-- Additive + idempotent. Both columns nullable: a goal may stay area-only.
alter table goals add column if not exists stream_id  uuid references streams(id);
alter table goals add column if not exists project_id uuid references projects(id);
create index if not exists goals_stream_id_idx  on goals(stream_id)  where stream_id  is not null;
create index if not exists goals_project_id_idx on goals(project_id) where project_id is not null;
