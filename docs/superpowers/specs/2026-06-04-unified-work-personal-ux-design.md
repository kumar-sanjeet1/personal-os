# Orbit OS — Unified Work + Personal Detail UX (Design Spec)

> **Date:** 2026-06-04
> **Status:** Approved (design) — proceeding to implementation plan
> **Scope:** Sub-project #1 of 3. Restructure Work and Personal into one shared
> `area → stream tiles → stream detail → project detail` experience, with tasks grouped
> under streams and running goals + progress visible per stream/project.
> **Out of scope (later sub-projects):** workout plans (#2), performance/intelligence layer (#3).

---

## 1. Context & Decisions

The app (`/Users/sanjeetkumar/workspace/orbit-os`, React 18 + TS + Vite + React Router v7 +
Tailwind + shadcn/Radix + TanStack Query + Supabase) today renders:
- **Work** (`src/features/work/`): `WorkPage` toggles `StreamGrid` ↔ `StreamWorkspace` via
  client state; projects are accordion items (`ProjectNode`). No stream/project **routes**.
- **Personal** (`src/features/personal/`): a 6-tab dashboard (Tasks/Gym/Habits/Goals/Learnings/History).
- Data model: `areas → streams → projects → tasks`; **goals attach to an `area` only**
  (`goals.area_id`), not to streams/projects.

Decisions locked in brainstorming:

| Decision | Choice |
|----------|--------|
| First sub-project | Foundation: unified Work + Personal detail UX |
| Personal model | **Unify** — Personal activities become **streams under the personal area**, reusing the same tile→detail components as Work |
| Goal ↔ stream link | **Option A** — add nullable `stream_id` + `project_id` FK to `goals` |
| Mode | Design → then build |

**Principle:** Work and Personal are the same shape (`area → streams → projects → tasks/goals`).
Build the UI **once**, parameterized by area; mount it under both route trees.

---

## 2. Routing (React Router v7 — `src/app/router.tsx`)

```
/work                          → <AreaOverview area="work">
/work/:streamId                → <StreamDetail>
/work/:streamId/:projectId     → <ProjectDetail>
/personal                      → <AreaOverview area="personal">
/personal/:streamId            → <StreamDetail>
/personal/:streamId/:projectId → <ProjectDetail>
```
Replace `WorkPage`'s `selectedStreamId` client-state navigation with route params
(`useParams`). Keep `/work` and `/personal` as top-level nav entries (`src/app/shell/nav.ts`).
Mobile bottom-nav unchanged.

---

## 3. Shared components (new) + reuse

New (in `src/features/area/`, shared by both areas):
- **`AreaOverview`** — stream tiles grid + "tasks by stream" list.
- **`StreamDetail`** — project tiles + stream goals + stream-level tasks.
- **`ProjectDetail`** — project card + running goals + active tasks + previous tasks + activity.
- **`StreamTile`**, **`ProjectTile`**, **`StatStrip`**, **`GoalProgressRow`**, **`ActivityTimeline`** — small presentational pieces.

Reuse as-is: `TaskCard`, `ProgressRing`, `Card`/`CardContent`, `SectionHeader`, `Badge`,
`Sparkline`, `EmptyState`, `TaskDetailSheet` (`src/components/shared/`, `src/components/ui/`).
`StreamGrid` and `ProjectNode` logic is absorbed into `AreaOverview`/`StreamDetail` then removed.

### 3.1 AreaOverview
Tiles (one per stream in the area): icon, name, active-task count, `ProgressRing` of rolled-up
stream goal progress. Below: tasks grouped under each stream (a `SectionHeader` per stream +
`TaskCard` list), driven by `useTasks({ area })` grouped client-side by `stream_id`.

### 3.2 StreamDetail (`/:area/:streamId`)
Header (stream name + accent color). `ProjectTile` row (name, health badge, active count,
progress ring) → links to ProjectDetail. `STREAM GOALS` (goals whose `stream_id` = this stream,
no `project_id`). `STREAM TASKS` (tasks with this `stream_id` and no `project_id`).

### 3.3 ProjectDetail (`/:area/:streamId/:projectId`)
- **Project card:** objective, current_focus, target_date, health badge.
- **StatStrip:** progress %, active count, done count, done-rate, velocity (done last 7d).
- **Running goals:** goals whose `project_id` = this project. (Stream-level goals live on the stream detail page, not here.)
- **Active tasks:** `useTasks({ projectId, status: open })`.
- **Previous tasks:** done/skipped, collapsed (`Accordion`).
- **Activity timeline:** `task_events` across this project's tasks, newest first.
- **Pinned next action:** highest-priority active task surfaced at top.

---

## 4. Schema change (`orbit-os/supabase/`)

New migration file `supabase/migrations/2026-06-04-goal-stream-link.sql` (additive, idempotent):
```sql
alter table goals add column if not exists stream_id  uuid references streams(id);
alter table goals add column if not exists project_id uuid references projects(id);
create index if not exists goals_stream_id_idx  on goals(stream_id)  where stream_id  is not null;
create index if not exists goals_project_id_idx on goals(project_id) where project_id is not null;
```
Both nullable — a goal may stay area-only, or attach to a stream and/or project.
**Coordinate with the brain-fix agent** (the brain's `goals` reads/writes must tolerate the
new columns; `brain_record_event`/`brain_get_goals` should pass them through).

Backfill: set `stream_id` on the seeded BizHub goals using their existing stream tag
(e.g. tag `growth` → Growth stream id) in the same migration or a follow-up seed update.

---

## 5. Personal as streams (seed + re-home)

The personal `area` already exists (the "Gym 4×/week" goal references it). Seed personal
**streams** under it (idempotent SQL, sibling of `seed-bizhub.sql`):
`🏋️ Health & Fitness`, `📚 Learning`, `🧘 Mindset/Habits`, `💸 Money` (starter set; tiles are
addable later).

Re-home existing tab components into the unified shell — **no logic thrown away**:
- `GymTab` → rendered inside the **Health & Fitness** stream/activity detail (this is where
  Sub-project #2 workout plans attach).
- `HabitsTab` (+`HabitCard`) → **Mindset/Habits** stream detail.
- `LearningsTab` → **Learning** stream detail.
- `PersonalPage`'s tab container is replaced by `AreaOverview area="personal"`.
- `TasksTab`/`GoalsTab`/`HistoryTab` content folds into the overview + stream/detail views.

---

## 6. Data layer (`src/data/`, `src/hooks/`)

- **`goals.ts` / `useGoals`:** extend select to include `stream_id, project_id`; add filtered
  variants `useStreamGoals(streamId)`, `useProjectGoals(projectId)`. Update `mapper.ts` + the
  `Goal` type in `src/types/domain.ts` (and regenerate/update `database.ts`).
- **`streams.ts` / `useStreams(areaKind?)`:** filter by area kind (join `areas`).
- **`projects.ts` / `useProjects(streamId)`:** already scoped; reuse.
- **`tasks.ts` / `useTasks`:** already supports `{ area, streamId, projectId, status }`; reuse.
- **Project activity:** new `useProjectActivity(projectId)` — `task_events` joined to tasks
  where `project_id = X`, newest first (no existing query for cross-task events; add one).
- **Rollups (client-side, lightweight):** stream progress ring = mean of stream goals'
  progress; project stat strip = counts/rates from the task list. (Heavier rollups are
  Sub-project #3.)

---

## 7. Non-goals (YAGNI / deferred)

- Workout **plans** + prescriptions + task↔workout link → Sub-project #2.
- Performance/intelligence dashboards, streak analytics, weekly growth, assistant nudges →
  Sub-project #3. (This spec adds only the lightweight stat strip + activity timeline.)
- No new visual design system; reuse existing Tailwind tokens + shadcn components.
- People/Reviews/Brain pages untouched.

---

## 8. Build sequence

1. Schema migration: `goals.stream_id` + `goals.project_id` (+ indexes); coordinate with brain agent.
2. Seed personal streams; backfill goal `stream_id` from tags.
3. Data layer: extend `goals` select/mapper/type; `useStreamGoals`/`useProjectGoals`;
   `useStreams(areaKind)`; `useProjectActivity`.
4. Build shared `AreaOverview`, `StreamDetail`, `ProjectDetail` + small pieces; wire routes.
5. Point `/work` at `AreaOverview area="work"`; retire `StreamGrid`/`StreamWorkspace`/`ProjectNode`.
6. Re-home Gym/Habits/Learnings into Personal streams; replace `PersonalPage` tabs with
   `AreaOverview area="personal"`.
7. Verify (section 9).

---

## 9. Verification (end-to-end)

- `npm run dev`, open `:5174` → `/work` shows stream tiles + tasks grouped by stream.
- Tap a stream → `/work/:streamId` shows project tiles + stream goals.
- Tap a project → `/work/:streamId/:projectId` shows the project card, running goals, active +
  previous tasks, activity timeline.
- Repeat under `/personal` (Health & Fitness, Learning, …); confirm Gym/Habits/Learnings render
  in their stream details.
- DB: a goal with `stream_id` set appears under that stream and on its project; goals with no
  link still show in Goals page.
- Drive it headless with `/browse` (goto, snapshot, screenshot) to confirm each page renders.
