# Orbit OS — Deploy Checklist

Deploy gate for the **Brain server** (`server/brain-api.mjs`, AI chat + MCP + Supabase
sync) and the **PWA**. Written for an automated deploy agent: each step has a command and
an explicit **PASS** criterion. Stop and fail the deploy if any **PASS** is not met.

Paths assume the systemd layout (`/opt/orbit-os`, env at `/opt/orbit-os/.env.openclaw`).
Adjust if running manually. Run server steps **on the OpenClaw/Brain machine**.

---

## 0. What changed in this release (why the new keys matter)

The Brain server now reads/writes the **real Supabase database** (single source of truth)
instead of an in-memory demo store, and the chat streams via the AI SDK. This adds three
**server-only** env vars. If they are missing the server **silently falls back** to the
non-durable in-memory store — so verifying them is the core of this checklist.

| Var | New? | Required for prod | Notes |
|-----|------|-------------------|-------|
| `SUPABASE_URL` | ✅ new | yes | Same project as the PWA — the `VITE_SUPABASE_URL` value **without** the `VITE_` prefix. |
| `SUPABASE_SERVICE_ROLE_KEY` | ✅ new | yes | **Secret**, distinct from the anon key. Dashboard → Project Settings → API → `service_role`. Bypasses RLS — server-only, never `VITE_`. |
| `ORBIT_OWNER_ID` | ✅ new | yes | Owner's `auth.users` UUID; stamps all server writes. (If unset the server resolves it from a task row and logs a warning — set it explicitly for prod.) |
| `ORBIT_REQUIRE_PRODUCTION` | ⚪ existing | set to `1` | Makes `openclaw:verify` **fail** unless storage is Supabase. The deploy gate. |
| `BRAIN_TOKEN` | ⚪ existing | yes (non-localhost) | Shared bearer secret; must equal the PWA's `VITE_BRAIN_TOKEN`. |
| `ANTHROPIC_API_KEY` *or* `OPENCLAW_GATEWAY_URL`+`OPENCLAW_GATEWAY_TOKEN` | ⚪ existing | one required | Without a model provider, chat streams an "AI unavailable" error. |
| `SARVAM_API_KEY` | ✅ voice | for voice chat | Server-only key for Saaras v3 transcription and Bulbul v3 read-aloud. |

---

## 1. Pre-deploy — env keys present

```bash
cd /opt/orbit-os
REQUIRED="SUPABASE_URL SUPABASE_SERVICE_ROLE_KEY ORBIT_OWNER_ID BRAIN_TOKEN"
for v in $REQUIRED; do
  grep -qE "^${v}=.+" .env.openclaw && echo "✓ $v set" || echo "✗ $v MISSING/empty"
done
# model provider: at least one path must be present
grep -qE "^ANTHROPIC_API_KEY=.+" .env.openclaw \
  || { grep -qE "^OPENCLAW_GATEWAY_URL=.+" .env.openclaw && grep -qE "^OPENCLAW_GATEWAY_TOKEN=.+" .env.openclaw; } \
  && echo "✓ model provider configured" || echo "✗ no model provider"
grep -qE "^ORBIT_REQUIRE_PRODUCTION=1" .env.openclaw && echo "✓ prod gate on" || echo "⚠ prod gate off"
grep -qE "^SARVAM_API_KEY=.+" .env.openclaw && echo "✓ Sarvam voice configured" || echo "⚠ voice disabled"
```

**PASS:** every `REQUIRED` var prints `✓`, a model provider is configured, and the prod
gate is on. `BRAIN_TOKEN` is not the placeholder `replace-with-a-long-random-token`.
For a voice-enabled release, the Sarvam check must also print `✓`.

> Sanity: `SUPABASE_URL` should equal the PWA's `VITE_SUPABASE_URL`, and `BRAIN_TOKEN`
> should equal the PWA's `VITE_BRAIN_TOKEN`, or chat/auth will fail.

## 2. Apply the additive stability and conversation migrations

Apply both files, in this order, to the same Supabase project used by the PWA:

```text
supabase/migrations/2026-07-31-stability-hardening-v1.sql
supabase/migrations/2026-08-01-brain-conversations-v1.sql
```

Apply it before deploying the new server/client. It is additive and the prior
application version ignores the new fields while the rollout is in progress.

**PASS:** the migration finishes without errors and these read-only checks succeed:

```sql
select status, progress_mode, completed_at from public.goals limit 1;
select task_included_count, task_completed_count, effective_progress
from public.goals_with_rollup limit 1;
select canonical_text, aliases from public.workspace_vocabulary limit 10;
select task_scope, can_finalize_tasks from public.team_members limit 10;
select actor_key, scope_key, summary from public.brain_conversations limit 10;
select conversation_id, role, status from public.brain_messages limit 10;
```

Verify Arya and Kajal have `task_scope='all'` and
`can_finalize_tasks=true`. Do not run automated mutation tests against this
production workspace; use the separate seeded test workspace.

## 3. Install, test, and build

```bash
cd /opt/orbit-os
npm ci
npm run test:hardening
npm run build   # tsc -b && vite build
```

**PASS:** build exits 0, `dist/` is produced.

## 4. Supabase dashboard — enable Realtime

In Supabase → Database → Replication (or Realtime), enable changes for:
`tasks, task_events, goals, projects, milestones, streams, people, habits, habit_logs,
notes, reviews, brain_proposals, goal_events, team_members, workspace_vocabulary,
brain_conversations, brain_messages`.

**PASS:** the above tables are in the realtime publication. (Without this, PWA push-sync
via `useRealtimeSync` won't fire — the app still works via refetch, but not instantly.)

## 5. (Re)start the Brain service

```bash
sudo systemctl restart orbit-brain     # systemd injects .env.openclaw via EnvironmentFile
sudo systemctl status orbit-brain --no-pager
# manual alternative (sources .env.openclaw itself): npm run openclaw:start
```

**PASS:** unit is `active (running)`; logs show
`Storage mode: supabase (...)` — **not** `memory-prototype`.

> Note: under systemd, `EnvironmentFile=/opt/orbit-os/.env.openclaw` injects all vars, so
> the unit's `npm run brain` sees them. Only **manual** runs must use `openclaw:start`
> (plain `npm run brain` from a shell does NOT load `.env.openclaw`).

## 6. Verify keys are *working* (durable storage + auth + MCP)

```bash
cd /opt/orbit-os
ORBIT_REQUIRE_PRODUCTION=1 npm run openclaw:verify
```

**PASS:** verifier prints `storage=supabase`, confirms private routes reject missing
tokens (401), MCP initializes, tools list, and a tool call returns a compliant envelope.
With the prod gate on, the script **fails** the deploy if storage is not Supabase.

### 6a. Read-only authoritative-context check

```bash
TOKEN=$(grep '^BRAIN_TOKEN=' .env.openclaw | cut -d= -f2-)
BASE="http://127.0.0.1:8787"
curl -sS -X POST "$BASE/api/brain/context-snapshot" \
  -H "authorization: Bearer $TOKEN" \
  -H 'content-type: application/json' \
  -d '{"surface":"deploy_check","message":"What should I focus on?","context":{"timeZone":"Asia/Kolkata"}}'
```

**PASS:** the response has `meta.contextVersion=2`, `meta.source="supabase"`,
and a non-empty authoritative context. After migration, `meta.warnings` must not
contain `Goal rollup migration is not active`.

Run task creation/completion and Arya/Kajal/Claude permission matrices only in
the seeded test workspace. Never create a deploy smoke-test task in production.

### 6b. Chat streaming sanity (model provider working)

```bash
curl -sN -X POST "$BASE/api/brain/ai-sdk-chat" -H "authorization: Bearer $TOKEN" \
  -H 'content-type: application/json' \
  -d '{"context":{"today":"'"$(date +%F)"'"},"messages":[{"id":"u1","role":"user","parts":[{"type":"text","text":"hi"}]}]}' \
  | head -c 200
```

**PASS:** the response is an SSE stream of `data: {"type":"text-delta",...}` chunks (real
streaming). If it returns `{"type":"error","errorText":"AI unavailable..."}`, the model
provider key is missing/invalid — fix before completing the deploy.

## 7. PWA (client) env — build-time

The PWA bundle bakes in `VITE_*` vars at build time. Ensure the deployed build was built
with: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_BRAIN_API_URL`, and
`VITE_BRAIN_TOKEN` (= server `BRAIN_TOKEN`). No new client vars were added this release.

**PASS:** opening the PWA → Brain drawer shows "Context synced" and "History synced",
response phases update while the model works, a message streams token by token, and
reopening the same scoped chat restores its recent messages. Confirming a draft card
creates a task that appears in the list.

Also verify on Android Chrome/PWA at 320–430px: Work, Goals, a goal detail,
People, Workspace, the Brain drawer, keyboard-open composer, back navigation,
and rotation. Voice must show transcript corrections before sending and allow
Undo.

---

## Rollback

```bash
git log --oneline -5
git revert <deploy-commit>      # or: git checkout <prev-tag> && npm ci && npm run build
sudo systemctl restart orbit-brain
```
The application code remains backward compatible if it must be reverted. The
database migration is additive: leave its columns, tables, policies, and view in
place during an application rollback. Do not drop them during an incident.

Do not blank `SUPABASE_*` as a production mitigation; that would split Brain
from the PWA source of truth. If Supabase is unavailable, keep
`ORBIT_REQUIRE_PRODUCTION=1`, fail closed, and restore the previous application
build while investigating.

## Known limitations (not blockers)

- **MCP/external captures with a bare `due_date`** (no clock time) land at **17:00 UTC**.
  The in-app chat is unaffected — it emits ISO `dueAt` in the owner's timezone. Prefer
  passing `due_at` (ISO) over `due_date` from external agents.
- Server reads (search/context/lists) assume a **single-owner** database; writes are
  owner-scoped via `ORBIT_OWNER_ID`. Multi-tenant use would need per-request owner scoping.
- MCP `resources/*` still serve the prototype seed (projects/goals/reviews metadata);
  the dynamic MCP **tools** use Supabase.
