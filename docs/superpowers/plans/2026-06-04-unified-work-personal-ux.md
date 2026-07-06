# Unified Work + Personal Detail UX — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restructure Work and Personal into one shared `area → stream tiles → stream detail → project detail` experience, with tasks grouped under streams and running goals + progress visible per stream and project.

**Architecture:** Add real drill-in routes (replacing Work's accordion/client-state nav). Build three area-agnostic components (`AreaOverview`, `StreamDetail`, `ProjectDetail`) mounted under both `/work/*` and `/personal/*`. Link goals to streams/projects via two new nullable FK columns on `goals`. Re-home the existing Gym/Habits/Learnings tab components into Personal's stream details.

**Tech Stack:** React 18 + TypeScript + Vite + React Router v7 + Tailwind + shadcn/Radix + TanStack Query + Supabase (Postgres).

**Testing note:** this repo has **no unit-test harness** (no vitest/jest; build = `tsc -b && vite build`). Per the codebase's actual pattern, each task is verified by **`npx tsc -b` (typecheck) + `/browse` smoke checks**, not unit tests. Keep commits frequent.

**Spec:** `docs/superpowers/specs/2026-06-04-unified-work-personal-ux-design.md`

---

## File Structure

**New:**
- `src/features/area/AreaOverview.tsx` — stream tiles + tasks-by-stream (per area)
- `src/features/area/StreamDetail.tsx` — project tiles + stream goals + stream tasks
- `src/features/area/ProjectDetail.tsx` — project card + goals + active/previous tasks + activity
- `src/features/area/StreamTile.tsx`, `ProjectTile.tsx`, `StatStrip.tsx`, `GoalProgressRow.tsx`, `ActivityTimeline.tsx`
- `src/data/activity.ts` + `src/hooks/useProjectActivity.ts` — task_events across a project
- `supabase/migrations/2026-06-04-goal-stream-link.sql` — goal↔stream/project columns
- `supabase/seed-personal.sql` + `supabase/seed-personal.mjs` — personal streams + goal backfill

**Modify:**
- `src/app/router.tsx` — add stream/project child routes
- `src/types/domain.ts` — `Goal` gains `streamId`, `projectId`; add `ProjectActivityItem`
- `src/types/database.ts` — `GoalRow` gains `stream_id`, `project_id`
- `src/data/goals.ts` — extend `GOAL_SELECT`; add `fetchGoals({streamId|projectId})`
- `src/data/mapper.ts` — `GoalRowJoined` + `dbGoalToUi` map new fields
- `src/hooks/useGoals.ts` — add `useStreamGoals`, `useProjectGoals`
- `src/hooks/useStreams.ts` — accept optional `areaKind`
- `src/features/work/WorkPage.tsx` — becomes thin wrapper → `<AreaOverview area="work" />`
- `src/features/personal/PersonalPage.tsx` — becomes `<AreaOverview area="personal" />`

**Retire (Task 10):** `src/features/work/StreamGrid.tsx`, `StreamWorkspace.tsx`, `ProjectNode.tsx`; the Personal tab shell (keep `GymTab`/`HabitsTab`/`LearningsTab` bodies — they get re-homed).

---

## Task 1: Schema — link goals to streams/projects

**Files:**
- Create: `supabase/migrations/2026-06-04-goal-stream-link.sql`

- [ ] **Step 1: Write the migration**
```sql
-- 2026-06-04-goal-stream-link.sql — goals may attach to a stream and/or project.
-- Additive + idempotent. Both columns nullable: a goal may stay area-only.
alter table goals add column if not exists stream_id  uuid references streams(id);
alter table goals add column if not exists project_id uuid references projects(id);
create index if not exists goals_stream_id_idx  on goals(stream_id)  where stream_id  is not null;
create index if not exists goals_project_id_idx on goals(project_id) where project_id is not null;
```

- [ ] **Step 2: Apply it** (self-loads `DATABASE_URL` from `.env.local`, like `seed-bizhub.mjs`)
Run: `node -e "import('pg').then(async({default:pg})=>{const {readFile}=await import('node:fs/promises');let u=process.env.DATABASE_URL;if(!u){const t=await readFile('supabase/.env.local','utf8').catch(()=>'');for(const l of t.split('\n')){const m=l.match(/^\s*DATABASE_URL\s*=\s*(.*)$/);if(m)u=m[1].replace(/^[\"']|[\"']$/g,'')}}const c=new pg.Client({connectionString:u,ssl:{rejectUnauthorized:false}});await c.connect();await c.query(await readFile('supabase/migrations/2026-06-04-goal-stream-link.sql','utf8'));console.log('migration applied');await c.end()})"`
Expected: `migration applied`

- [ ] **Step 3: Verify columns exist**
Run the same pattern with query `select column_name from information_schema.columns where table_name='goals' and column_name in ('stream_id','project_id')`.
Expected: two rows.

- [ ] **Step 4: Coordinate note** — tell the brain-fix agent the new nullable `goals.stream_id`/`project_id` exist so `brain_get_goals`/`brain_record_event` pass them through. (Non-breaking; they default null.)

- [ ] **Step 5: Commit**
```bash
git add supabase/migrations/2026-06-04-goal-stream-link.sql
git commit -m "feat(db): link goals to streams/projects (nullable FKs)"
```

---

## Task 2: Seed personal streams + backfill goal stream_id

**Files:**
- Create: `supabase/seed-personal.sql`, `supabase/seed-personal.mjs`

- [ ] **Step 1: Write `seed-personal.sql`** (idempotent; resolves owner + personal area)
```sql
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

  -- Backfill: attach BizHub work goals to their stream via the stream tag they carry.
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
```

- [ ] **Step 2: Write `seed-personal.mjs`** — copy `supabase/seed-bizhub.mjs` exactly, changing only the filename it reads to `seed-personal.sql`.

- [ ] **Step 3: Apply**
Run: `node supabase/seed-personal.mjs`
Expected: `seed-personal.sql applied ✅`

- [ ] **Step 4: Verify** via `brain_get_goals` (work goals now carry `stream_id`) or a `select name from streams join areas ... where kind='personal'` (4 rows).

- [ ] **Step 5: Commit**
```bash
git add supabase/seed-personal.sql supabase/seed-personal.mjs
git commit -m "feat(db): seed personal streams + backfill goal stream links"
```

---

## Task 3: Data layer — Goal gains stream/project; filtered goal hooks; stream-by-area

**Files:**
- Modify: `src/types/database.ts` (GoalRow), `src/types/domain.ts` (Goal), `src/data/mapper.ts`, `src/data/goals.ts`, `src/hooks/useGoals.ts`, `src/hooks/useStreams.ts`

- [ ] **Step 1: `src/types/domain.ts`** — add to the `Goal` interface:
```ts
  streamId: string | null;
  projectId: string | null;
```

- [ ] **Step 2: `src/types/database.ts`** — add to `GoalRow` (and its Insert/Update if present):
```ts
  stream_id: string | null;
  project_id: string | null;
```

- [ ] **Step 3: `src/data/mapper.ts`** — map them in `dbGoalToUi` (after `tags`):
```ts
    streamId: row.stream_id ?? null,
    projectId: row.project_id ?? null,
```

- [ ] **Step 4: `src/data/goals.ts`** — extend select + add filtered fetch:
```ts
const GOAL_SELECT = `*, area:areas ( id, name, kind )` as const; // stream_id/project_id are in *

export async function fetchGoals(filter?: { streamId?: string; projectId?: string }): Promise<Goal[]> {
  if (DEMO) return demoFetchGoals();
  let q = supabase.from("goals").select(GOAL_SELECT).order("target_date", { ascending: true, nullsFirst: false });
  if (filter?.streamId) q = q.eq("stream_id", filter.streamId);
  if (filter?.projectId) q = q.eq("project_id", filter.projectId);
  const { data, error } = await q;
  if (error) throw new Error(`Failed to load goals: ${error.message}`);
  return (data as GoalRowJoined[]).map(dbGoalToUi);
}
```

- [ ] **Step 5: `src/hooks/useGoals.ts`** — add filtered hooks alongside `useGoals`:
```ts
export function useStreamGoals(streamId: string) {
  return useQuery({ queryKey: ["goals", "stream", streamId], queryFn: () => fetchGoals({ streamId }) });
}
export function useProjectGoals(projectId: string) {
  return useQuery({ queryKey: ["goals", "project", projectId], queryFn: () => fetchGoals({ projectId }) });
}
```

- [ ] **Step 6: `src/hooks/useStreams.ts`** — accept optional area kind. Read the existing file; change `fetchStreams` to accept `{ areaKind?: "work" | "personal" }` and add `.eq("areas.kind", areaKind)` via the area join (or filter client-side on the joined `area.kind` if the select already joins areas). Key the query `["streams", areaKind ?? "all"]`.

- [ ] **Step 7: Verify typecheck**
Run: `npx tsc -b`
Expected: no errors.

- [ ] **Step 8: Commit**
```bash
git add src/types src/data/goals.ts src/data/mapper.ts src/hooks/useGoals.ts src/hooks/useStreams.ts
git commit -m "feat(data): goals carry stream/project; filtered goal + stream-by-area hooks"
```

---

## Task 4: Project activity feed (task_events across a project)

**Files:**
- Create: `src/data/activity.ts`, `src/hooks/useProjectActivity.ts`
- Modify: `src/types/domain.ts` (add `ProjectActivityItem`)

- [ ] **Step 1: `src/types/domain.ts`** — add:
```ts
export interface ProjectActivityItem {
  id: string; taskId: string; taskTitle: string; eventType: string;
  note: string | null; createdAt: string;
}
```

- [ ] **Step 2: `src/data/activity.ts`**
```ts
import { supabase } from "@/lib/supabase";
import type { ProjectActivityItem } from "@/types/domain";

export async function fetchProjectActivity(projectId: string, limit = 20): Promise<ProjectActivityItem[]> {
  const { data, error } = await supabase
    .from("task_events")
    .select("id, task_id, event_type, note, created_at, task:tasks!inner ( title, project_id )")
    .eq("task.project_id", projectId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`Failed to load activity: ${error.message}`);
  return (data ?? []).map((r: any) => ({
    id: r.id, taskId: r.task_id, taskTitle: r.task?.title ?? "", eventType: r.event_type,
    note: r.note, createdAt: r.created_at,
  }));
}
```

- [ ] **Step 3: `src/hooks/useProjectActivity.ts`**
```ts
import { useQuery } from "@tanstack/react-query";
import { fetchProjectActivity } from "@/data/activity";
export function useProjectActivity(projectId: string) {
  return useQuery({ queryKey: ["activity", "project", projectId], queryFn: () => fetchProjectActivity(projectId) });
}
```

- [ ] **Step 4: Verify** `npx tsc -b` → no errors.
- [ ] **Step 5: Commit** `feat(data): project activity feed from task_events`

---

## Task 5: Small presentational pieces

**Files:** Create `src/features/area/StreamTile.tsx`, `ProjectTile.tsx`, `StatStrip.tsx`, `GoalProgressRow.tsx`, `ActivityTimeline.tsx`

Implement using existing primitives: `Card`/`CardContent` (`@/components/ui/card`), `Badge`, `ProgressRing` (`@/components/shared/ProgressRing`), `streamAccent` (`@/lib/tokens`), `cn` (`@/lib/utils`), lucide icons. Each is a pure presentational component (props in, JSX out) — match the Tailwind class style used in `StreamGrid.tsx` (rounded-2xl, border, bg-card, shadow-card, text-sm/xs).

- [ ] **StreamTile** props `{ stream: Stream; activeCount: number; progress: number; to: string }` — a `<Link to={to}>` styled like the StreamGrid button, with the accent icon, name, `{activeCount} active`, and a small `<ProgressRing value={progress} size={28} />`.
- [ ] **ProjectTile** props `{ project: Project; activeCount: number; progress: number; to: string }` — `<Link>` card with name, a health `<Badge>` (map `on_track`→neutral/green, else warning), `{activeCount} active`, `<ProgressRing value={progress} size={24} />`.
- [ ] **StatStrip** props `{ progress: number; active: number; done: number; velocity: number }` — one flex row: `▓ {progress}%`, `{active} active`, `{done} done`, `{rate}% done-rate` (rate = done/(active+done)), `{velocity} done/7d`. Use muted text + `Separator` dots.
- [ ] **GoalProgressRow** props `{ goal: Goal }` — title + `current→target metric` + a linear `Progress` (`@/components/ui/progress`) + `{progress}%`.
- [ ] **ActivityTimeline** props `{ items: ProjectActivityItem[] }` — vertical list: `{date} · {taskTitle} → {eventType}`, newest first; `EmptyState` when none.
- [ ] **Verify** `npx tsc -b` → no errors.
- [ ] **Commit** `feat(ui): area tiles, stat strip, goal row, activity timeline`

---

## Task 6: AreaOverview + wire `/work` and `/personal`

**Files:** Create `src/features/area/AreaOverview.tsx`; Modify `src/features/work/WorkPage.tsx`, `src/features/personal/PersonalPage.tsx`, `src/app/router.tsx`

- [ ] **Step 1: `AreaOverview.tsx`** props `{ area: "work" | "personal" }`:
  - `const base = area === "work" ? "/work" : "/personal"`.
  - `useStreams({ areaKind: area })`, `useProjects()`, `useTasks({ area: area === "work" ? "Work" : "Personal", status: ["todo","progress","blocked"] })`, `useGoals()`.
  - Top: `SectionHeader` (`area==="work" ? "Company"/"Work" : "Life"/"Personal"`), then a `grid grid-cols-2 gap-3` of `StreamTile` (activeCount = tasks with that `streamId`; progress = mean progress of goals with that `streamId`; `to={`${base}/${stream.id}`}`).
  - Below: "Tasks by stream" — for each stream, a `SectionHeader` (stream name, action link `see all → ${base}/${stream.id}`) + `TaskCard` list of that stream's open tasks. Personal tasks with no stream group under a "General" header.
  - Loading → `TaskListSkeleton`; error → `ErrorState`; empty → `EmptyState`.

- [ ] **Step 2: WorkPage/PersonalPage** become wrappers:
```tsx
// WorkPage.tsx
import { AreaOverview } from "@/features/area/AreaOverview";
export function WorkPage() { return <AreaOverview area="work" />; }
```
```tsx
// PersonalPage.tsx
import { AreaOverview } from "@/features/area/AreaOverview";
export function PersonalPage() { return <AreaOverview area="personal" />; }
```

- [ ] **Step 3: router** — add lazy detail routes (keep existing index routes):
```tsx
const StreamDetail = lazy(() => import("@/features/area/StreamDetail").then((m)=>({default:m.StreamDetail})));
const ProjectDetail = lazy(() => import("@/features/area/ProjectDetail").then((m)=>({default:m.ProjectDetail})));
// inside children, after the existing "work"/"personal" entries:
{ path: "work/:streamId", element: lazyPage(<StreamDetail area="work" />) },
{ path: "work/:streamId/:projectId", element: lazyPage(<ProjectDetail area="work" />) },
{ path: "personal/:streamId", element: lazyPage(<StreamDetail area="personal" />) },
{ path: "personal/:streamId/:projectId", element: lazyPage(<ProjectDetail area="personal" />) },
```
(StreamDetail/ProjectDetail are created in Tasks 7–8; this step adds the imports + routes, so build them first or stub them to satisfy typecheck — implement order 7,8 then wire here.)

- [ ] **Step 4: Verify** `npm run build` succeeds; `/browse` `goto http://127.0.0.1:5174/work` → tiles + tasks-by-stream render; repeat `/personal`.
- [ ] **Step 5: Commit** `feat(area): AreaOverview; /work and /personal use shared overview`

---

## Task 7: StreamDetail page

**Files:** Create `src/features/area/StreamDetail.tsx`

- [ ] **Step 1** props `{ area: "work" | "personal" }`; `const { streamId } = useParams()`.
  - `useStreams({areaKind:area})` → find `stream`; `useProjects(streamId)`; `useTasks({ streamId })`; `useStreamGoals(streamId)`.
  - Header: back `<Link to={base}>`, stream name with `streamAccent`.
  - PROJECTS: `grid grid-cols-2` of `ProjectTile` (activeCount from tasks where `projectId===p.id` and open; progress = mean of that project's goals or project rollup; `to={`${base}/${streamId}/${p.id}`}`).
  - STREAM GOALS: `GoalProgressRow` for goals with this `streamId` and `projectId == null`.
  - STREAM TASKS: `TaskCard` list of tasks with this `streamId` and `projectId == null`.
  - Loading/error/empty states.
- [ ] **Step 2: Verify** `npm run build`; `/browse` `goto .../work/<streamId>` → projects + goals + tasks render; back link works.
- [ ] **Step 3: Commit** `feat(area): StreamDetail page`

---

## Task 8: ProjectDetail page

**Files:** Create `src/features/area/ProjectDetail.tsx`

- [ ] **Step 1** props `{ area }`; `const { streamId, projectId } = useParams()`.
  - `useProjects(streamId)` → find `project`; `useTasks({ projectId })`; `useProjectGoals(projectId)`; `useProjectActivity(projectId)`.
  - Split tasks: `active = status in [todo,progress,blocked]`, `previous = status in [done,skipped]`.
  - `velocity` = previous tasks with `dueAt`/updated within 7 days (use `dueAt`; if not available, count of `previous`).
  - Layout per spec §3.3: back `<Link to={`${base}/${streamId}`}>`; **project card** (objective, currentFocus, targetDate, health Badge); **StatStrip** (progress = mean project goals, active.length, previous.length, velocity); **pinned next action** (highest-priority active task as a `TaskCard`); **RUNNING GOALS** (`GoalProgressRow` per project goal); **ACTIVE TASKS** (`TaskCard` list); **PREVIOUS** (collapsed `Accordion` of `TaskCard`); **ACTIVITY** (`ActivityTimeline`).
  - Loading/error/empty states.
- [ ] **Step 2: Verify** `npm run build`; `/browse` `goto .../work/<streamId>/<projectId>` → card, goals, active, previous (expand), activity all render; screenshot.
- [ ] **Step 3: Commit** `feat(area): ProjectDetail page`

---

## Task 9: Re-home Personal (Gym/Habits/Learnings) into stream details

**Files:** Modify `src/features/area/StreamDetail.tsx`; reuse `src/features/personal/GymTab.tsx`, `HabitsTab.tsx`, `LearningsTab.tsx`

- [ ] **Step 1** In `StreamDetail`, when `area==="personal"`, render an activity panel by stream name **below** the standard sections:
```tsx
{area === "personal" && stream?.name === "Health & Fitness" && <GymTab />}
{area === "personal" && stream?.name === "Mindset & Habits" && <HabitsTab />}
{area === "personal" && stream?.name === "Learning" && <LearningsTab />}
```
(Import the three tab bodies. They already self-fetch via their hooks, so they drop in unchanged.)
- [ ] **Step 2: Verify** `npm run build`; `/browse` `goto .../personal/<health-fitness-stream-id>` → Gym tracker renders inside the stream detail; Habits + Learnings likewise.
- [ ] **Step 3: Commit** `feat(personal): re-home Gym/Habits/Learnings into stream details`

---

## Task 10: Retire old Work/Personal shells + final verification

**Files:** Delete `src/features/work/StreamGrid.tsx`, `StreamWorkspace.tsx`, `ProjectNode.tsx`; Modify `src/features/personal/PersonalPage.tsx` (already a wrapper — remove the old tab container + unused tab imports: `TasksTab`, `GoalsTab`, `HistoryTab` if now unused).

- [ ] **Step 1** Remove the three Work files and any imports referencing them (only `WorkPage` referenced them; it's now a wrapper). Grep first: `grep -rn "StreamGrid\|StreamWorkspace\|ProjectNode" src` → expect no remaining imports.
- [ ] **Step 2** Remove now-unused Personal tab files only if nothing imports them (`grep -rn "TasksTab\|GoalsTab\|HistoryTab" src`). Keep `GymTab/HabitsTab/LearningsTab` (used in Task 9).
- [ ] **Step 3: Verify** `npm run build` clean. `/browse` smoke test all routes: `/work`, `/work/:id`, `/work/:id/:pid`, `/personal`, `/personal/:id`, `/personal/:id/:pid` — snapshot each; confirm no console errors (`$B console --errors`).
- [ ] **Step 4: Commit** `chore(work,personal): retire legacy stream/tab shells`

---

## Self-Review

- **Spec coverage:** §2 routes → Task 6/router; §3.1 AreaOverview → Task 6; §3.2 StreamDetail → Task 7; §3.3 ProjectDetail → Task 8; §4 schema → Task 1; §5 personal-as-streams + re-home → Tasks 2,9; §6 data layer → Tasks 3,4; §6 extras (stat strip, activity, momentum ring, pinned next action) → Tasks 5,8. ✓ All covered.
- **Type consistency:** `Goal.streamId/projectId` (Task 3) used in Tasks 5–8; `ProjectActivityItem` (Task 4) used in Task 5/8; `fetchGoals({streamId|projectId})` + `useStreamGoals`/`useProjectGoals` consistent across Tasks 3,7,8. ✓
- **Placeholders:** schema + data-layer steps are complete code; component tasks specify exact props, hooks, sections, and `to=` targets, and instruct matching existing primitives (`Card`, `TaskCard`, `ProgressRing`, `Badge`, `Progress`) whose APIs the implementer reads in-repo. No "TBD".
- **Risk:** `useStreams` area filtering (Task 3 Step 6) depends on the existing select's area join — implementer reads the file and picks `.eq` vs client filter. Flagged inline.
