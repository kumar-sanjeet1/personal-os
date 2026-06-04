# Orbit-Brain MCP — Issue Report

> Compiled 2026-06-04 from a live debugging session (Claude Code) plus a source-code root-cause pass.
> **Server:** `server/brain-api.mjs` — Node.js (`node:http`), Supabase + in-memory prototype repos, listens on `127.0.0.1:8787`.
> **Goal:** hand this to the orbit-brain team to fix. Each item has a symptom, root cause (`file:line`), and a suggested fix.

## How these were found
- **Black-box:** drove the MCP tools live from Claude Code (read + write).
- **White-box:** read `server/brain-api.mjs` to root-cause each observed behavior.

## Environment / setup note (NOT a server bug)
The MCP header is `Authorization: Bearer ${ORBIT_BRAIN_TOKEN}`. That variable must exist in **Claude Code's launch environment** (or be baked into `~/.claude.json`). Exporting it in a shell *after* launch does not reach the running app — this caused early "✗ Failed to connect" confusion. Not an orbit-brain defect; documenting so it isn't mistaken for one.

---

## Severity summary

| # | Severity | Component | `file:line` | One-line symptom |
|---|----------|-----------|-------------|------------------|
| 1 | 🔴 CRITICAL | HTTP server lifecycle | `brain-api.mjs:1540–1598`, `504–511` | One slow query hangs/kills the server; all later calls get connection-refused |
| 2 | 🟠 HIGH | `brain_get_today(date)` | `318–324` | Times out with a `date` arg (no-arg works) — unindexed `due_at` scan |
| 3 | 🟠 HIGH | `brain_capture` parsing | `608–631`, `374–400` | No field extraction — whole sentence becomes the title |
| 4 | 🟡 MED | `brain_capture` title | `629`, `398` | Literal `todo:`/`task:` prefix left in title |
| 5 | 🟠 HIGH | `brain_record_event` | `281–291`, `287`, `252/288` | Silently ignores `area`; mangles `due_at` timezone (05:30Z→17:00Z) |
| 6 | 🟡 MED | Timezone handling | `659`, `252`, `288`, `1203–1222` | IST↔UTC conversion inconsistent; hardcoded `17:00Z` default |
| 7 | 🟡 MED | Silent field drops | `281–291`, `1525` | Unknown/unmapped fields ignored with no error; no arg validation |
| 8 | 🟢 LOW | No delete tool | `635–649` | Can't delete/archive a task; junk captures accumulate |
| 9 | 🟢 LOW | `brain_get_today()` default | `318–324` | No date arg returns ALL tasks, not "today" |
| 10 | 🟢 LOW | Silent event errors | `209–210` | Task write succeeds even if the audit event fails |
| 11 | 🟠 HIGH | Work/Personal ↔ stream wiring | `121`, `306`, `542`, `1186` | `area` isn't a real field — it's derived from `stream_id`; can't be set, inconsistent with goals |

---

## Details

### 1. 🔴 CRITICAL — Server instability / cascading failure
**Symptom (reproduced live):** issued 7 read calls; `brain_get_week` and `brain_search` **timed out**, then `brain_get_goals` → "socket closed unexpectedly", then `brain_get_project/get_task/get_timeline/context` all → "Unable to connect." Across the session we also saw bare `000`, `ConnectionRefused`, and intermittent timeouts. A single slow/heavy request appears to block or crash the process, taking down everything after it.
**Root cause:** `createServer(async …)` at `1540–1598` has **no `req`/`res` timeouts, no `clientError`/`error` handlers, no graceful shutdown, no concurrency/backpressure control**. Body read `for await (const chunk of req)` at `504–511` has no timeout, so a slow/aborted client can hang a handler. Heavy queries (#2) compound this.
**Fix:** `req.setTimeout(30000)`/`res.setTimeout(30000)`; `server.on('clientError', …)` and `server.on('error', …)`; `SIGTERM` graceful close; ensure all DB calls are bounded (timeouts) so one slow query can't wedge the loop. Run under a supervisor (pm2/systemd) so a crash auto-restarts.

### 2. 🟠 HIGH — `brain_get_today` times out when given a `date`
**Symptom:** `brain_get_today()` (no arg) returns instantly; `brain_get_today(date="2026-06-04")` times out (reproduced twice). `brain_get_week`/`brain_search` likewise timed out.
**Root cause:** `318–324` filters `due_at` with `.gte(...).lte(...)` on an **unindexed** column → full scan; combined with #1, it wedges the server.
**Fix:** add `CREATE INDEX idx_tasks_due_at ON tasks(due_at);` (and indexes backing `get_week`/`search`); use a half-open range (`>= day, < next-day`); add a query timeout.

### 3. 🟠 HIGH — `brain_capture` does no structured extraction
**Symptom:** input `"Add todo: Review first paid Meta campaign plan. Tomorrow (2026-06-05) at 11:00 AM IST. Area: Work. Stream: Growth."` produced a task with the **entire string as the title**, `due_at=null`, `due_date=null`, `area="personal"` (default), `stream` defaulted. (Same pattern visible in older `task: Meeting with Kajal …` rows.)
**Root cause:** `608–631` / `374–400` are hardcoded heuristics (only special-case "payment+trip", "gym+postpone"); everything else strips a prefix and does `createTask({ title: text })`. No date/time/area/stream parsing, no NLU/LLM.
**Fix:** add a parse step (regex for `Area:`, `Stream:`, `tomorrow/today`, `HH:MM am/pm`, TZ) or route capture through the LLM draft pipeline; populate `due_at/due_date/area/stream` and use the cleaned title.

### 4. 🟡 MEDIUM — `todo:`/`task:` prefix left in title
**Symptom:** stored title was `"todo: Review first paid Meta campaign plan. …"`.
**Root cause:** regex at `629`/`398` is `/^(add|create|task:?)\s+/i` — strips `Add` but not `todo:`.
**Fix:** `/^(add|create|task:?|todo:?)\s+/i`.

### 5. 🟠 HIGH — `brain_record_event` ignores `area`, mangles `due_at`
**Symptom:** sent `{title, due_date, priority, area:"work", due_at:"2026-06-05T05:30:00+00:00"}`. Title/date/priority applied; **`area` stayed "personal"**; **`due_at` stored as `2026-06-05T17:00:00+00:00`** (~+11.5h off; intended 11:00 IST = 05:30Z).
**Root cause:** `updateTask` whitelist (`281–291`) has no `area` patch — `area` is *derived* from `stream_id` (`:121`), so a bare `area` string is silently dropped (**this is the wiring issue #11**). `due_at` is written without TZ normalization (`287`); hardcoded date→time default is `17:00Z` (`252`,`288`).
**Fix:** map `area`→`stream_id` (or persist `area`); normalize/validate `due_at` to UTC; **reject or echo** unknown fields so silent drops are visible.

### 6. 🟡 MEDIUM — Timezone handling inconsistent (IST = UTC+5:30)
**Root cause:** prefs declare `timezone: "Asia/Kolkata"` (`659`) but date→datetime defaults hardcode `17:00Z` (`252`,`288`); the offset helpers `inferRescheduledDueAt`/`utcToOffsetParts` (`1203–1222`) are **not used** in `brain_capture`/`brain_record_event`.
**Fix:** single TZ pipeline applied on every write/read; document the expected `due_at` format in tool descriptions.

### 7. 🟡 MEDIUM — Silent field drops + no argument validation
**Root cause:** unknown/unmapped fields in `updateTask` (`281–291`) are dropped silently; the memory-prototype `updateTask` (`563`) over-permissively spreads ALL changes (could set `owner_id`/`created_at`). Tool args aren't validated against declared schemas (`1525`).
**Fix:** validate args (Zod/JSON-Schema) and return which fields were applied vs. rejected.

### 8. 🟢 LOW — No delete/archive tool
**Root cause:** tool list (`635–649`) has no `brain_delete_task`; no DELETE route; repos have no delete. Combined with #3, junk/duplicate captures accumulate and can't be removed.
**Fix:** add `brain_delete_task` (soft-delete `status="deleted"`).

### 9. 🟢 LOW — `brain_get_today()` with no date returns everything
**Root cause:** `318–324` leaves the query unfiltered when `date` is omitted → returns all tasks (not "today").
**Fix:** default to today's ISO date.

### 10. 🟢 LOW — Silent audit-event errors
**Root cause:** `sbEvent` errors are logged, not thrown (`209–210`) — a task write succeeds even if its audit event fails (silent audit gaps).
**Fix:** surface or make configurable.

### 11. 🟠 HIGH — Work/Personal "area" is wired to `stream_id`, not a real field
**Symptom:** `Area: Work` never sticks. Captured/updated tasks stay `"personal"` unless they happen to have a stream. You **can't** mark a task Work without assigning a stream, **can't** have a Personal task that belongs to a stream, and **can't** set `area` directly at all. (This is the root cause behind #3's `area="personal"` default and #5's ignored `area`.)
**Root cause:** tasks have **no `area`/`area_id` column** — for Supabase rows it's computed: `area: row.stream_id ? "work" : "personal"` (`brain-api.mjs:121`). Consequences:
- `brain_record_event({area:"work"})` is a silent no-op (nothing to patch) — #5.
- `brain_capture` with no stream → always `"personal"` — #3.
- **Inconsistent with goals**, which use a real `areas` table (`area:areas(kind)`, `:306`; goals carry `area_id`). Tasks and goals model "area" two different ways.
- **Repos disagree on the default:** memory-prototype `createTask` uses `area: input.area || "work"` (`:542`); Supabase derives `"personal"` when no stream. Same call, different result by backend.
- Even the LLM draft path maps `area==="Work"` → `streams[0]` (`:1186`) — it grabs the *first* stream, so it can't target the named one (e.g. "Growth").
**Why it matters:** "Work vs Personal" (life area) and "stream" (Tech/Growth/Sales function) are **two independent axes**. Coupling them makes valid states unrepresentable — a Work task with no stream, or a Personal task tied to a project — and silently mislabels everything captured without a stream.
**Fix:** give tasks a first-class `area` (or `area_id`, mirroring goals) decoupled from `stream_id`; let `brain_capture`/`brain_record_event` set it; default consistently across both repos; when a stream name is supplied ("Growth"), resolve it to the real `stream_id` instead of `streams[0]`.

---

## Recommended fix order
1. **#1 server lifecycle** (timeouts, error handlers, supervisor/auto-restart) — unblocks reliable use of everything else.
2. **#2 indexes + bounded queries** — stops the slow-query → crash chain.
3. **#11 area↔stream wiring** + **#5/#6 record_event/TZ** + **#3 capture parsing** — make writes actually do what's asked (area, time, stream).
4. **#4, #7, #8, #9, #10** — correctness/UX polish + the delete gap.

## Appendix — raw session evidence
- Connectivity states observed: `000`, `401`, `ConnectionRefused`, timeouts, "socket closed unexpectedly", "Unable to connect".
- `brain_capture` result: `title="todo: Review first paid Meta campaign plan. Tomorrow (2026-06-05) at 11:00 AM IST. Area: Work. Stream: Growth."`, `due_at=null`, `area="personal"`.
- `brain_record_event` result: `area` unchanged (`personal`); `due_at="2026-06-05T17:00:00+00:00"` (expected `05:30:00Z`).
- Test task left in the system (no delete tool to remove it): `b79735f5-c43a-4db3-86e3-85af851d50a0`.
