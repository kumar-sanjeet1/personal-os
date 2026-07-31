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

## 2. Install & build

```bash
cd /opt/orbit-os
npm ci
npm run build   # tsc -b && vite build
```

**PASS:** build exits 0, `dist/` is produced.

## 3. Supabase dashboard — enable Realtime

In Supabase → Database → Replication (or Realtime), enable changes for:
`tasks, task_events, goals, projects, milestones, streams, people, habits, habit_logs,
notes, reviews, brain_proposals`.

**PASS:** the above tables are in the realtime publication. (Without this, PWA push-sync
via `useRealtimeSync` won't fire — the app still works via refetch, but not instantly.)

## 4. (Re)start the Brain service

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

## 5. Verify keys are *working* (durable storage + auth + MCP)

```bash
cd /opt/orbit-os
ORBIT_REQUIRE_PRODUCTION=1 npm run openclaw:verify
```

**PASS:** verifier prints `storage=supabase`, confirms private routes reject missing
tokens (401), MCP initializes, tools list, and a tool call returns a compliant envelope.
With the prod gate on, the script **fails** the deploy if storage is not Supabase.

### 5a. Live write → DB round-trip (proves the service-role key actually writes the real DB)

```bash
TOKEN=$(grep '^BRAIN_TOKEN=' .env.openclaw | cut -d= -f2-)
BASE="http://127.0.0.1:8787"
NEW=$(curl -s -X POST "$BASE/api/tasks" -H "authorization: Bearer $TOKEN" \
  -H 'content-type: application/json' -d '{"title":"deploy smoke test"}')
echo "$NEW"                       # expect a real UUID id
curl -s "$BASE/api/tasks" -H "authorization: Bearer $TOKEN" | grep -q "deploy smoke test" \
  && echo "✓ task round-trips via API" || echo "✗ task not found"
```

**PASS:** the created task has a UUID `id` and appears in the list. Confirm it is also
visible in the **Supabase Table Editor** (`tasks`) and in the **PWA** within a few seconds
(realtime). Then delete the smoke-test task from the Supabase Table Editor.

### 5b. Chat streaming sanity (model provider working)

```bash
curl -sN -X POST "$BASE/api/brain/ai-sdk-chat" -H "authorization: Bearer $TOKEN" \
  -H 'content-type: application/json' \
  -d '{"context":{"today":"'"$(date +%F)"'"},"messages":[{"id":"u1","role":"user","parts":[{"type":"text","text":"hi"}]}]}' \
  | head -c 200
```

**PASS:** the response is an SSE stream of `data: {"type":"text-delta",...}` chunks (real
streaming). If it returns `{"type":"error","errorText":"AI unavailable..."}`, the model
provider key is missing/invalid — fix before completing the deploy.

## 6. PWA (client) env — build-time

The PWA bundle bakes in `VITE_*` vars at build time. Ensure the deployed build was built
with: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_BRAIN_API_URL`, and
`VITE_BRAIN_TOKEN` (= server `BRAIN_TOKEN`). No new client vars were added this release.

**PASS:** opening the PWA → Brain drawer shows "Context synced", a message streams token
by token, and confirming a draft card creates a task that appears in the list.

---

## Rollback

```bash
git log --oneline -5
git revert <deploy-commit>      # or: git checkout <prev-tag> && npm ci && npm run build
sudo systemctl restart orbit-brain
```
The change is backward compatible: with `SUPABASE_*` unset the server reverts to the
in-memory store, so a fast mitigation for a Supabase/key problem is to blank those vars
(set `ORBIT_REQUIRE_PRODUCTION=0`) and restart — chat still streams; external state is
just non-durable until fixed.

## Known limitations (not blockers)

- **MCP/external captures with a bare `due_date`** (no clock time) land at **17:00 UTC**.
  The in-app chat is unaffected — it emits ISO `dueAt` in the owner's timezone. Prefer
  passing `due_at` (ISO) over `due_date` from external agents.
- Server reads (search/context/lists) assume a **single-owner** database; writes are
  owner-scoped via `ORBIT_OWNER_ID`. Multi-tenant use would need per-request owner scoping.
- MCP `resources/*` still serve the prototype seed (projects/goals/reviews metadata);
  the dynamic MCP **tools** use Supabase.
