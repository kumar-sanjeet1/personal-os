# Orbit OS: Complete Product Requirements And AI Handoff

## 1. Purpose Of This Document

This is the canonical product and engineering requirements handoff for Orbit
OS. Give this document to any AI coding model, product-planning model, designer,
or engineer before asking it to continue work.

Orbit OS is not intended to be a generic task manager. It is a private personal
and company operating system with a shared, model-agnostic brain. It should
remember prior progress, understand rough natural-language updates, preserve
history, suggest realistic plans, and make the same context available to
multiple AI tools.

The current repository is:

```text
/Users/sanjeetkumar/workspace/orbit-os
```

Read these files before making architectural changes:

```text
AI_REQUIREMENTS_HANDOFF.md
OPENCLAW_ARCHITECTURE.md
README.md
supabase/schema.sql
server/brain-api.mjs
src/App.tsx
src/styles.css
```

## 2. Product Vision

Orbit OS should help one owner manage:

- today's personal and professional tasks
- company streams such as tech, marketing, business, and operations
- products, projects, milestones, and long-term goals
- delegated work and follow-ups for people working under the owner
- personal habits, gym planning, learning, and personal goals
- decisions, blockers, historical progress, and weekly reviews
- rough conversational updates from the PWA, OpenClaw, and MCP-compatible tools

The system should behave like a second brain with evidence, not like an
unreliable chatbot with a long prompt.

Example:

```text
User: Update payment flow in Trip Mini.

Expected behavior:
1. Resolve Trip Mini as a known project.
2. Search active tasks, completed tasks, decisions, notes, and recent progress.
3. Detect that payment confirmation was previously shipped and failed-payment
   recovery may already be open.
4. Ask whether the user wants to create a genuinely new task, add a note, or
   reopen/update existing work.
5. Record the final decision and reason in append-only history.
```

## 3. Product Principles

### 3.1 One Shared Brain

Do not create separate memories for the PWA, Telegram, OpenClaw, or other AI
tools. Connect every interface to the same Brain API and Brain MCP server.

### 3.2 Supabase Is Operational Truth

Current tasks, statuses, goals, milestones, habits, people, decisions, reviews,
and history belong in Supabase. Markdown is important for knowledge and
retrieval, but it must not become a second task database.

### 3.3 Retrieve Context Progressively

Never load the owner's entire history into each prompt. Start with a compact,
source-linked context bundle and allow agents to retrieve deeper details when
needed.

### 3.4 Preserve History

Do not silently overwrite task history. Store current state in `tasks` and
append mutations to `task_events`, including reason, actor, source channel,
previous value, new value, and timestamp.

### 3.5 Suggestions Must Be Explainable

Avoid an opaque productivity score. Prefer specific, explainable signals:

- goal progress
- project health
- completion rhythm and streaks
- overdue risk
- repeated postponements
- stale streams or projects
- delegated blockers
- missing follow-ups

### 3.6 Suggest, Then Approve

In v1, the brain may propose schedule and priority changes but should not apply
them silently. Every proposal must show the reason and resulting changes.

## 4. Primary User And Initial Scope

The first release is an owner-first private command center:

- one owner account
- one company
- customizable company streams
- privately tracked delegated work
- personal tasks, habits, goals, gym routines, and learning notes
- hosted Supabase source of truth
- local Brain service on the OpenClaw machine
- PWA and MCP integrations as first-class interfaces

Deferred until the core workflow is trusted:

- employee logins and permissions
- Google Calendar sync and time blocking
- Telegram capture
- full quantified-health tracking
- automatic broad schedule mutation
- multi-company workspaces

The schema should remain compatible with these future additions.

## 5. Core Navigation And Screen Requirements

| Section | Purpose |
| --- | --- |
| Home | Today's tasks, daily brief, blockers, overdue items, quick capture, progress pulse |
| Work | Company streams, nested projects, milestones, task history, ownership, rhythm, stream signals |
| Personal | Personal tasks, habits, gym tracking, goals, learning notes, personal history |
| Goals | Long-term outcomes, measurable progress, linked projects and milestones |
| Backlog | Unscheduled ideas, research, someday items, and tasks needing clarification |
| People | Delegated work, owners, roles, blockers, follow-up dates |
| Reviews | Daily briefings, weekly reviews, historical progress, approved plans |
| Brain Inbox | AI proposals, contextual suggestions, and conversational planning |

### 5.1 Home

Home should prioritize actions before analytics:

1. AI-generated morning brief
2. rough natural-language capture field
3. today's personal and professional task list
4. overdue or blocked work
5. delegated follow-ups
6. concise progress pulse
7. one or two relevant brain suggestions

The PWA already includes a home quick-capture field. Do not add a floating Ask
Brain button that obstructs content.

### 5.2 Work

Use this hierarchy:

```text
company
  -> stream
    -> project
      -> milestone
        -> task
```

The Work overview should remain scan-friendly. Show tappable cards for streams
such as:

```text
tech
marketing
business
operations
```

Tapping a stream opens a nested stream workspace with:

- progress scorecard
- project health
- delivery rhythm or streak-like trend
- active and completed item counts
- contributors
- AI suggested next action
- expandable projects
- milestones inside each project
- related tasks inside the expanded project
- stream-wide tasks
- recent progress timeline
- delegated ownership and blockers

### 5.3 Task Cards And Bottom Sheets

Task cards should stay compact and tappable. Do not reveal actions on hover.

Tapping a task opens a detail-first bottom sheet showing:

- title
- area, stream, project
- priority and status
- owner
- due date and planned time
- estimated effort
- linked goal
- blocker if present
- task timeline and previous context

Actions live inside the sheet:

```text
Complete
Postpone
Add note
Blocked
Skip
```

Selecting an action transitions the same bottom sheet to a focused comment
form. Allow the user to return to task details before submitting.

### 5.4 Personal

Use separate tabs rather than one flat list:

```text
Tasks
Habits
Goals
Learnings
History
```

Gym planning begins with workout tasks, recurrence, workout category, optional
muscle groups, recovery rules, and habit logs. Defer detailed health metrics.

## 6. Example User Workflows

### 6.1 Direct Task Completion

```text
1. User taps a task card.
2. Bottom sheet opens with context and timeline.
3. User selects Complete.
4. User optionally adds a result note.
5. API updates task state and appends a task event.
6. Dashboard and relevant goal progress refresh.
```

### 6.2 Gym Reschedule

```text
User: I cannot work out today because my shoulder is uncomfortable. Move it.

Expected behavior:
1. Store the update as an event.
2. Retrieve workout history, recovery rules, and this week's plan.
3. Create a proposal rather than silently changing the schedule.
4. Show a proposal such as:
   - Keep tomorrow as recovery.
   - Move chest and triceps to Thursday.
   - Shorten Saturday upper-body work to avoid overload.
5. Apply only after approval.
```

### 6.3 External Update

Task creation and mutation must not require manual checkbox interaction in the
PWA. OpenClaw and MCP-compatible clients can use the Brain service:

```text
POST  /api/tasks
PATCH /api/tasks/:id
POST  /api/brain/chat
```

The PWA should reflect external updates after synchronization.

### 6.4 Weekly Review

Every week, generate a review that:

- summarizes completed work
- measures movement toward goals
- identifies stale projects
- detects repeatedly postponed tasks
- highlights delegated blockers
- surfaces unresolved decisions
- recommends the next week's top outcomes
- asks targeted clarification questions
- saves the approved plan

## 7. Data Model

Use separate structured entities so every concept is not reduced to a generic
task.

| Entity | Purpose |
| --- | --- |
| `areas` | Work, personal, or future custom areas |
| `streams` | Tech, marketing, business, operations, gym, learning, and custom streams |
| `projects` | Objective, health, owner, stream, current focus, target date, generated summary |
| `goals` | Target, metric, current value, deadline, tags |
| `milestones` | Measurable checkpoints linked to projects or goals |
| `tasks` | Status, priority, schedule, recurrence, effort, owner, flexibility, links |
| `habits` | Recurrence, category, streak rules, target frequency |
| `habit_logs` | Done, skipped, missed, reason, note, date |
| `people` | Role, notes, follow-up date, delegated ownership |
| `notes` | Learning, idea, progress update, reference, meeting note |
| `decisions` | Decision, rationale, project link, reconsideration date |
| `task_events` | Append-only history for task mutations |
| `reviews` | Daily briefs, weekly reviews, approved plans |
| `brain_proposals` | Approval-required schedule and priority changes |

`supabase/schema.sql` contains the prototype schema with row-level security and
`pgvector` columns.

## 8. Shared Brain Architecture

```mermaid
flowchart TD
  PWA["Orbit PWA"] --> API["Brain HTTP API"]
  OC["OpenClaw Agent"] --> MCP["Brain MCP Server"]
  OTHER["Other MCP-Compatible AI Tools"] --> MCP
  MCP --> API
  API --> DB["Hosted Supabase Postgres"]
  DB --> SYNC["Local Sync Worker"]
  SYNC --> CACHE["Local Retrieval Cache"]
  API --> CACHE
  API --> RET["Structured + Keyword + Semantic Retrieval"]
```

### Responsibilities

| Layer | Responsibility |
| --- | --- |
| Orbit PWA | Human interface, task sheets, nested progress views, chat, approvals |
| Brain HTTP API | Canonical mutation path for PWA and external channels |
| Brain MCP server | Shared tools and resources for OpenClaw and other agents |
| Supabase | Durable operational truth, history, RLS, embeddings |
| Local cache | Fast search and temporary offline resilience |
| LLM agent | Contextual reasoning and recommendations |

The LLM must not directly own task state.

## 9. Brain API And MCP Contract

### 9.1 HTTP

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

### 9.2 MCP Tools

```text
brain_context(query, scope?, date_range?, depth?)
brain_search(query, filters?)
brain_get_project(project_id)
brain_get_task(task_id)
brain_get_timeline(task_id)
brain_get_goals(scope?)
brain_get_today(date?)
brain_get_week(date?)
brain_capture(raw_message)
brain_record_event(task_id, changes, note?)
brain_propose_reschedule(reason, changes)
brain_approve_proposal(proposal_id, decision)
brain_prepare_weekly_review(date?)
```

### 9.3 MCP Resources

```text
brain://projects/{project_id}
brain://goals/{goal_id}
brain://reviews/{week}
brain://personal/preferences
```

Before planning or mutating a task, agents should retrieve relevant context.
Before changing a task, agents should retrieve the exact task and write an
append-only event.

## 10. Context Retrieval Requirements

The quality of the brain depends on retrieval, not on sending a huge prompt.

Combine:

- structured filters for exact facts
- keyword search for known product and person names
- vector similarity for semantically related notes, decisions, and tasks
- recency weighting
- project-match boosting
- active-task boosting
- importance weighting
- source IDs, timestamps, and confidence

Suggested conceptual ranking:

```text
score =
  semantic_similarity
  + keyword_match
  + recency_weight
  + project_match
  + active_task_boost
  + importance_weight
```

Support progressive depth:

```text
brain_context(query, depth="brief")
brain_context(query, depth="standard")
brain_context(query, depth="deep")
```

## 11. Existing Knowledge And Markdown Ingestion

The owner has scattered Markdown files and documentation across multiple
repositories under:

```text
/Users/sanjeetkumar/workspace
```

Do not manually combine every file into one giant note. Do not repeatedly
export Obsidian into OpenClaw.

### Recommended Local Knowledge Layout

Create a Git-backed vault on the OpenClaw machine:

```text
orbit-vault/
  inbox/
  projects/
    trip-mini/
      overview.md
      decisions.md
      progress.md
      references.md
  company/
    marketing/
    business/
    operations/
  personal/
    fitness/
    learning/
    habits/
  reviews/
    weekly/
  archive/
  sources/
    import-log.md
```

Open this same folder as an Obsidian vault if desired. Obsidian is an optional
editor and browser, not the database and not a separate brain.

Keep technical documentation in its original repositories whenever possible.
Configure OpenClaw or the future indexer to index additional Markdown paths
directly.

### Import Workflow

1. Place general planning and business notes in `orbit-vault/inbox/`.
2. Keep repo-specific technical docs inside their repos.
3. Record original source paths in frontmatter.
4. Index Markdown from the vault and selected repo documentation paths.
5. Run an importer that proposes structured records:
   - projects
   - tasks
   - completed work
   - decisions
   - blockers
   - goals
   - milestones
   - people and delegated ownership
6. Review proposed imports inside Orbit.
7. Promote approved records to Supabase.
8. Generate concise project summary resources.

Example frontmatter:

```md
---
source: /Users/sanjeetkumar/workspace/TripzTechhub/TripzMini/docs/payment-flow.md
imported_at: 2026-06-01
project: trip-mini
type: progress-note
---
```

Only actionable or measurable facts belong in structured Supabase tables. Most
reference material remains searchable knowledge.

## 12. Brain Behaviors

The brain should:

- detect semantically similar completed or active tasks before creating duplicates
- distinguish current state from historical context
- retrieve prior decisions before recommending scope
- suggest rescheduling when work is postponed or blocked
- preserve fixed commitments, dependencies, realistic effort, and recovery rules
- identify repeatedly postponed work and suggest smaller next steps
- surface inactive projects and stale streams
- identify delegated tasks requiring follow-up
- generate daily briefs and weekly reviews
- refresh project summaries after material updates
- cite source IDs and dates when making historical claims
- ask a targeted question when confidence is insufficient

## 13. Current Repository State

The repository currently contains a polished, stateful React/Vite prototype:

```text
src/App.tsx
src/styles.css
src/main.tsx
public/manifest.webmanifest
public/sw.js
server/brain-api.mjs
supabase/schema.sql
```

Implemented UI:

- mobile-first PWA shell
- Home, Work, Personal, Goals, Backlog, People, Reviews, Brain Inbox
- quick natural-language capture
- persistent Brain Chat drawer
- stream overview cards
- nested stream workspace
- expandable projects and milestones
- related tasks inside project branches
- progress rings, health badges, streak-like rhythm, trend bars
- compact tappable task cards
- detail-first task bottom sheet
- action-specific task update form
- approval proposal cards
- responsive mobile bottom navigation
- PWA manifest and offline shell

Implemented local Brain prototype:

- HTTP health endpoint
- external task creation and update
- conversational capture
- append-only in-memory events
- proposal creation and approval
- MCP tool listing and calls
- MCP resources
- local PWA polling for external updates

Important limitation:

```text
server/brain-api.mjs currently uses an in-memory development repository.
```

Do not treat it as durable storage. Replace repository helpers with Supabase
queries while preserving the current HTTP and MCP contract.

## 14. Required Production Work

### Phase 1: Durable Foundation

- apply `supabase/schema.sql`
- add Supabase authentication for the owner
- replace in-memory Brain repository with Supabase queries
- add authenticated HTTP access
- maintain append-only task events for every mutation source
- preserve source channels such as PWA, PWA chat, MCP, external API, import,
  and system

### Phase 2: Knowledge And Retrieval

- create `orbit-vault/`
- configure selected Markdown and repo documentation paths
- add importer staging and approval UI
- add keyword, structured, and vector search
- generate embeddings for tasks, projects, notes, and decisions
- add project-summary regeneration
- add source-linked context bundles

### Phase 3: OpenClaw

- run the Brain service on the OpenClaw host
- register the private MCP endpoint
- add an OpenClaw workspace skill enforcing context retrieval before mutation
- add local cache and Supabase Realtime synchronization
- add daily brief and weekly deep-review scheduled jobs

### Phase 4: Product Depth

- connect dashboards to real Supabase data
- add project detail views beyond stream nesting
- add import-review workflow
- add constraint-based reschedule proposals
- add stale-project and delegated-follow-up detection
- add review approval and historical comparison

### Phase 5: Optional Growth

- Telegram capture
- Google Calendar integration
- employee accounts, roles, permissions, notifications
- multi-company workspaces
- deeper gym and health tracking

## 15. Security Requirements

- enable Supabase RLS for every exposed table
- keep the Brain API localhost-only or private-network-only initially
- authenticate HTTP and MCP access before remote exposure
- use least-privilege database credentials
- retain an auditable event trail for all mutations
- do not give an LLM unrestricted SQL access
- keep destructive operations approval-gated
- back up Supabase and the Git-backed Markdown vault

## 16. Acceptance Scenarios

The production system should pass these end-to-end cases:

1. Create a rough Trip Mini task from PWA chat and associate it correctly.
2. Try to create an already completed payment task and receive a source-linked
   duplicate warning.
3. Tap a compact task card and open a detail-first bottom sheet.
4. Add a task note from the sheet and see it in the event timeline.
5. Postpone a gym workout with a shoulder-pain reason and receive an
   approval-required recovery-aware proposal.
6. Approve a proposal and record the resulting changes and approval event.
7. Reject a proposal and verify no schedule mutation occurs.
8. Create a task through an external API or MCP client and see it appear in the
   PWA after sync.
9. Open Tech, drill into Trip Mini, view milestones, past updates, related
   tasks, delivery rhythm, and delegated ownership.
10. Import a Markdown progress note, review proposed structured facts, and
    promote approved records to Supabase.
11. Ask an MCP-connected model for previous Trip Mini payment progress and
    receive the same source-linked truth available in the PWA.
12. Disconnect and reconnect the local Brain service and confirm sync recovery.

## 17. Engineering Guardrails For Future AI Models

- Read existing files before changing architecture.
- Keep the HTTP and MCP contracts backward compatible unless a migration is
  explicitly planned.
- Prefer progressive disclosure in the UI.
- Avoid flattening all concepts into tasks.
- Preserve append-only history.
- Do not bypass proposal approval for scheduling changes.
- Do not create a second task source of truth in Markdown or Obsidian.
- Keep repo-specific docs inside their repositories.
- Use the vault for cross-cutting knowledge and planning notes.
- Maintain mobile-first usability.
- Run `npm run build` after UI changes.
- Verify meaningful interaction changes in the browser at desktop and mobile
  widths.

## 18. Immediate Next Task Recommendation

The highest-value next implementation task is:

```text
Replace the in-memory Brain repository with Supabase persistence and add an
import-review workflow for orbit-vault and selected repository Markdown files.
```

That turns the polished prototype into a durable system capable of ingesting
real history and serving useful context to OpenClaw and other AI models.
