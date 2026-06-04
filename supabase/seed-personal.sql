do $$
declare v_owner uuid; v_personal uuid;
begin
  select owner_id into v_owner from goals order by created_at limit 1;
  select id into v_personal from areas where owner_id=v_owner and kind='personal' limit 1;
  if v_personal is null then
    insert into areas (owner_id, name, kind) values (v_owner,'Personal','personal') returning id into v_personal;
  end if;
  insert into streams (owner_id, area_id, name)
  select v_owner, v_personal, s.name
  from (values ('Health & Fitness'),('Learning'),('Mindset & Habits'),('Money')) as s(name)
  where not exists (select 1 from streams x where x.owner_id=v_owner and lower(x.name)=lower(s.name));

  update goals g set stream_id = s.id
  from streams s
  where g.owner_id=v_owner and g.stream_id is null and s.owner_id=v_owner
    and ( (s.name='Growth'           and 'growth'           = any(g.tags))
       or (s.name='Sales'            and 'sales'            = any(g.tags))
       or (s.name='Product'          and 'product'          = any(g.tags))
       or (s.name='Finance'          and 'finance'          = any(g.tags))
       or (s.name='Operator Success' and 'operator-success' = any(g.tags)) );
  raise notice 'personal streams + goal backfill done';
end $$;
