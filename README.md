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

To show direct outside updates inside the PWA, create `.env.local` from
`.env.example` before starting Vite. The dashboard polls the local Brain API and
mirrors in-app task actions and chat captures through the same audited service.

## External task mutations

Tasks do not have to be updated manually through the PWA. Any trusted client can
use the Brain API, and each mutation writes an append-only event.

```bash
curl -X POST http://localhost:8787/api/tasks \
  -H 'content-type: application/json' \
  -d '{"title":"Review Trip Mini pricing","stream":"business","project":"trip-mini"}'

curl -X PATCH http://localhost:8787/api/tasks/task-trip-mini-recovery \
  -H 'content-type: application/json' \
  -d '{"status":"done","note":"Validated the recovery path from an external agent"}'

curl -X POST http://localhost:8787/api/brain/chat \
  -H 'content-type: application/json' \
  -d '{"message":"Postpone my gym workout to tomorrow because my shoulder needs rest"}'
```

MCP-compatible tools can connect to:

```text
http://localhost:8787/mcp
```

The reference Brain service is intentionally model-agnostic and uses an
in-memory repository for local development. Replace its repository functions
with Supabase queries after applying `supabase/schema.sql`; preserve the HTTP
and MCP contracts.

## OpenClaw production handoff

See [`OPENCLAW_ARCHITECTURE.md`](./OPENCLAW_ARCHITECTURE.md) for the full
workflow, scaling architecture, memory model, MCP contract, and the remaining
OpenClaw-machine setup checklist.

## AI continuation handoff

Start with [`AI_REQUIREMENTS_HANDOFF.md`](./AI_REQUIREMENTS_HANDOFF.md) when
giving this repository to another AI model. It contains the complete product
requirements, user workflows, architecture, ingestion strategy, current
implementation state, roadmap, and acceptance scenarios.
