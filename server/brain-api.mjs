import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { createUIMessageStream, pipeUIMessageStreamToResponse } from "ai";

const port = Number(process.env.BRAIN_PORT || 8787);
const host = process.env.BRAIN_HOST || "127.0.0.1";
const BRAIN_TOKEN = process.env.BRAIN_TOKEN || "";
const BRAIN_ALLOWED_ORIGIN = process.env.BRAIN_ALLOWED_ORIGIN || "http://localhost:4173";
const BRAIN_ALLOWED_ORIGINS = new Set(BRAIN_ALLOWED_ORIGIN.split(",").map((origin) => origin.trim()).filter(Boolean));
const MAX_BODY_BYTES = Number(process.env.BRAIN_MAX_BODY_BYTES || 1_048_576);
const now = () => new Date().toISOString();

if (!["127.0.0.1", "::1", "localhost"].includes(host) && !BRAIN_TOKEN) {
  throw new Error("BRAIN_TOKEN is required when BRAIN_HOST is reachable beyond localhost.");
}

// Replace this in-memory repository with the Supabase queries documented in
// supabase/schema.sql. The HTTP and MCP contracts stay the same.
const store = {
  projects: [
    {
      id: "trip-mini",
      name: "Trip Mini",
      stream: "tech",
      objective: "Launch a reliable lightweight travel-planning beta.",
      current_focus: "Validate failed-payment recovery before adding new beta scope.",
      health: "on_track",
      updated_at: now(),
    },
  ],
  goals: [
    { id: "goal-trip-mini-beta", title: "Launch Trip Mini beta", scope: "work", progress: 68, target_date: "2026-06-21" },
    { id: "goal-train-weekly", title: "Train 4x per week", scope: "personal", progress: 75, target_date: "2026-06-07" },
  ],
  reviews: [
    { id: "review-2026-W22", period: "2026-W22", kind: "weekly", summary: "Strong Trip Mini progress with one marketing bottleneck." },
  ],
  tasks: [
    {
      id: "task-trip-mini-recovery",
      title: "Finalize failed-payment recovery flow",
      area: "work",
      stream: "tech",
      project: "trip-mini",
      status: "in_progress",
      priority: "high",
      owner_id: "owner",
      due_date: "2026-06-01",
      flexibility: "flexible",
      created_at: now(),
      updated_at: now(),
    },
  ],
  events: [
    {
      id: randomUUID(),
      task_id: "task-trip-mini-recovery",
      event_type: "created",
      note: "Payment confirmation shipped on 2026-05-14. Recovery validation remains open.",
      source_channel: "import",
      created_at: now(),
    },
  ],
  proposals: [],
};

function send(res, status, body) {
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "access-control-allow-origin": responseOrigin(res),
    "access-control-allow-methods": "GET,POST,PATCH,OPTIONS",
    "access-control-allow-headers": "content-type,authorization,mcp-protocol-version",
    vary: "Origin",
  });
  res.end(JSON.stringify(body, null, 2));
}

function sendEmpty(res, status) {
  res.writeHead(status, {
    "access-control-allow-origin": responseOrigin(res),
    "access-control-allow-methods": "GET,POST,PATCH,OPTIONS",
    "access-control-allow-headers": "content-type,authorization,mcp-protocol-version",
    vary: "Origin",
  });
  res.end();
}

function corsHeaders(res) {
  return {
    "access-control-allow-origin": responseOrigin(res),
    "access-control-allow-methods": "GET,POST,PATCH,OPTIONS",
    "access-control-allow-headers": "content-type,authorization,mcp-protocol-version",
    vary: "Origin",
  };
}

function responseOrigin(res) {
  const origin = res.req?.headers.origin;
  return origin && BRAIN_ALLOWED_ORIGINS.has(origin) ? origin : [...BRAIN_ALLOWED_ORIGINS][0];
}

async function json(req) {
  let body = "";
  for await (const chunk of req) {
    body += chunk;
    if (Buffer.byteLength(body) > MAX_BODY_BYTES) throw new Error("Request body is too large.");
  }
  return body ? JSON.parse(body) : {};
}

function authorized(req) {
  if (!BRAIN_TOKEN) return true;
  const header = req.headers["authorization"] || "";
  return header.replace(/^Bearer\s+/i, "") === BRAIN_TOKEN;
}

function originAllowed(req) {
  const origin = req.headers.origin;
  return !origin || BRAIN_ALLOWED_ORIGINS.has(origin);
}

function taskEvent(taskId, eventType, note, source = "external_api", payload = {}) {
  const event = {
    id: randomUUID(),
    task_id: taskId,
    event_type: eventType,
    note: note || null,
    payload,
    source_channel: source,
    created_at: now(),
  };
  store.events.unshift(event);
  return event;
}

function createTask(input, source = "external_api") {
  const task = {
    id: input.id || randomUUID(),
    title: input.title,
    area: input.area || "work",
    stream: input.stream || "inbox",
    project: input.project || "inbox",
    status: input.status || "todo",
    priority: input.priority || "medium",
    owner_id: input.owner_id || "owner",
    due_date: input.due_date || null,
    flexibility: input.flexibility || "flexible",
    created_at: now(),
    updated_at: now(),
  };
  store.tasks.unshift(task);
  taskEvent(task.id, "created", input.note || "Task created", source, { task });
  return task;
}

function updateTask(id, input, source = "external_api") {
  const index = store.tasks.findIndex((task) => task.id === id);
  if (index < 0) return null;
  const before = store.tasks[index];
  const { note, event_type: eventType, ...changes } = input;
  const task = { ...before, ...changes, id, updated_at: now() };
  store.tasks[index] = task;
  taskEvent(id, eventType || "updated", note || "Task updated", source, { before, after: task });
  return task;
}

function search(query) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return store.tasks
    .map((task) => {
      const text = `${task.title} ${task.area} ${task.stream} ${task.project}`.toLowerCase();
      const matches = words.filter((word) => text.includes(word)).length;
      return { ...task, confidence: Number((matches / Math.max(words.length, 1)).toFixed(2)) };
    })
    .filter((task) => task.confidence > 0)
    .sort((a, b) => b.confidence - a.confidence);
}

function context(query, depth = "brief") {
  const tasks = search(query).slice(0, depth === "deep" ? 20 : depth === "standard" ? 10 : 5);
  return {
    query,
    generated_at: now(),
    depth,
    tasks,
    events: store.events.filter((event) => tasks.some((task) => task.id === event.task_id)).slice(0, 12),
    sources: tasks.map((task) => ({ type: "task", id: task.id, confidence: task.confidence })),
  };
}

function createProposal(input, source = "external_api") {
  const proposal = {
    id: randomUUID(),
    title: input.title || "Adjust schedule",
    reason: input.reason || "Schedule adjustment requested",
    changes: input.changes || [],
    task_ids: input.task_ids || [],
    status: "pending",
    source_channel: source,
    created_at: now(),
  };
  store.proposals.unshift(proposal);
  return proposal;
}

function capture(rawMessage, source = "external_api") {
  const text = rawMessage.trim();
  const lower = text.toLowerCase();
  const related = search(text);
  if (lower.includes("payment") && lower.includes("trip") && related.length) {
    return {
      action: "duplicate_warning",
      message: "Related Trip Mini payment work already exists. Add a note or reopen the existing task instead of creating a duplicate.",
      related_tasks: related,
    };
  }
  if ((lower.includes("gym") || lower.includes("workout")) && (lower.includes("postpone") || lower.includes("tomorrow"))) {
    const proposal = createProposal({
      title: "Adjust this week's training plan",
      reason: text,
      changes: ["Preserve a recovery day", "Move the workout to the next valid slot", "Review downstream training load"],
    }, source);
    return { action: "proposal_created", proposal };
  }
  return {
    action: "task_created",
    task: createTask({ title: text.replace(/^(add|create|task:?)\s+/i, "") }, source),
  };
}

const objectSchema = (properties, required = []) => ({ type: "object", properties, required });
const string = (description) => ({ type: "string", description });
const toolDefinitions = [
  ["brain_context", "Retrieve compact, source-linked context before planning or mutation.", objectSchema({ query: string("Natural-language question or update"), depth: { type: "string", enum: ["brief", "standard", "deep"] } }, ["query"])],
  ["brain_search", "Search tasks and indexed records.", objectSchema({ query: string("Search query") }, ["query"])],
  ["brain_get_project", "Get a project summary and its related tasks.", objectSchema({ project_id: string("Project id") }, ["project_id"])],
  ["brain_get_task", "Get a task and its append-only event timeline.", objectSchema({ task_id: string("Task id") }, ["task_id"])],
  ["brain_get_timeline", "Get the audited task timeline.", objectSchema({ task_id: string("Task id") }, ["task_id"])],
  ["brain_get_goals", "List goals, optionally filtered by scope.", objectSchema({ scope: string("Optional work or personal scope") })],
  ["brain_get_today", "Get open tasks for a date.", objectSchema({ date: string("ISO date") })],
  ["brain_get_week", "Get tasks, goals, and proposals for weekly planning.", objectSchema({ date: string("ISO date within the requested week") })],
  ["brain_capture", "Capture a rough natural-language update, task, or reschedule request.", objectSchema({ raw_message: string("Natural-language capture") }, ["raw_message"])],
  ["brain_record_event", "Update a task and append an audited event.", objectSchema({ task_id: string("Task id"), changes: { type: "object" }, note: string("Reason or progress note") }, ["task_id", "changes"])],
  ["brain_propose_reschedule", "Create an approval-required scheduling proposal.", objectSchema({ reason: string("Why the plan should change"), changes: { type: "array", items: { type: "string" } } }, ["reason", "changes"])],
  ["brain_approve_proposal", "Approve or reject a pending proposal.", objectSchema({ proposal_id: string("Proposal id"), decision: { type: "string", enum: ["approved", "rejected"] } }, ["proposal_id", "decision"])],
  ["brain_prepare_weekly_review", "Summarize the current planning week.", objectSchema({ date: string("ISO date within the requested week") })],
].map(([name, description, inputSchema]) => ({ name, description, inputSchema }));

const resources = [
  ...store.projects.map((project) => ({ uri: `brain://projects/${project.id}`, name: project.name, description: "Project summary", mimeType: "application/json" })),
  ...store.goals.map((goal) => ({ uri: `brain://goals/${goal.id}`, name: goal.title, description: "Goal progress", mimeType: "application/json" })),
  ...store.reviews.map((review) => ({ uri: `brain://reviews/${review.period}`, name: review.period, description: "Planning review", mimeType: "application/json" })),
  { uri: "brain://personal/preferences", name: "Personal preferences", description: "Planning defaults", mimeType: "application/json" },
];

function readResource(uri) {
  if (uri === "brain://personal/preferences") return { timezone: "Asia/Kolkata", scheduling_policy: "suggest_then_approve", daily_briefing: true, weekly_review: true };
  const [, collection, id] = uri.match(/^brain:\/\/([^/]+)\/(.+)$/) || [];
  const rows = collection === "projects" ? store.projects : collection === "goals" ? store.goals : collection === "reviews" ? store.reviews : [];
  return rows.find((item) => item.id === id || item.period === id) || null;
}

function callTool(name, args = {}) {
  if (name === "brain_context") return context(args.query || "", args.depth);
  if (name === "brain_search") return search(args.query || "");
  if (name === "brain_get_project") return {
    project: store.projects.find((project) => project.id === args.project_id) || null,
    tasks: store.tasks.filter((task) => task.project === args.project_id),
  };
  if (name === "brain_get_task") return {
    task: store.tasks.find((task) => task.id === args.task_id) || null,
    events: store.events.filter((event) => event.task_id === args.task_id),
  };
  if (name === "brain_get_timeline") return store.events.filter((event) => event.task_id === args.task_id);
  if (name === "brain_get_goals") return store.goals.filter((goal) => !args.scope || goal.scope === args.scope);
  if (name === "brain_get_today") return store.tasks.filter((task) => !args.date || task.due_date === args.date);
  if (name === "brain_get_week") return { date: args.date || null, tasks: store.tasks, goals: store.goals, proposals: store.proposals };
  if (name === "brain_capture") return capture(args.raw_message || "", "mcp");
  if (name === "brain_record_event") return updateTask(args.task_id, { ...(args.changes || {}), note: args.note }, "mcp");
  if (name === "brain_propose_reschedule") return createProposal(args, "mcp");
  if (name === "brain_approve_proposal") {
    const proposal = store.proposals.find((item) => item.id === args.proposal_id);
    if (!proposal) return null;
    proposal.status = args.decision;
    proposal.decided_at = now();
    return proposal;
  }
  if (name === "brain_prepare_weekly_review") return {
    date: args.date || null,
    open_tasks: store.tasks.filter((task) => task.status !== "done"),
    completed_tasks: store.tasks.filter((task) => task.status === "done"),
    goals: store.goals,
    pending_proposals: store.proposals.filter((proposal) => proposal.status === "pending"),
  };
  throw new Error(`Unknown MCP tool: ${name}`);
}

// ---------------------------------------------------------------------------
// Orbit Brain AI (Phase 6C) — Claude tool-use for structured drafts.
// The Anthropic key lives here (server-side); the PWA passes context, Claude
// returns drafts, the PWA commits them with the owner's Supabase session.
// AI is optional: without ANTHROPIC_API_KEY (or the SDK) the heuristic endpoints
// above keep working and the AI routes answer 503 so the PWA shows its offline UI.
// ---------------------------------------------------------------------------
const CHAT_MODEL = process.env.BRAIN_MODEL || "claude-sonnet-4-6";
const BRIEF_MODEL = process.env.BRAIN_BRIEF_MODEL || "claude-haiku-4-5-20251001";
const OPENCLAW_GATEWAY_URL = (process.env.OPENCLAW_GATEWAY_URL || "").replace(/\/$/, "");
const OPENCLAW_GATEWAY_TOKEN = process.env.OPENCLAW_GATEWAY_TOKEN || "";
const OPENCLAW_MODEL = process.env.OPENCLAW_MODEL || "openclaw/default";
const OPENCLAW_BACKEND_MODEL = process.env.OPENCLAW_BACKEND_MODEL || "";
const OPENCLAW_MESSAGE_CHANNEL = process.env.OPENCLAW_MESSAGE_CHANNEL || "orbit-brain";
const AI_PROVIDER = OPENCLAW_GATEWAY_URL && OPENCLAW_GATEWAY_TOKEN
  ? "openclaw-gateway"
  : process.env.ANTHROPIC_API_KEY
    ? "anthropic"
    : "none";

let anthropicClient = null;
let anthropicTried = false;
async function getAnthropic() {
  if (anthropicClient) return anthropicClient;
  if (anthropicTried) return null;
  anthropicTried = true;
  if (!process.env.ANTHROPIC_API_KEY) {
    console.warn("ANTHROPIC_API_KEY not set — Brain AI endpoints are disabled.");
    return null;
  }
  try {
    const { default: Anthropic } = await import("@anthropic-ai/sdk");
    anthropicClient = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
    console.log(`Brain AI ready (chat=${CHAT_MODEL}, brief=${BRIEF_MODEL}).`);
    return anthropicClient;
  } catch (error) {
    console.error("Failed to load @anthropic-ai/sdk — run `npm i @anthropic-ai/sdk`:", error.message);
    return null;
  }
}

class AiUnavailableError extends Error {}

const EPHEMERAL = { type: "ephemeral" };

// --- structured-output tool schemas -----------------------------------------
// Nullable fields use anyOf (not `type: [...]`) — the Anthropic tool input_schema
// validator accepts a single `type` string or anyOf, not JSON-Schema type arrays.
const nullableString = { anyOf: [{ type: "string" }, { type: "null" }] };
const nullableNumber = { anyOf: [{ type: "number" }, { type: "null" }] };

const TASK_DRAFT_SCHEMA = {
  type: "object",
  properties: {
    title: { type: "string", description: "Concise imperative task title" },
    description: { type: "string", description: "1–3 sentences: what the task involves and what 'done' looks like" },
    area: { type: "string", enum: ["Work", "Personal"] },
    streamId: { ...nullableString, description: "Stream id from CONTEXT.streams, else null" },
    projectId: { ...nullableString, description: "Project id from CONTEXT.projects, else null" },
    goalId: { ...nullableString, description: "Goal id from CONTEXT.goals, else null" },
    priority: { type: "string", enum: ["High", "Medium", "Low"] },
    due: { type: "string", enum: ["today", "tomorrow", "backlog"] },
    dueAt: { ...nullableString, description: "ISO timestamp when a specific time is stated, else null" },
    effortMinutes: { ...nullableNumber, description: "Estimated minutes, else null" },
    tags: { type: "array", items: { type: "string" } },
  },
  required: ["title", "area", "priority", "due"],
};

const WORKOUT_DRAFT_SCHEMA = {
  type: "object",
  properties: {
    date: { ...nullableString, description: "ISO date YYYY-MM-DD; null means today" },
    category: { ...nullableString, description: "Session label, e.g. Push, Pull, Legs" },
    notes: nullableString,
    entries: {
      type: "array",
      items: {
        type: "object",
        properties: {
          exerciseName: { type: "string" },
          muscleGroup: { ...nullableString, description: "e.g. Chest, Back, Legs, Shoulders" },
          sets: {
            type: "array",
            items: {
              type: "object",
              properties: {
                weightKg: { type: "number" },
                reps: { type: "number" },
                rpe: nullableNumber,
              },
              required: ["weightKg", "reps"],
            },
          },
        },
        required: ["exerciseName", "sets"],
      },
    },
  },
  required: ["entries"],
};

const RESCHEDULE_DRAFT_SCHEMA = {
  type: "object",
  properties: {
    title: { type: "string" },
    reason: { type: "string" },
    changes: { type: "array", items: { type: "string" } },
  },
  required: ["title", "reason", "changes"],
};

const TASK_UPDATE_DRAFT_SCHEMA = {
  type: "object",
  properties: {
    taskId: { type: "string" },
    taskTitle: { type: "string" },
    action: { type: "string", enum: ["add_note", "complete", "block", "skip", "reschedule"] },
    dueAt: nullableString,
    note: nullableString,
    rationale: nullableString,
  },
  required: ["taskId", "taskTitle", "action"],
};

const ORBIT_RESPOND_TOOL = {
  name: "orbit_respond",
  description:
    "Reply to the owner and optionally attach structured drafts (tasks, existing task updates, workouts, reschedules) for them to review and commit.",
  input_schema: {
    type: "object",
    properties: {
      reply: { type: "string", description: "Short, friendly conversational reply shown to the owner" },
      task_drafts: { type: "array", items: TASK_DRAFT_SCHEMA },
      task_update_drafts: { type: "array", items: TASK_UPDATE_DRAFT_SCHEMA },
      workout_drafts: { type: "array", items: WORKOUT_DRAFT_SCHEMA },
      reschedule_drafts: { type: "array", items: RESCHEDULE_DRAFT_SCHEMA },
    },
    required: ["reply"],
  },
};

const ORBIT_REVIEW_TOOL = {
  name: "orbit_review",
  description: "Return a weekly review summary and concrete recommendations.",
  input_schema: {
    type: "object",
    properties: {
      summary: { type: "string", description: "2–4 sentence narrative of the week" },
      recommendations: { type: "array", items: { type: "string" }, description: "2–4 concrete next-week actions" },
    },
    required: ["summary", "recommendations"],
  },
};

const ORBIT_RESCHEDULE_TOOL = {
  name: "orbit_reschedule",
  description: "Return a recovery-aware reschedule proposal for one task.",
  input_schema: RESCHEDULE_DRAFT_SCHEMA,
};

// --- system prompts (static halves are prompt-cached) ------------------------
const CHAT_SYSTEM = `You are Orbit, a focused productivity assistant for a single owner who runs a company and also tracks personal goals including gym training. You turn natural conversation into reviewable drafts — you never save anything yourself.

Rules:
- ALWAYS answer by calling the orbit_respond tool.
- Put a short, friendly message in "reply". Never claim you created, saved, logged, or moved anything — the owner confirms every draft in the app.
- Treat CONTEXT from the Orbit PWA as the current source of truth for tasks, goals, projects, habits, workouts, and people. OpenClaw workspace memory is helpful background, but if it conflicts with CONTEXT, CONTEXT wins.
- When the owner asks about current todos, pending issues, meetings, today's tasks, tomorrow's tasks, overdue work, blockers, or what to do next, answer from CONTEXT.taskSummary, CONTEXT.todayTasks, CONTEXT.tomorrowTasks, and CONTEXT.openTasks. Meetings are currently stored as tasks, so search task titles and descriptions for meeting-like terms. If CONTEXT.sourceStatus.tasksLoaded is false and no task arrays are available, say task context is still loading instead of guessing from memory.
- When the owner wants to update an existing task, prefer task_update_drafts using only task ids present in CONTEXT. Examples: add a note/comment, mark done/complete, mark blocked, skip, or change the scheduled time. For time changes, include dueAt as an ISO timestamp. Never directly claim the update was saved; the owner confirms the update card in the app.
- Before adding a task_draft, compare the request with CONTEXT.recentTasks. If an active or completed task already covers the same work, do NOT add a duplicate draft. Instead, put a source-linked warning in "reply" using the matching task title, status, id when present, and suggest adding a note, reopening, or rescheduling the existing item.
- Add a task_draft only when the owner describes work to do and no recent task already covers it. Write a clear imperative "title" and a 1–3 sentence "description" capturing intent and the definition of done.
- Set "area" to "Work" when it relates to a company stream/project, otherwise "Personal".
- Map streamId / projectId / goalId ONLY to ids that appear in the supplied CONTEXT. If there's no clear match, use null. NEVER invent ids.
- Infer priority (High/Medium/Low), a due bucket (today/tomorrow/backlog) and effortMinutes when implied. Use dueAt (ISO) only when a specific clock time is stated.
- Add a workout_draft when the owner reports training (e.g. "bench 35x8,8,6, incline db 20x10"). Parse each exercise into sets of weightKg × reps; infer muscleGroup; set category (Push/Pull/Legs/…) when clear.
- Add a reschedule_draft when the owner wants to move or postpone something: a clear reason and 1–3 concrete changes.
- Only attach a draft when the owner clearly intends to add/log/move something. For questions or chit-chat, just reply. One draft per distinct item.`;

const BRIEF_SYSTEM = `You are Orbit. Write a brief, energizing daily briefing (2–4 sentences) for the owner from the CONTEXT: what's due today, anything overdue, the top one or two priorities, and one short training/recovery note if relevant. Reference real task titles. Be specific and concrete. No markdown headers, no preamble.`;

const REVIEW_SYSTEM = `You are Orbit. Produce a weekly review from the CONTEXT: what progressed, what stalled, and notable patterns including training consistency and progression. Then give concrete, actionable recommendations for next week. Always call the orbit_review tool.`;

const RESCHEDULE_SYSTEM = `You are Orbit. The owner wants to reschedule a task. Use the task, their reason, and the CONTEXT — including recent workouts for recovery awareness: if a muscle group was trained hard very recently and this is a related training task, protect recovery. Propose a recovery-aware reschedule. "title" like "Reschedule: <task>". "reason" explains the recommendation in one or two sentences. "changes" lists 1–3 concrete steps. Always call the orbit_reschedule tool.`;

function systemWithContext(staticText, context) {
  return [
    { type: "text", text: staticText, cache_control: EPHEMERAL },
    { type: "text", text: `CONTEXT (map names to these ids only):\n${JSON.stringify(context ?? {}, null, 0)}` },
  ];
}

/** Force one named tool and return its validated input object. */
async function runForcedTool({ model, system, messages, tool, maxTokens = 1200 }) {
  if (AI_PROVIDER === "openclaw-gateway") {
    const response = await runOpenClawChat({
      system: jsonSystem(system, tool),
      messages,
      maxTokens,
    });
    const input = parseJsonObject(response.content);
    if (input) return input;
    if (tool.name === "orbit_respond") {
      return {
        reply: typeof response.content === "string" ? response.content : "I need a little more detail before drafting that.",
        task_drafts: [],
        task_update_drafts: [],
        workout_drafts: [],
        reschedule_drafts: [],
      };
    }
    throw new Error("OpenClaw did not return valid structured JSON.");
  }

  const client = await getAnthropic();
  if (!client) throw new AiUnavailableError("AI unavailable");
  const res = await client.messages.create({
    model,
    max_tokens: maxTokens,
    system,
    messages,
    tools: [{ ...tool, cache_control: EPHEMERAL }],
    tool_choice: { type: "tool", name: tool.name },
  });
  const block = res.content.find((b) => b.type === "tool_use" && b.name === tool.name);
  if (!block) throw new Error("Model did not return the expected tool call.");
  return block.input;
}

function jsonSystem(system, tool) {
  return `${systemText(system)}

OpenClaw Gateway response format override:
- Do not call external tools.
- Return only a valid JSON object with no markdown fences, no prose, and no extra keys.
- The JSON object must be the input that would have been passed to "${tool.name}".
- Required JSON schema:
${JSON.stringify(tool.input_schema)}`;
}

function parseJsonObject(text) {
  if (typeof text !== "string") return null;
  const trimmed = text.trim();
  const raw = trimmed.startsWith("{") ? trimmed : trimmed.slice(trimmed.indexOf("{"), trimmed.lastIndexOf("}") + 1);
  if (!raw || raw[0] !== "{") return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** Plain-text completion (used for the daily brief). */
async function runText({ model, system, messages, maxTokens = 600 }) {
  if (AI_PROVIDER === "openclaw-gateway") {
    const response = await runOpenClawChat({ system, messages, maxTokens });
    return typeof response.content === "string" ? response.content.trim() : "";
  }

  const client = await getAnthropic();
  if (!client) throw new AiUnavailableError("AI unavailable");
  const res = await client.messages.create({ model, max_tokens: maxTokens, system, messages });
  return res.content
    .filter((b) => b.type === "text")
    .map((b) => b.text)
    .join("\n")
    .trim();
}

function systemText(system) {
  if (typeof system === "string") return system;
  if (!Array.isArray(system)) return "";
  return system.map((block) => block.text || "").join("\n\n");
}

async function runOpenClawChat({ system, messages, tools, toolChoice, maxTokens }) {
  if (!OPENCLAW_GATEWAY_URL || !OPENCLAW_GATEWAY_TOKEN) {
    throw new AiUnavailableError("OpenClaw Gateway unavailable");
  }
  const headers = {
    authorization: `Bearer ${OPENCLAW_GATEWAY_TOKEN}`,
    "content-type": "application/json",
    "x-openclaw-message-channel": OPENCLAW_MESSAGE_CHANNEL,
  };
  if (OPENCLAW_BACKEND_MODEL) headers["x-openclaw-model"] = OPENCLAW_BACKEND_MODEL;

  let response;
  try {
    response = await fetch(`${OPENCLAW_GATEWAY_URL}/v1/chat/completions`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model: OPENCLAW_MODEL,
        messages: [{ role: "system", content: systemText(system) }, ...messages],
        max_completion_tokens: maxTokens,
        ...(tools?.length
          ? {
              tools: tools.map((tool) => ({
                type: "function",
                function: {
                  name: tool.name,
                  description: tool.description,
                  parameters: tool.input_schema,
                },
              })),
              tool_choice: toolChoice || "auto",
            }
          : {}),
      }),
    });
  } catch {
    throw new AiUnavailableError("Cannot reach the OpenClaw Gateway.");
  }

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.error?.message || payload.error || `OpenClaw Gateway request failed (${response.status}).`);
  }
  const message = payload.choices?.[0]?.message;
  if (!message) throw new Error("OpenClaw Gateway returned no assistant message.");
  return message;
}

/** Normalize PWA chat history into Anthropic message params; cap to recent turns. */
function toAnthropicMessages(rawMessages) {
  const list = Array.isArray(rawMessages) ? rawMessages : [];
  const mapped = list
    .map((m) => ({
      role: m.role === "assistant" || m.role === "brain" ? "assistant" : "user",
      content: typeof m.content === "string" ? m.content : (m.text ?? ""),
    }))
    .filter((m) => m.content.trim().length > 0);
  // Anthropic requires the first message to be from the user.
  while (mapped.length && mapped[0].role !== "user") mapped.shift();
  // ...and strictly alternating roles. Merge any consecutive same-role turns
  // (can happen after a failed turn leaves the history without an assistant reply).
  const alternating = [];
  for (const m of mapped) {
    const prev = alternating[alternating.length - 1];
    if (prev && prev.role === m.role) prev.content += `\n${m.content}`;
    else alternating.push({ ...m });
  }
  return alternating.slice(-20);
}

async function handleAiChat(body) {
  const messages = toAnthropicMessages(body.messages);
  if (messages.length === 0) throw new Error("No message to respond to.");
  const latestMessage = messages[messages.length - 1]?.content || "";
  const taskStatusAnswer = answerTaskStatusQuestion(latestMessage, body.context);
  if (taskStatusAnswer) return taskStatusAnswer;
  const taskUpdateDraft = inferTaskUpdateDraft(latestMessage, body.context);
  if (taskUpdateDraft) {
    return {
      reply: `I found "${taskUpdateDraft.taskTitle}" and prepared an update for you to confirm.`,
      drafts: { tasks: [], taskUpdates: [taskUpdateDraft], workouts: [], reschedules: [] },
    };
  }
  const duplicate = findRecentDuplicate(latestMessage, body.context);
  if (duplicate) {
    const status = duplicate.status ? `, status: ${duplicate.status}` : "";
    const id = duplicate.id ? `, id: ${duplicate.id}` : "";
    return {
      reply:
        `This looks already covered by "${duplicate.title}"${id}${status}. ` +
        "I won't add a duplicate draft. Add a note, reopen it, or reschedule the existing item if something changed.",
      drafts: { tasks: [], taskUpdates: [], workouts: [], reschedules: [] },
    };
  }
  const input = await runForcedTool({
    model: CHAT_MODEL,
    system: systemWithContext(CHAT_SYSTEM, body.context),
    messages,
    tool: ORBIT_RESPOND_TOOL,
  });
  const fallbackTask = fallbackTaskDraft(latestMessage, body.context);
  const taskDrafts = input.task_drafts ?? [];
  const taskUpdateDrafts = input.task_update_drafts ?? [];
  const workoutDrafts = input.workout_drafts ?? [];
  const rescheduleDrafts = input.reschedule_drafts ?? [];
  const drafts = {
    tasks: taskDrafts.length || !fallbackTask ? taskDrafts : [fallbackTask],
    taskUpdates: taskUpdateDrafts,
    workouts: workoutDrafts,
    reschedules: rescheduleDrafts,
  };
  return {
    reply: safeDraftReply(input.reply || "", drafts, !!fallbackTask),
    drafts,
  };
}

function fallbackTaskDraft(message, context) {
  const lower = String(message || "").toLowerCase();
  if (!/\b(add|create|capture|new|remind)\b/.test(lower) || !/\b(task|todo|remind|buy|call|review|update|fix|write|send)\b/.test(lower)) {
    return null;
  }
  if (/\b(workout|gym|bench|squat|deadlift|curl|press)\b/.test(lower)) return null;
  if (/\b(postpone|move|reschedule|skip|blocked)\b/.test(lower)) return null;

  const priority = lower.includes("high priority")
    ? "High"
    : lower.includes("low priority")
      ? "Low"
      : "Medium";
  const area = lower.includes("personal") ? "Personal" : lower.includes("work") ? "Work" : "Personal";
  const due = lower.includes("tomorrow") ? "tomorrow" : lower.includes("today") ? "today" : "backlog";
  let title = String(message || "")
    .replace(/^(please\s+)?(add|create|capture)\s+(a|an|one)?\s*/i, "")
    .replace(/\b(low|medium|high)\s+priority\b/gi, "")
    .replace(/\b(personal|work)\s+task\b/gi, "")
    .replace(/\b(task|todo)\b/gi, "")
    .replace(/\b(today|tomorrow)\b/gi, "")
    .replace(/\s+/g, " ")
    .replace(/[.?!]\s*$/, "")
    .trim()
    .replace(/^to\s+/i, "");
  if (!title) title = "Review captured task";
  title = title.charAt(0).toUpperCase() + title.slice(1);

  return {
    title,
    description: `Captured from: "${message}"`,
    area,
    streamId: area === "Work" ? context?.streams?.[0]?.id ?? null : null,
    projectId: null,
    goalId: null,
    priority,
    due,
    dueAt: null,
    effortMinutes: null,
    tags: [],
  };
}

function inferTaskUpdateDraft(message, context) {
  const lower = String(message || "").toLowerCase();
  const wantsUpdate =
    /\b(add|append|note|comment|update|progress|mark|complete|completed|done|finish|finished|block|blocked|stuck|skip|skipped|change|move|reschedule|postpone|prepone|time)\b/.test(lower) &&
    !/\b(create|capture|new task|new todo)\b/.test(lower);
  if (!wantsUpdate) return null;

  const task = findReferencedTask(message, context);
  if (!task?.id) return null;

  const dueAt = inferRescheduledDueAt(message, task, context);
  const action = /\b(skip|skipped)\b/.test(lower)
    ? "skip"
    : /\b(block|blocked|stuck)\b/.test(lower)
      ? "block"
      : /\b(complete|completed|done|finish|finished)\b/.test(lower)
        ? "complete"
        : dueAt
          ? "reschedule"
        : "add_note";
  const note = extractUpdateNote(message, task);
  return {
    taskId: task.id,
    taskTitle: task.title || "Selected task",
    action,
    dueAt: dueAt ?? null,
    note,
    rationale: action === "reschedule" ? "Schedule change" : action === "add_note" ? "Append to timeline" : "Status update",
  };
}

function inferRescheduledDueAt(message, task, context) {
  const lower = String(message || "").toLowerCase();
  if (!/\b(change|move|reschedule|postpone|prepone|time|shift)\b/.test(lower)) return null;
  const targetTime = parseTargetTime(message);
  if (!targetTime) return null;

  const offsetMinutes = Number.isFinite(context?.timezoneOffsetMinutes)
    ? Number(context.timezoneOffsetMinutes)
    : new Date().getTimezoneOffset();
  const base = task?.dueAt ? new Date(task.dueAt) : localDateTimeToUtc(context?.today || new Date().toISOString().slice(0, 10), 17, 0, offsetMinutes);
  if (Number.isNaN(base.getTime())) return null;
  const localBase = utcToOffsetParts(base, offsetMinutes);
  if (/\btomorrow\b/.test(lower)) {
    const tomorrow = new Date(Date.UTC(localBase.year, localBase.month, localBase.day + 1));
    localBase.year = tomorrow.getUTCFullYear();
    localBase.month = tomorrow.getUTCMonth();
    localBase.day = tomorrow.getUTCDate();
  }
  if (/\btoday\b/.test(lower)) {
    const [year, month, day] = String(context?.today || "").split("-").map(Number);
    if (year && month && day) Object.assign(localBase, { year, month: month - 1, day });
  }
  return localPartsToUtc(localBase.year, localBase.month, localBase.day, targetTime.hour, targetTime.minute, offsetMinutes).toISOString();
}

function utcToOffsetParts(date, offsetMinutes) {
  const local = new Date(date.getTime() - offsetMinutes * 60_000);
  return {
    year: local.getUTCFullYear(),
    month: local.getUTCMonth(),
    day: local.getUTCDate(),
  };
}

function localDateTimeToUtc(localDate, hour, minute, offsetMinutes) {
  const [year, month, day] = String(localDate || "").split("-").map(Number);
  if (!year || !month || !day) return new Date(Number.NaN);
  return localPartsToUtc(year, month - 1, day, hour, minute, offsetMinutes);
}

function localPartsToUtc(year, month, day, hour, minute, offsetMinutes) {
  return new Date(Date.UTC(year, month, day, hour, minute, 0, 0) + offsetMinutes * 60_000);
}

function parseTargetTime(message) {
  const lower = String(message || "").toLowerCase();
  const toTimeMatch = lower.match(/\b(?:to|at|by)\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/);
  const anyAmPmMatch = lower.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/g);
  const raw = toTimeMatch?.[0] || (anyAmPmMatch ? anyAmPmMatch[anyAmPmMatch.length - 1] : "");
  const match = raw.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)/);
  if (!match) return null;
  let hour = Number(match[1]);
  const minute = Number(match[2] || 0);
  const meridian = match[3];
  if (hour < 1 || hour > 12 || minute < 0 || minute > 59) return null;
  if (meridian === "pm" && hour !== 12) hour += 12;
  if (meridian === "am" && hour === 12) hour = 0;
  return { hour, minute };
}

function findReferencedTask(message, context) {
  const tasks = [
    ...(Array.isArray(context?.openTasks) ? context.openTasks : []),
    ...(Array.isArray(context?.recentTasks) ? context.recentTasks : []),
  ];
  const seen = new Set();
  const uniqueTasks = tasks.filter((task) => {
    if (!task?.id || seen.has(task.id)) return false;
    seen.add(task.id);
    return true;
  });
  const messageTokens = tokenizeForDuplicate(message);
  const normalizedMessage = normalizeForDuplicate(message);
  let best = null;

  for (const task of uniqueTasks) {
    const taskText = `${task.title || ""} ${task.description || ""} ${task.project || ""} ${task.stream || ""}`;
    const taskTokens = tokenizeForDuplicate(taskText);
    if (taskTokens.size === 0) continue;
    const title = normalizeForDuplicate(task.title);
    const overlap = [...taskTokens].filter((token) => messageTokens.has(token)).length;
    const score = (title && normalizedMessage.includes(title) ? 8 : 0) + overlap / Math.max(taskTokens.size, 1);
    if (score > 0.25 && (!best || score > best.score)) best = { ...task, score };
  }

  return best;
}

function extractUpdateNote(message, task) {
  let note = String(message || "").trim();
  const title = String(task?.title || "").trim();
  if (title) note = note.replace(new RegExp(escapeRegExp(title), "ig"), "").trim();
  note = note
    .replace(/^(please\s+)?(add|append)\s+(a\s+)?(note|comment)\s+(to|on|for)\s*/i, "")
    .replace(/^(please\s+)?(update|mark|complete|finish|block|skip)\s*/i, "")
    .replace(/^(that|this|it)\s*/i, "")
    .replace(/^[\s:;,-]+/, "")
    .trim();
  return note || `Requested from chat: ${message}`;
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function answerTaskStatusQuestion(message, context) {
  const lower = String(message || "").toLowerCase();
  const mutationWords = /\b(add|create|capture|new|remind|log|postpone|move|reschedule|skip)\b/.test(lower);
  const openTasks = Array.isArray(context?.openTasks) ? context.openTasks : [];
  const todayTasks = Array.isArray(context?.todayTasks) ? context.todayTasks : [];
  const tomorrowTasks = Array.isArray(context?.tomorrowTasks) ? context.tomorrowTasks : openTasks.filter((task) => task.isTomorrow);
  const hasTaskPayload = openTasks.length > 0 || todayTasks.length > 0 || tomorrowTasks.length > 0;
  const asksMeetingState =
    /\b(meeting|meetings|meet|call|calls|appointment|appointments|agenda|calendar)\b/.test(lower) && !mutationWords;
  const asksTaskState =
    /\b(what|which|show|list|tell|how many|anything|any|todo|to-do|task|tasks|plan|today|tomorrow|overdue|blocked|next|pending|issue|issues)\b/.test(lower) &&
    /\b(todo|to-do|task|tasks|plan|today|tomorrow|overdue|blocked|due|next|open|pending|issue|issues)\b/.test(lower) &&
    !mutationWords;
  if (!asksTaskState && !asksMeetingState) return null;

  if (context?.sourceStatus && context.sourceStatus.tasksLoaded === false && !hasTaskPayload) {
    return {
      reply: "I do not have the current Orbit task context loaded yet. Wait a moment for Supabase to sync, then ask again.",
      drafts: { tasks: [], taskUpdates: [], workouts: [], reschedules: [] },
    };
  }

  const summary = context?.taskSummary ?? {};
  const wantsToday = /\b(today|due now|due today)\b/.test(lower);
  const wantsTomorrow = /\b(tomorrow|next day)\b/.test(lower);
  const wantsBlocked = /\b(blocked|blocker|stuck)\b/.test(lower);
  const wantsOverdue = /\b(overdue|late|missed)\b/.test(lower);
  const wantsAllCurrent = /\b(current|todo|to-do|tasks|plan|open|all|next)\b/.test(lower);
  let sourceTasks = wantsToday
    ? todayTasks
    : wantsTomorrow
      ? tomorrowTasks
    : wantsOverdue
      ? openTasks.filter((task) => task.isOverdue)
      : wantsBlocked && !wantsAllCurrent
      ? openTasks.filter((task) => task.status === "blocked")
      : openTasks;
  if (asksMeetingState) sourceTasks = sourceTasks.filter(isMeetingLikeTask);
  const tasks = Array.isArray(sourceTasks) ? sourceTasks : [];
  const label = asksMeetingState
    ? wantsToday
      ? "meetings today"
      : wantsTomorrow
        ? "meetings tomorrow"
        : "meeting tasks"
    : wantsToday
      ? "due today"
      : wantsTomorrow
        ? "due tomorrow"
        : wantsOverdue
          ? "overdue"
          : wantsBlocked && !wantsAllCurrent
            ? "blocked"
            : "open";

  if (tasks.length === 0) {
    return {
      reply:
        `From Orbit's current task context: you have ${summary.open ?? 0} open tasks, ` +
        `${summary.dueToday ?? 0} due today, ${summary.overdue ?? 0} overdue, and ${summary.blocked ?? 0} blocked. ` +
        `I do not see any ${label} in the app context right now.`,
      drafts: { tasks: [], taskUpdates: [], workouts: [], reschedules: [] },
    };
  }

  const lines = tasks.slice(0, 8).map((task, index) => {
    const meta = [
      task.status,
      task.priority,
      task.due,
      task.time,
      task.project || task.stream,
      task.description,
      task.blocker ? `blocked: ${task.blocker}` : null,
    ].filter(Boolean);
    return `${index + 1}. ${task.title}${meta.length ? ` (${meta.join(", ")})` : ""}`;
  });
  const more = tasks.length > lines.length ? `\n\nPlus ${tasks.length - lines.length} more ${label} tasks.` : "";

  return {
    reply:
      `From Orbit's current Supabase context: ${summary.open ?? tasks.length} open, ` +
      `${summary.dueToday ?? 0} due today, ${summary.overdue ?? 0} overdue, ${summary.blocked ?? 0} blocked.\n\n` +
      `${label[0].toUpperCase()}${label.slice(1)}:\n${lines.join("\n")}${more}`,
    drafts: { tasks: [], taskUpdates: [], workouts: [], reschedules: [] },
  };
}

function isMeetingLikeTask(task) {
  const text = `${task?.title || ""} ${task?.description || ""} ${task?.tag || ""}`.toLowerCase();
  return /\b(meeting|meet|call|appointment|agenda|sync|standup|review)\b/.test(text);
}

function safeDraftReply(reply, drafts, usedFallback) {
  const hasDrafts =
    drafts.tasks.length > 0 ||
    drafts.taskUpdates.length > 0 ||
    drafts.workouts.length > 0 ||
    drafts.reschedules.length > 0;
  if (usedFallback) return "I prepared a task draft for you to review before saving.";
  if (!hasDrafts) return reply.replace(/\b(done|added|created|saved|logged|moved)\b/gi, "drafted").trim();
  if (/\b(done|added|created|saved|logged|moved)\b/i.test(reply)) {
    return "I prepared a reviewable draft. Confirm it in the app before anything is saved.";
  }
  return reply;
}

function textFromUiMessage(message) {
  if (typeof message?.content === "string") return message.content;
  if (typeof message?.text === "string") return message.text;
  if (!Array.isArray(message?.parts)) return "";
  return message.parts
    .filter((part) => part?.type === "text" && typeof part.text === "string")
    .map((part) => part.text)
    .join("\n");
}

function uiMessagesToChatTurns(messages) {
  return (Array.isArray(messages) ? messages : [])
    .filter((message) => message.role !== "system")
    .map((message) => ({
      role: message.role === "assistant" ? "assistant" : "user",
      content: textFromUiMessage(message),
    }))
    .filter((message) => message.content.trim().length > 0);
}

function textChunks(text) {
  const chunks = String(text || "").match(/.{1,36}(?:\s+|$)/g);
  return chunks && chunks.length ? chunks : [String(text || "")];
}

async function aiSdkRoute(req, res) {
  if (!authorized(req)) return send(res, 401, { error: "Unauthorized" });
  try {
    const body = await json(req);
    const uiMessages = Array.isArray(body.messages) ? body.messages : [];
    const stream = createUIMessageStream({
      originalMessages: uiMessages,
      async execute({ writer }) {
        const result = await handleAiChat({
          messages: uiMessagesToChatTurns(uiMessages),
          context: body.context,
        });
        const textId = randomUUID();
        writer.write({ type: "text-start", id: textId });
        for (const chunk of textChunks(result.reply || "")) {
          writer.write({ type: "text-delta", id: textId, delta: chunk });
        }
        writer.write({ type: "text-end", id: textId });
        writer.write({ type: "data-drafts", id: randomUUID(), data: result.drafts });
      },
      onError(error) {
        if (error instanceof AiUnavailableError) return "AI unavailable. Configure OpenClaw Gateway or ANTHROPIC_API_KEY on the Brain server.";
        return error instanceof Error ? error.message : "AI request failed.";
      },
    });

    return pipeUIMessageStreamToResponse({
      response: res,
      status: 200,
      headers: corsHeaders(res),
      stream,
    });
  } catch (error) {
    if (error instanceof AiUnavailableError) {
      return send(res, 503, { error: "AI unavailable. Configure OpenClaw Gateway or ANTHROPIC_API_KEY on the Brain server.", ai: false });
    }
    console.error("Brain AI SDK error:", error);
    return send(res, 500, { error: error instanceof Error ? error.message : "AI request failed" });
  }
}

const DUPLICATE_STOP_WORDS = new Set([
  "a",
  "add",
  "an",
  "and",
  "at",
  "by",
  "for",
  "high",
  "in",
  "low",
  "medium",
  "priority",
  "task",
  "the",
  "to",
  "tomorrow",
  "today",
  "work",
]);

function tokenizeForDuplicate(value) {
  return new Set(
    String(value || "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .split(/\s+/)
      .filter((token) => token.length > 2 && !DUPLICATE_STOP_WORDS.has(token)),
  );
}

function findRecentDuplicate(message, context) {
  const messageTokens = tokenizeForDuplicate(message);
  if (messageTokens.size < 2) return null;
  const tasks = Array.isArray(context?.recentTasks) ? context.recentTasks : [];
  let best = null;
  const normalizedMessage = normalizeForDuplicate(message);
  for (const task of tasks) {
    const titleTokens = tokenizeForDuplicate(task.title);
    if (titleTokens.size < 2) continue;
    const normalizedTitle = normalizeForDuplicate(task.title);
    const overlap = [...titleTokens].filter((token) => messageTokens.has(token)).length;
    const coverage = overlap / titleTokens.size;
    const precision = overlap / messageTokens.size;
    const exactTitle = normalizedMessage.includes(normalizedTitle);
    if (!exactTitle && coverage < 0.75 && !(coverage >= 0.6 && precision >= 0.45)) continue;
    const statusBoost = ["todo", "progress", "in_progress", "blocked"].includes(String(task.status || "").toLowerCase()) ? 0.25 : 0;
    const score = exactTitle ? 10 + statusBoost : coverage + precision + statusBoost;
    if (!best || score > best.score) best = { ...task, score };
  }
  return best;
}

function normalizeForDuplicate(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

async function handleBrief(body) {
  const summary = await runText({
    model: BRIEF_MODEL,
    system: systemWithContext(BRIEF_SYSTEM, body.context),
    messages: [{ role: "user", content: "Write today's briefing." }],
    maxTokens: 400,
  });
  return { summary };
}

async function handleWeeklyReview(body) {
  const input = await runForcedTool({
    model: BRIEF_MODEL,
    system: systemWithContext(REVIEW_SYSTEM, body.context),
    messages: [{ role: "user", content: "Prepare this week's review." }],
    tool: ORBIT_REVIEW_TOOL,
    maxTokens: 900,
  });
  return { summary: input.summary || "", recommendations: input.recommendations ?? [] };
}

async function handleReschedule(body) {
  const input = await runForcedTool({
    model: CHAT_MODEL,
    system: systemWithContext(RESCHEDULE_SYSTEM, body.context),
    messages: [
      {
        role: "user",
        content: `Task: ${JSON.stringify(body.task ?? {})}\nReason from owner: ${body.reason || "(none given)"}`,
      },
    ],
    tool: ORBIT_RESCHEDULE_TOOL,
    maxTokens: 600,
  });
  return {
    title: input.title || `Reschedule: ${body.task?.title ?? "task"}`,
    reason: input.reason || body.reason || "Schedule adjustment requested.",
    changes: input.changes ?? [],
  };
}

/** Wrap an AI handler with auth + uniform error mapping. */
async function aiRoute(req, res, handler) {
  if (!authorized(req)) return send(res, 401, { error: "Unauthorized" });
  try {
    const body = await json(req);
    return send(res, 200, await handler(body));
  } catch (error) {
    if (error instanceof AiUnavailableError) {
      return send(res, 503, { error: "AI unavailable. Configure OpenClaw Gateway or ANTHROPIC_API_KEY on the Brain server.", ai: false });
    }
    console.error("Brain AI error:", error);
    return send(res, 500, { error: error instanceof Error ? error.message : "AI request failed" });
  }
}

const MCP_PROTOCOL_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26"];

function mcpResponse(id, result) {
  return { jsonrpc: "2.0", id, result };
}

function mcpError(id, code, message) {
  return { jsonrpc: "2.0", id, error: { code, message } };
}

function mcpToolResult(value) {
  const structuredContent = value && typeof value === "object" && !Array.isArray(value) ? value : { value };
  return {
    content: [{ type: "text", text: JSON.stringify(value, null, 2) }],
    structuredContent,
    isError: false,
  };
}

function handleMcp(body) {
  if (body.method === "initialize") {
    const requested = body.params?.protocolVersion;
    const protocolVersion = MCP_PROTOCOL_VERSIONS.includes(requested) ? requested : MCP_PROTOCOL_VERSIONS[0];
    return mcpResponse(body.id, {
      protocolVersion,
      capabilities: { tools: {}, resources: {} },
      serverInfo: { name: "orbit-brain", version: "0.1.0" },
      instructions: "Retrieve context before planning. Use audited mutation tools for task changes.",
    });
  }
  if (body.method === "notifications/initialized") return null;
  if (body.method === "ping") return mcpResponse(body.id, {});
  if (body.method === "tools/list") return mcpResponse(body.id, { tools: toolDefinitions });
  if (body.method === "tools/call") {
    try {
      return mcpResponse(body.id, mcpToolResult(callTool(body.params?.name, body.params?.arguments)));
    } catch (error) {
      return mcpError(body.id, -32602, error instanceof Error ? error.message : "Tool call failed");
    }
  }
  if (body.method === "resources/list") return mcpResponse(body.id, { resources });
  if (body.method === "resources/read") {
    const resource = readResource(body.params?.uri);
    return resource
      ? mcpResponse(body.id, { contents: [{ uri: body.params.uri, mimeType: "application/json", text: JSON.stringify(resource, null, 2) }] })
      : mcpError(body.id, -32002, "Resource not found");
  }
  return mcpError(body.id, -32601, "Method not found");
}

createServer(async (req, res) => {
  if (req.method === "OPTIONS") return sendEmpty(res, 204);
  const url = new URL(req.url || "/", `http://${req.headers.host}`);
  try {
    if (req.method === "GET" && url.pathname === "/health")
      return send(res, 200, {
        status: "ok",
        time: now(),
        ai: AI_PROVIDER !== "none",
        ai_provider: AI_PROVIDER,
        model: AI_PROVIDER === "openclaw-gateway" ? OPENCLAW_MODEL : CHAT_MODEL,
        storage: "memory-prototype",
        production_ready: false,
      });
    if (!originAllowed(req)) return send(res, 403, { error: "Origin not allowed" });
    if (!authorized(req)) return send(res, 401, { error: "Unauthorized" });
    if (req.method === "GET" && url.pathname === "/api/tasks") return send(res, 200, { tasks: store.tasks });
    if (req.method === "POST" && url.pathname === "/api/tasks") return send(res, 201, { task: createTask(await json(req)) });
    if (req.method === "POST" && url.pathname === "/api/brain/context") {
      const body = await json(req);
      return send(res, 200, context(body.query || "", body.depth));
    }
    if (req.method === "POST" && url.pathname === "/api/brain/chat") {
      const body = await json(req);
      return send(res, 200, capture(body.message || "", body.source_channel || "pwa_chat"));
    }
    // --- Brain AI (Phase 6C): Claude-backed structured drafts ---------------
    if (req.method === "POST" && url.pathname === "/api/brain/ai-sdk-chat") return aiSdkRoute(req, res);
    if (req.method === "POST" && url.pathname === "/api/brain/ai-chat") return aiRoute(req, res, handleAiChat);
    if (req.method === "POST" && url.pathname === "/api/brain/brief") return aiRoute(req, res, handleBrief);
    if (req.method === "POST" && url.pathname === "/api/brain/weekly-review") return aiRoute(req, res, handleWeeklyReview);
    if (req.method === "POST" && url.pathname === "/api/brain/reschedule") return aiRoute(req, res, handleReschedule);
    if (req.method === "POST" && url.pathname === "/api/proposals") return send(res, 201, { proposal: createProposal(await json(req)) });
    const taskMatch = url.pathname.match(/^\/api\/tasks\/([^/]+)$/);
    if (req.method === "GET" && taskMatch) {
      const task = store.tasks.find((item) => item.id === taskMatch[1]);
      return task ? send(res, 200, { task, events: store.events.filter((event) => event.task_id === task.id) }) : send(res, 404, { error: "Task not found" });
    }
    if (req.method === "PATCH" && taskMatch) {
      const task = updateTask(taskMatch[1], await json(req));
      return task ? send(res, 200, { task }) : send(res, 404, { error: "Task not found" });
    }
    const proposalMatch = url.pathname.match(/^\/api\/proposals\/([^/]+)\/decision$/);
    if (req.method === "POST" && proposalMatch) {
      const proposal = store.proposals.find((item) => item.id === proposalMatch[1]);
      if (!proposal) return send(res, 404, { error: "Proposal not found" });
      const body = await json(req);
      proposal.status = body.decision;
      proposal.decided_at = now();
      return send(res, 200, { proposal });
    }
    if (url.pathname === "/mcp" && req.method === "GET") return send(res, 405, { error: "SSE stream not supported. Use Streamable HTTP POST." });
    if (url.pathname === "/mcp" && req.method === "POST") {
      const reply = handleMcp(await json(req));
      return reply ? send(res, 200, reply) : sendEmpty(res, 202);
    }
    return send(res, 404, { error: "Not found" });
  } catch (error) {
    return send(res, 500, { error: error instanceof Error ? error.message : "Unknown error" });
  }
}).listen(port, host, () => {
  console.log(`Orbit Brain API listening on http://${host}:${port}`);
  console.log(`MCP endpoint: http://${host}:${port}/mcp`);
  console.log("Storage mode: memory-prototype (Supabase repository remains a production TODO).");
});
