-- Task Review Workflow V1
--
-- Makes assigned work reviewable before it becomes final done/skipped.

alter type task_status add value if not exists 'review';

alter table public.tasks add column if not exists review_requested_action text;
alter table public.tasks add column if not exists review_note text;
alter table public.tasks add column if not exists review_requested_at timestamptz;
alter table public.tasks add column if not exists reviewed_at timestamptz;
alter table public.tasks add column if not exists reviewed_by_user_id uuid references auth.users(id);
alter table public.tasks add column if not exists completed_by_person_id uuid references public.people(id);
alter table public.tasks add column if not exists completed_by_agent_key text;

do $$
begin
  alter table public.tasks
    add constraint tasks_review_requested_action_check
    check (review_requested_action is null or review_requested_action in ('complete', 'skip'));
exception
  when duplicate_object then null;
end $$;

create index if not exists tasks_review_status_idx
  on public.tasks (owner_id, status, review_requested_at desc)
  where status = 'review';

create index if not exists tasks_completed_by_person_idx
  on public.tasks (completed_by_person_id)
  where completed_by_person_id is not null;
