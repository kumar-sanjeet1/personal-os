# TripzOS AI Client Setup And Execution Guide

This guide is for Claude Code, OpenClaw agents, local scripts, scheduled agents,
and any MCP-compatible AI client that needs to work with TripzOS safely.

TripzOS has three important layers:

- **PWA**: human dashboard for Home, Work, Workspace, People, Goals, and Stream Knowledge.
- **Brain API / MCP**: local OpenClaw service that exposes safe tools for AI clients.
- **Supabase**: canonical database and source of truth.

The rule of thumb:

```text
Read context first. Propose plans before creating work. Record every mutation.
```

## 1. Connection

### OpenClaw Machine

The Brain server runs on the OpenClaw machine:

```text
http://127.0.0.1:8787/mcp
```

It requires:

```http
Authorization: Bearer <BRAIN_TOKEN>
```

Get the token on the OpenClaw machine from:

```bash
cd /home/ubuntu/workspace/personal-os
grep '^BRAIN_TOKEN=' .env.openclaw
```

Do not commit or share the token publicly.

### Local SSH Tunnel

From Sanjeet's local machine:

```bash
ssh -i /Users/sanjeetkumar/Documents/openclaw/open-claw-final.pem \
  -L 8787:127.0.0.1:8787 \
  ubuntu@ec2-3-108-234-150.ap-south-1.compute.amazonaws.com
```

Then local clients can use:

```text
http://127.0.0.1:8787/mcp
```

For always-on team or cloud AI access, use the public gateway flow in
[`docs/public-mcp-gateway.md`](./public-mcp-gateway.md). Public clients should
connect to a domain such as:

```text
https://brain.tripzsearch.com/mcp
```

with their own role-specific bearer token.

### Basic MCP Smoke Test

```bash
TOKEN="paste-brain-token"

curl -s http://127.0.0.1:8787/mcp \
  -H "authorization: Bearer $TOKEN" \
  -H "content-type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

Expected: a JSON-RPC response with tools such as:

```text
brain_get_stream_knowledge
workspace_create_proposal
brain_get_task
brain_record_event
```

## 2. Example Client Configs

### Generic MCP Client

Use Streamable HTTP MCP:

```json
{
  "mcpServers": {
    "tripzos-brain": {
      "url": "http://127.0.0.1:8787/mcp",
      "headers": {
        "Authorization": "Bearer <BRAIN_TOKEN>"
      }
    }
  }
}
```

### OpenClaw Agent

Register the MCP server on the OpenClaw machine:

```bash
cd /home/ubuntu/workspace/personal-os
npm run openclaw:register
```

Verify:

```bash
npm run openclaw:verify
```

Expected:

```text
health ok; storage=supabase; ai=true
MCP tools discovered
Brain verification passed.
```

### Custom Script

```js
const endpoint = "http://127.0.0.1:8787/mcp";
const token = process.env.BRAIN_TOKEN;

async function callTool(name, args) {
  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: Date.now(),
      method: "tools/call",
      params: { name, arguments: args },
    }),
  });
  const json = await res.json();
  if (json.error || json.result?.isError) throw new Error(JSON.stringify(json));
  return json.result.structuredContent;
}
```

## 3. Required Agent Workflow

### For Any Stream Work

Agents must start with Stream Knowledge:

```text
brain_get_stream_knowledge(stream_id)
```

Then retrieve related task/project context:

```text
brain_context(query)
brain_get_project(project_id)
brain_get_task(task_id)
brain_get_timeline(task_id)
```

Only after this should the agent propose or execute work.

### For Larger Plans

Use Workspace instead of creating tasks directly:

```text
workspace_create_proposal(...)
```

The proposal should include:

- `stream_id`
- `project_id` when known
- source agent key
- evidence
- risks
- expected impact
- suggested task items

Admin then reviews in `/workspace` and converts selected items into tasks.

### For Direct Task Execution

Direct task updates are allowed when the task already exists and the agent has
enough context.

Required sequence:

```text
brain_get_task(task_id)
brain_get_timeline(task_id)
brain_get_stream_knowledge(stream_id)
brain_record_event(task_id, changes, note)
```

Every mutation must append an event.

### After Meaningful Work

If the work changes what future agents should know, propose a knowledge update:

```text
brain_propose_stream_knowledge_update(
  stream_id,
  patch_md,
  reason,
  source_task_id?,
  source_proposal_id?,
  author_agent_key?
)
```

Do not silently overwrite canonical knowledge. Admin approval is required:

```text
brain_approve_stream_knowledge_update(update_id)
brain_reject_stream_knowledge_update(update_id)
```

## 4. Important Tools

### Context And Read Tools

```text
brain_context(query, depth?)
brain_search(query)
brain_get_today(date?)
brain_get_week(date?)
brain_get_project(project_id)
brain_get_task(task_id)
brain_get_timeline(task_id)
brain_get_goals(scope?)
brain_get_stream_knowledge(stream_id)
brain_search_stream_knowledge(query, stream_id?)
```

### Task Tools

```text
brain_capture(raw_message)
brain_record_event(task_id, changes, note)
brain_delete_task(task_id)
```

Use `brain_record_event` for:

- status changes
- priority changes
- due date/time changes
- effort changes
- assignee changes
- progress notes
- blocker notes

### Goal Tools

```text
brain_get_goals(scope?)
brain_update_goal(goal_id, changes, note)
brain_delete_goal(goal_id, note)
brain_get_plan(goal_id)
brain_update_plan(goal_id, content, note)
```

Always retrieve existing goals before creating or suggesting new goal work, to
avoid duplicates.

### Workspace Tools

```text
workspace_create_proposal(...)
workspace_get_proposals(status?)
workspace_get_proposal(proposal_id)
workspace_add_comment(proposal_id, body, author_agent_key?)
workspace_update_proposal(proposal_id, changes, note)
workspace_request_revision(proposal_id, note)
workspace_approve_proposal(proposal_id, note)
workspace_convert_items_to_tasks(proposal_id, item_ids)
workspace_reject_proposal(proposal_id, note)
```

Use Workspace for serious plans, multi-step execution briefs, research output,
and agent-generated product/client work.

### Agent Tools

```text
brain_get_agents()
brain_get_agent(agent_key)
brain_get_agent_tasks(agent_key, status?)
brain_assign_task(task_id, agent_key, note)
brain_agent_start_task(task_id, agent_key, note)
brain_agent_update_task(task_id, agent_key, note, changes?, status?)
brain_agent_complete_task(task_id, agent_key, summary, artifacts?)
brain_agent_block_task(task_id, agent_key, reason)
brain_agent_checkin(agent_key, status, note?)
```

Use these when TripzOS agents are treated as visible teammates.

## 5. Stream Knowledge Rules

Stream Knowledge is the canonical human-readable memory for each stream.

Current work streams:

```text
Tech
Growth
Product
Marketing
Sales
Operator Success
Finance
```

Each document should keep these sections:

```md
## Current Objective
## Active Projects
## Known Constraints
## Recent Decisions
## Current Risks / Blockers
## Completed Meaningful Work
## Metrics / Signals
## Agent Instructions
## Open Questions
```

Agents should use Stream Knowledge to avoid:

- recreating old ideas
- missing previous decisions
- proposing work against current constraints
- skipping project history
- making tasks without stream/project scope

## 6. Safe Execution Patterns

### Pattern A: Research Agent Submits A Plan

```text
1. brain_get_stream_knowledge(stream_id)
2. brain_context("current work for <stream/project>")
3. workspace_create_proposal(...)
4. workspace_add_comment(...) if more explanation is needed
5. Stop. Admin reviews and converts tasks.
```

### Pattern B: Execution Agent Works On Assigned Task

```text
1. brain_get_task(task_id)
2. brain_get_timeline(task_id)
3. brain_get_stream_knowledge(stream_id)
4. brain_agent_start_task(task_id, agent_key)
5. Do work outside TripzOS.
6. brain_agent_update_task(...) for progress.
7. brain_agent_complete_task(...) or brain_agent_block_task(...)
8. brain_propose_stream_knowledge_update(...) if the work changes future context.
```

### Pattern C: Admin Asks A Rough Question

```text
1. brain_context(query)
2. brain_get_stream_knowledge(stream_id) if stream-related
3. Answer with sources and confidence.
4. If action is needed, create a proposal or draft rather than silently mutating.
```

## 7. Guardrails

Do:

- include source ids in proposals and comments
- prefer `stream_id` and `project_id` over plain names when possible
- keep large work approval-based
- write concise progress notes
- update Stream Knowledge after meaningful work
- use Workspace for plans and Work/People for execution

Do not:

- create duplicate goals without checking existing goals
- create many tasks from a large plan without approval
- overwrite Stream Knowledge directly from an agent
- mark tasks complete without evidence or a summary
- ignore task timelines
- use personal data for team-visible work

## 8. Useful Live IDs

These ids are stable in the current Supabase project.

```text
Tech:              43fc8fb7-3c40-4330-9f4d-60cfb2356fde
Growth:            a3a269bb-36e4-497b-8097-81dad4635d03
Product:           78e08035-770f-4d44-9d13-7e8c02c8544c
Marketing:         1915acac-2c3f-41fe-bc29-da477a590133
Sales:             0a64e16e-5b7d-4320-ac2c-1fd724fe0c8c
Operator Success:  2350d421-9a9f-4850-830a-529cd12a9486
Finance:           058585e5-b2be-4be7-9ca7-967cdf3ff16f
```

Project ids should be retrieved dynamically through `brain_context`,
`brain_get_project`, or Supabase-backed context before use.

## 9. Verification Checklist

After connecting a new AI client:

```text
1. tools/list returns TripzOS tools.
2. brain_get_stream_knowledge works for Tech.
3. brain_search_stream_knowledge finds Finance for "billing".
4. workspace_get_proposals returns current proposals.
5. brain_get_today returns tasks without auth errors.
6. A test comment/proposal can be created and read back.
```

Before considering an agent production-ready:

```text
1. It reads Stream Knowledge before stream work.
2. It creates Workspace proposals for larger work.
3. It updates existing tasks with task events.
4. It proposes Stream Knowledge updates after meaningful completion.
5. It does not mutate canonical knowledge without approval.
```
