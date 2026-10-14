# Orbit Personal OS

A mobile-first personal and company command center. The React PWA is usable with
seeded local state immediately. `server/brain-api.mjs` provides the local Brain
HTTP and MCP contract for direct outside updates, and `supabase/schema.sql`
defines the hosted source-of-truth schema.

## Run the prototype

```bash
npm install
npm run dev
```

Run the local Brain service separately:

```bash
npm run brain
```

Create `.env.local` from `.env.example` before starting Vite. The PWA uses
Supabase for app state and the local Brain API for AI drafts.

## OpenClaw machine shortcuts

After cloning the repository on the OpenClaw machine:

```bash
npm run openclaw:bootstrap
$EDITOR .env.openclaw
npm run openclaw:start
```

In a second terminal:

```bash
npm run openclaw:verify
npm run openclaw:register
```

For later deploys, push your changes and run:

```bash
npm run openclaw:update
```

`openclaw:verify` checks health, HTTP authentication, MCP initialization, MCP
tool discovery, and a real MCP tool call. Production must report
`storage=supabase`; set `ORBIT_REQUIRE_PRODUCTION=1` in `.env.openclaw` to make
that a deployment gate.

Before deploying the stability-hardening release, apply these additive migrations
in order:

1. [`supabase/migrations/2026-07-31-stability-hardening-v1.sql`](./supabase/migrations/2026-07-31-stability-hardening-v1.sql)
2. [`supabase/migrations/2026-08-01-brain-conversations-v1.sql`](./supabase/migrations/2026-08-01-brain-conversations-v1.sql)

The first adds server-computed goal rollups, goal lifecycle history, workspace voice
vocabulary, and task-scoped team permissions. The second adds durable Brain
conversations and messages, isolated by signed-in actor and focused entity. Existing
measurable goals remain metric-driven; targetless goals become task-driven.

For AI drafts and briefings, prefer routing through the OpenClaw Gateway already
running on the host:

```env
OPENCLAW_GATEWAY_URL=http://127.0.0.1:18789
OPENCLAW_GATEWAY_TOKEN=...
OPENCLAW_MODEL=openclaw/orbit
OPENCLAW_MESSAGE_CHANNEL=orbit-brain
```

The Gateway Chat Completions endpoint must be enabled in OpenClaw. Keep the
Gateway on loopback: its bearer token is an operator credential. For isolated
drafting, route Orbit to the dedicated `orbit` OpenClaw agent with
`tools.profile: "minimal"` and `tools.deny: ["bundle-mcp"]`.

If Telegram already has the owner context you want Orbit to share, route Orbit
through the same Personal OS agent instead:

```env
OPENCLAW_MODEL=openclaw/main
OPENCLAW_MESSAGE_CHANNEL=personal-os
```

This shares the OpenClaw agent identity and workspace memory, while the Brain API
still keeps PWA changes as reviewable drafts. The PWA commits only after the
owner confirms in the app.

The Orbit chat drawer uses the Vercel AI SDK transport against:

```text
POST /api/brain/ai-sdk-chat
```

That endpoint streams AI SDK UI message chunks and attaches Orbit drafts as a
`data-drafts` part. The older JSON endpoint remains available for non-streaming
callers:

```text
POST /api/brain/ai-chat
```

Brain chat history is server-owned after the conversation migration. Global chat,
goal/task/project/stream chat, and person-agent chat each receive separate histories.
The server combines recent turns, an automatic older-turn digest, the last proposed
drafts, and a fresh authoritative workspace snapshot before generation. Until the
migration is active the client retains its current device history and displays
`Device history`; after activation it displays `History synced`.

While a response is being prepared, the chat shows live phases for conversation
loading, workspace synchronization, reference resolution, model reasoning, draft
validation, and saving. Context-specific shortcut chips remain available above the
composer for common task and status actions.

### Sarvam voice chat

Set `SARVAM_API_KEY` in the Brain server's `.env.openclaw` to enable the chat
microphone and reply read-aloud controls. The browser sends recordings to the
Brain server; the Sarvam key is never bundled into the PWA.

```env
SARVAM_API_KEY=your-server-only-key
SARVAM_STT_LANGUAGE_CODE=unknown
SARVAM_TTS_LANGUAGE_CODE=en-IN
SARVAM_TTS_SPEAKER=shubh
```

Voice input uses Saaras v3 and stops automatically at 29 seconds. Read-aloud
uses Bulbul v3. Microphone access requires HTTPS in deployed browsers (localhost
is the development exception).

## External task mutations

Tasks do not have to be updated manually through the PWA. Any trusted local
client can use the Brain API. Set `BRAIN_TOKEN` and include it on every private
request:

```bash
curl -X POST http://localhost:8787/api/tasks \
  -H 'content-type: application/json' \
  -H "authorization: Bearer $BRAIN_TOKEN" \
  -d '{"title":"Review Trip Mini pricing","stream":"business","project":"trip-mini"}'

curl -X PATCH http://localhost:8787/api/tasks/task-trip-mini-recovery \
  -H 'content-type: application/json' \
  -H "authorization: Bearer $BRAIN_TOKEN" \
  -d '{"status":"done","note":"Validated the recovery path from an external agent"}'

curl -X POST http://localhost:8787/api/brain/chat \
  -H 'content-type: application/json' \
  -H "authorization: Bearer $BRAIN_TOKEN" \
  -d '{"message":"Postpone my gym workout to tomorrow because my shoulder needs rest"}'
```

MCP-compatible tools can connect to:

```text
http://localhost:8787/mcp
```

Every MCP client can call the read-only `brain_get_tool_guide` function to
learn which authorized tool fits a task. It returns permission-filtered
categories, recommended workflows, mutation/destructive flags, required roles
and agent capabilities, argument summaries, full input schemas, and related
tools. Standard `tools/list` responses also include MCP annotations such as
`readOnlyHint`, `destructiveHint`, and `idempotentHint`.

Recommended client bootstrap:

1. Initialize MCP and read `tools/list`.
2. Call `brain_get_tool_guide` once, optionally filtered by category.
3. Use `brain_context` or a read tool to resolve authoritative IDs.
4. Call an allowed mutation tool, then fetch the affected record to verify it.

For always-on team/cloud access, keep Brain on loopback and expose only the MCP
endpoint through the public gateway documented in
[`docs/public-mcp-gateway.md`](./docs/public-mcp-gateway.md).

The Brain service is model-agnostic and its MCP endpoint supports Streamable
HTTP initialization and tool results. With the server-side Supabase variables
configured, Brain, MCP, the PWA, goal rollups, and capability checks share the
same authoritative workspace data. The in-memory repository remains only as an
explicit local fallback.

## Team sharing

Orbit supports a lightweight team mode: each teammate signs in with their own
Supabase Auth user, shares the company work board, and keeps their own Brain
Inbox, Coach queue, daily brief, and local chat transcript. Personal navigation
is hidden for non-owner team members and personal-area data remains owner-only
through RLS.

See [`docs/team-sessions-v1.md`](./docs/team-sessions-v1.md) for the Supabase
setup SQL and current limits.

## OpenClaw production handoff

See [`OPENCLAW_ARCHITECTURE.md`](./OPENCLAW_ARCHITECTURE.md) for the full
workflow, scaling architecture, memory model, MCP contract, and the remaining
OpenClaw-machine setup checklist.

## AI continuation handoff

Start with [`AI_REQUIREMENTS_HANDOFF.md`](./AI_REQUIREMENTS_HANDOFF.md) when
giving this repository to another AI model. It contains the complete product
requirements, user workflows, architecture, ingestion strategy, current
implementation state, roadmap, and acceptance scenarios.

For AI clients that need to connect and execute work through TripzOS, use
[`docs/ai-client-setup-and-execution-guide.md`](./docs/ai-client-setup-and-execution-guide.md).
It covers MCP setup, OpenClaw routing, stream knowledge rules, Workspace
proposal flow, task mutation guardrails, and verification checks.
