-- seed-bizhub.sql — seed the TripzBizHub founder-OS skeleton into orbit-brain.
--
-- Creates the 7 business streams, the product projects, and the June-2026 OKR goals
-- so BizHub's plan/ maps 1:1 onto orbit-brain. IDEMPOTENT + ADDITIVE (no deletes) —
-- safe to re-run. Resolves the owner + "work" area from existing data, so no IDs are
-- hardcoded.
--
-- Run:  DATABASE_URL='postgresql://…' node supabase/seed-bizhub.mjs
--   (or paste this file into the Supabase SQL editor)
--
-- NOTE: goal target_value's are DRAFTS (tagged 'draft-target'); current_value's are real
-- (May–Jun 2026 dashboard). Adjust targets to your real intent — current values stay.

do $$
declare
  v_owner   uuid;
  v_work    uuid;
  v_product uuid;
begin
  -- ── Resolve owner + work area from existing rows (single-user personal OS) ──
  select owner_id into v_owner from streams order by created_at limit 1;
  if v_owner is null then select owner_id into v_owner from goals order by created_at limit 1; end if;
  if v_owner is null then
    raise exception 'No existing owner found (no streams/goals). Create an owner + areas first.';
  end if;

  select id into v_work from areas where owner_id = v_owner and kind = 'work' limit 1;
  if v_work is null then
    insert into areas (owner_id, name, kind) values (v_owner, 'Work', 'work') returning id into v_work;
  end if;

  -- ── 1) STREAMS — the 7 business streams (Tech already exists; guard is idempotent) ──
  insert into streams (owner_id, area_id, name)
  select v_owner, v_work, s.name
  from (values ('Product'),('Tech'),('Growth'),('Marketing'),('Sales'),('Operator Success'),('Finance')) as s(name)
  where not exists (
    select 1 from streams x where x.owner_id = v_owner and lower(x.name) = lower(s.name)
  );

  -- ── 2) PROJECTS — the products (Trip Mini already exists under Tech) ──
  select id into v_product from streams where owner_id = v_owner and name = 'Product' limit 1;
  insert into projects (owner_id, stream_id, name, objective, health)
  select v_owner, v_product, p.name, p.objective, 'on_track'
  from (values
    ('TripzSearch',  'Traveler search & discovery — the core funnel.'),
    ('TripzOperator','Vendor SaaS portal — operator growth tools.')
  ) as p(name, objective)
  where not exists (
    select 1 from projects x where x.owner_id = v_owner and lower(x.name) = lower(p.name)
  );

  -- ── 3) GOALS — June 2026 OKRs (North Star + KRs). current=real, target=DRAFT ──
  insert into goals (owner_id, area_id, title, metric, current_value, target_value, target_date, tags)
  select v_owner, v_work, g.title, g.metric, g.cur, g.tgt, date '2026-06-30', g.tags
  from (values
    ('North Star — MRR',              '₹ / mo',        1489::numeric, 3000::numeric, array['north-star','2026-06','finance','draft-target']::text[]),
    ('Paying subscriptions',          'subscriptions', 15::numeric,   25::numeric,   array['2026-06','sales','O1','draft-target']::text[]),
    ('Operators using video gallery', 'operators',     0::numeric,    20::numeric,   array['2026-06','product','O1','draft-target']::text[]),
    ('First paid Meta campaign live', 'campaigns',     0::numeric,    1::numeric,    array['2026-06','growth','O2','draft-target']::text[]),
    ('Trip-view → enquiry CR',        '%',             8.5::numeric,  10::numeric,   array['2026-06','growth','O2','draft-target']::text[]),
    ('Verified operators',            'operators',     53::numeric,   65::numeric,   array['2026-06','sales','O3','draft-target']::text[]),
    ('30-day distinct enquiries',     'enquiries',     6::numeric,    15::numeric,   array['2026-06','operator-success','O3','draft-target']::text[])
  ) as g(title, metric, cur, tgt, tags)
  where not exists (
    select 1 from goals x where x.owner_id = v_owner and lower(x.title) = lower(g.title)
  );

  raise notice 'BizHub skeleton seeded for owner % (work area %).', v_owner, v_work;
end $$;
