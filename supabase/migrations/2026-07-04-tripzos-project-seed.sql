-- TripzOS Project Seed
--
-- Adds the internal TripzOS project under the work Tech stream so app issues,
-- MCP improvements, agent workflow, and team workflow tasks have a normal
-- project home.

do $$
declare
  v_owner uuid;
  v_tech uuid;
begin
  select s.owner_id, s.id
    into v_owner, v_tech
  from public.streams s
  join public.areas a on a.id = s.area_id
  where lower(s.name) = 'tech'
    and a.kind = 'work'
  order by s.created_at
  limit 1;

  if v_owner is null or v_tech is null then
    raise notice 'TripzOS project seed skipped: work Tech stream not found';
    return;
  end if;

  insert into public.projects (owner_id, stream_id, name, objective, health)
  select
    v_owner,
    v_tech,
    'TripzOS',
    'Internal command center for tasks, agents, stream knowledge, MCP, and team workflow.',
    'on_track'
  where not exists (
    select 1
    from public.projects p
    where p.owner_id = v_owner
      and lower(p.name) in ('tripzos', 'trip os', 'tripz os')
  );

  update public.projects
     set stream_id = v_tech,
         objective = coalesce(nullif(objective, ''), 'Internal command center for tasks, agents, stream knowledge, MCP, and team workflow.'),
         updated_at = now()
   where owner_id = v_owner
     and lower(name) in ('tripzos', 'trip os', 'tripz os');

  raise notice 'TripzOS project seed complete';
end $$;
