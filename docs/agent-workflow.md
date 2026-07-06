# Agent Workflow Direction

TripzOS should treat AI agents like visible teammates, not invisible automation.

## V1 Behavior

- A user can report an issue in TripzOS Brain:
  - "Goal submit is failing."
  - "The Work page is empty for Arya."
  - "Install button is not showing on mobile."
- Brain creates a reviewable work task draft tagged:
  - `tripzos-issue`
  - `agent-candidate`
- The draft should include:
  - symptom
  - affected screen
  - reproduction steps
  - expected behavior
  - actual behavior
  - suggested owner/agent if known

The user still confirms the task before it is saved.

## Future Agent Model

Add agents as a first-class kind of worker:

```text
agent_profiles
  id
  name
  domain: engineering | finance | growth | operations
  status: active | paused
  capabilities
  mcp_endpoint
  last_seen_at
```

Then tasks can be assigned to either a person or an agent:

```text
tasks
  assignee_type: person | agent
  assignee_id
```

## Progress Tracking

Agents should write progress like people:

- task comments
- status changes
- blocker notes
- PR / commit links
- evidence links
- next action

Every agent update should append a task event, so stream/project timelines stay accurate.

## Suggested First Agents

- Main OpenClaw Agent: TripzOS bugs, code fixes, deployments.
- Finance Agent: billing follow-ups, MRR tracking, cashflow tasks.
- Growth Agent: SEO/content backlog, campaign prep, reporting.

Keep all autonomous mutations approval-based until agent behavior is boringly reliable.
