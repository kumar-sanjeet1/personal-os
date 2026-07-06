# Orbit Brain: OpenClaw Setup, Workflow, And Scaling Architecture

This document is the durable handoff for the Orbit personal and company
operating system. It records what should run on the OpenClaw machine, how the
PWA and shared brain fit together, and how to grow the product without turning
it into a flat task list or an opaque AI assistant.

## 1. Product Intent

Orbit is a private owner command center for one company and personal planning.
It should answer practical questions with evidence:

- What matters today?
- What has already been completed?
- Why was a decision made?
- Which stream, project, goal, or person needs attention?
- What should move when a task is blocked or postponed?

The system must accept updates from the PWA, OpenClaw, MCP-compatible tools,
and future channels such as Telegram. All channels use the same Brain API and
append-only history. Telegram is optional; it is not a separate memory.

## 2. System Architecture

```mermaid
flowchart TD
  PWA["Orbit PWA"] --> API["Local Brain HTTP API"]
  OC["OpenClaw Agent"] --> MCP["Local Brain MCP Server"]
  OTHER["Other MCP Clients"] --> MCP
  MCP --> API
  API --> DB["Hosted Supabase Postgres"]
  DB --> SYNC["Local Sync Worker"]
  SYNC --> CACHE["Local Retrieval Cache"]
  API --> CACHE
  API --> RET["Keyword + Structured + Semantic Retrieval"]
```

### Responsibilities

| Layer | Responsibility |
| --- | --- |
| Orbit PWA | Human-friendly dashboard, nested progress views, comments, task actions, proposal approvals |
| Brain HTTP API | Canonical mutation path for the PWA and external channels |
| Brain MCP Server | Shared context, resources, and tools for OpenClaw and other agents |
| Supabase | Durable source of truth, RLS, event history, embeddings, and synchronized app state |
| Local cache | Fast retrieval and temporary resilience when the hosted database is unavailable |
| LLM agent | Reasoning, clarification, and recommendations; it does not own the source of truth |

## 3. Data And Memory Model

Use structured Supabase tables for operational facts:

```text
area
  -> stream
    -> project
      -> milestone
        -> task
```

Keep separate entities for goals, habits, habit logs, people, notes, decisions,
reviews, task events, and brain proposals. `supabase/schema.sql` contains the
initial schema.

### Memory Layers

| Layer | Examples | Storage |
| --- | --- | --- |
| Current truth | Task status, due date, assignee, goal progress | Supabase |
| Timeline | Completed, blocked, postponed, reopened, reason, source channel | `task_events` |
| Decisions | Provider choice, launch constraint, deferred scope | `decisions` |
| Progress notes | Weekly update, meeting note, imported history | `notes` and `reviews` |
| Project summaries | Objective, current focus, constraints, open questions | Generated Supabase view and MCP resource |
| Personal preferences | Planning style, timezone, recovery rules, focus habits | MCP resource and optional OpenClaw Markdown memory |

Do not load all history into every prompt. Retrieve progressively:

1. Call `brain_context(query, depth="brief")`.
2. Resolve the relevant area, stream, project, and active records.
3. Retrieve exact tasks, timelines, decisions, or reviews only when needed.
4. Return evidence IDs, dates, and confidence.
5. Write all changes through an audited mutation tool.

## 4. OpenClaw Machine TODO

The prototype includes an in-memory Brain service at `server/brain-api.mjs`.
Complete these tasks on the OpenClaw host before treating it as production:

### Runtime

- [ ] Apply `supabase/schema.sql` to the hosted Supabase project.
- [x] Add OpenClaw bootstrap, update, start, registration, and verification
      shortcuts under `scripts/openclaw`.
- [x] Bind the Brain service to localhost by default and require `BRAIN_TOKEN`
      whenever it is bound to another interface.
- [x] Add MCP initialization and compliant MCP tool result envelopes.
- [x] Add an OpenClaw-host environment template containing the Brain runtime
      variables and reserved Supabase server-only values.
- [ ] Replace the in-memory repository in `server/brain-api.mjs` with Supabase
      queries while preserving the HTTP and MCP contracts.
- [ ] Run the Brain API as a supervised service using Docker Compose, systemd,
      or the host process manager.
- [x] Restrict the Brain API to localhost by default; use a private Tailscale
      address only when another trusted device needs access.
- [x] Require token-authenticated private API and MCP requests before exposing
      the service beyond localhost.

### Machine Commands

Run this once after cloning the repository on the OpenClaw host:

```bash
npm run openclaw:bootstrap
$EDITOR .env.openclaw
npm run openclaw:start
```

Run these from a second shell after the Brain service is listening:

```bash
npm run openclaw:verify
npm run openclaw:register
```

For future code deploys:

```bash
npm run openclaw:update
```

`openclaw:verify` intentionally reports `storage=memory-prototype` until the
Brain repository reads and writes Supabase. Keep `ORBIT_REQUIRE_PRODUCTION=0`
while developing the integration. Set it to `1` after Supabase persistence is
implemented so deploy verification fails if durable storage regresses.

### Retrieval And Sync

- [ ] Add keyword search, structured filters, and `pgvector` similarity search.
- [ ] Build the local retrieval cache and Supabase Realtime sync worker.
- [ ] Generate embeddings for projects, tasks, notes, and decisions.
- [ ] Regenerate concise project summaries after material changes.
- [ ] Add cache health, last-sync time, and failed-sync diagnostics.

### OpenClaw Integration

- [ ] Register `http://localhost:8787/mcp` as the private Orbit Brain MCP server.
- [ ] Add a workspace skill instructing agents to call `brain_context` before
      planning and `brain_get_task` before mutating a task.
- [ ] Require task changes to use `brain_record_event`, `brain_capture`, or the
      HTTP mutation endpoints so the timeline is never bypassed.
- [ ] Add a daily briefing job and a weekly deep-review job.
- [ ] Store only stable personal preferences in OpenClaw Markdown memory; keep
      task state and company history in Supabase.

### Shared Agent Identity

Orbit PWA and Telegram can either use separate OpenClaw agents or act as two
interfaces to the same Personal OS assistant. For the shared-agent mode, set the
Brain service to use the same OpenClaw route as Telegram:

```env
OPENCLAW_MODEL=openclaw/main
OPENCLAW_MESSAGE_CHANNEL=personal-os
```

This gives Orbit access to the same OpenClaw workspace memory (`MEMORY.md`,
`Business/`, `Personal/`, project notes, and stable preferences) that the
Telegram agent uses. The Brain API still wraps model output in reviewable drafts,
so app-side task creation, rescheduling, and workout logging remain
suggest-then-approve.

### Import Existing Progress

- [ ] Import the last 8-12 weeks of product notes, task lists, and reviews.
- [ ] Extract completed work, open work, decisions, blockers, milestones, and
      delegated ownership into reviewable staging records.
- [ ] Approve imports before promoting them into canonical tables.
- [ ] Generate one concise summary resource per active project.

## 5. Brain API And MCP Contract

All task creation and updates can originate outside the PWA. Manual checkbox
actions, PWA chat, OpenClaw, and other MCP clients share the same audited flow.

### HTTP

```text
GET    /health
GET    /api/tasks
GET    /api/tasks/:id
POST   /api/tasks
PATCH  /api/tasks/:id
POST   /api/brain/context
POST   /api/brain/chat
POST   /api/proposals
POST   /api/proposals/:id/decision
POST   /mcp
```

### MCP Tools

```text
brain_context
brain_search
brain_get_project
brain_get_task
brain_get_timeline
brain_get_goals
brain_get_today
brain_get_week
brain_capture
brain_record_event
brain_propose_reschedule
brain_approve_proposal
brain_prepare_weekly_review
brain_get_agents
brain_get_agent
brain_get_agent_tasks
brain_assign_task
brain_agent_start_task
brain_agent_update_task
brain_agent_complete_task
brain_agent_block_task
brain_agent_checkin
```

### Agent Workforce

OpenClaw agents are modeled as assignable `people` rows with `kind='agent'`.
This keeps task ownership unified: humans and agents both receive work through
`tasks.assignee_id`, and every update remains visible in the same task timeline.

Agent metadata:

```text
people.kind          human | agent
people.agent_key     stable key such as openclaw-main or finance-agent
people.status        idle | working | blocked | offline
people.capabilities  text[] such as code, finance, seo, deploy
people.last_seen_at  latest MCP check-in
```

Agents may write progress directly to `task_events` and update ordinary task
fields. Destructive actions and major planning changes should still use the
existing proposal/approval workflow.

### MCP Resources

```text
brain://projects/{project_id}
brain://goals/{goal_id}
brain://reviews/{week}
brain://personal/preferences
```

## 6. Scheduling And Approval Policy

Use `suggest_then_approve` for v1:

1. Capture the update and append an event.
2. Retrieve related tasks, constraints, goals, and recent history.
3. Create a `brain_proposal` showing original values, suggested values, and
   reasoning.
4. Apply changes only after explicit approval.
5. Record approval or rejection in history.

Start deterministic constraints before adding sophisticated AI scheduling:

- fixed versus flexible tasks
- dependencies and blockers
- maximum realistic daily effort
- deadline protection
- workout recovery windows
- repeated-postponement detection

## 6.1 Orbit Coach Layer

Orbit Coach is the proactive layer that makes the system useful without waiting
for the owner to chat every time. Its first version is deterministic:

- create persistent `coach_notifications`
- surface due-soon and overdue tasks
- surface delegated follow-ups
- surface pending Brain proposals
- detect goals without an active next action
- auto-create one low-risk weekly goal check-in task when a goal has no active
  task

Coach uses fingerprints to avoid duplicate notification spam. Low-risk routine
work, such as weekly progress check-ins, may be created automatically. Planning
mutations such as reschedules, priority changes, and deletions still go through
Brain proposals and owner approval.

The PWA can run Coach on Home load and through a manual Run button. The next
production step is to run the same rules from an OpenClaw cron/systemd timer so
notifications and check-in tasks are generated even when the app is closed.

## 7. UI Scaling Rules

As data grows, preserve hierarchy and progressive disclosure:

- Home shows today, blockers, delegated follow-ups, and explainable signals.
- Work first shows stream cards; tapping a card opens its stream workspace.
- A stream workspace shows scorecards, nested projects, milestones, tasks,
  recent updates, delivery rhythm, ownership, and AI suggestions.
- Project children expand only when needed; do not show every nested record at
  once.
- Task cards are compact tap targets. Tapping opens a detail-first bottom sheet
  with metadata, goal linkage, blockers, and timeline. Complete, postpone,
  block, note, and skip actions live inside that sheet rather than appearing on
  hover.
- Personal keeps distinct views for tasks, habits, goals, learnings, and
  history.
- Brain Inbox remains the review queue for recommendations and conversations.

Avoid a single productivity score. Prefer goal progress, project health,
streaks, trend charts, overdue risk, repeated postponements, and delegated
blockers because each signal is explainable.

## 8. Delivery Sequence

1. Connect the current PWA and Brain service to hosted Supabase.
2. Add authentication and local/private-network access controls.
3. Implement search, embeddings, sync cache, and import review.
4. Register the MCP server and OpenClaw skill.
5. Add daily and weekly planning jobs.
6. Add Telegram capture, calendar sync, or team logins only after the core
   workflow is trusted.
