import { createServer } from "node:http";
import { randomUUID, timingSafeEqual } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { createUIMessageStream, pipeUIMessageStreamToResponse, streamText, tool, jsonSchema } from "ai";
import { createAnthropic } from "@ai-sdk/anthropic";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { createClient } from "@supabase/supabase-js";
import {
  buildConversationDigest,
  canAgentUseCapability,
  mergeConversationTurns,
  normalizeReadableId,
  normalizeVoiceTranscript,
  rankContextTasks,
  requestCredentialKind,
  resolveConversationScope,
  resolveUniqueEntity,
} from "./hardening.mjs";

const execFileAsync = promisify(execFile);

const port = Number(process.env.BRAIN_PORT || 8787);
const host = process.env.BRAIN_HOST || "127.0.0.1";
const BRAIN_TOKEN = process.env.BRAIN_TOKEN || "";
const BRAIN_ACCESS_TOKENS = parseAccessTokens(process.env.BRAIN_ACCESS_TOKENS || "", BRAIN_TOKEN);
const BRAIN_ALLOWED_ORIGIN = process.env.BRAIN_ALLOWED_ORIGIN || "http://localhost:4173";
const BRAIN_ALLOWED_ORIGINS = new Set(BRAIN_ALLOWED_ORIGIN.split(",").map((origin) => origin.trim()).filter(Boolean));
const TRIPZOS_APP_URL = (process.env.TRIPZOS_APP_URL || [...BRAIN_ALLOWED_ORIGINS][0] || "http://localhost:4173").replace(/\/$/, "");
const MAX_BODY_BYTES = Number(process.env.BRAIN_MAX_BODY_BYTES || 1_048_576);
const MAX_VOICE_BODY_BYTES = Number(process.env.BRAIN_MAX_VOICE_BODY_BYTES || 8_388_608);
const SARVAM_API_KEY = process.env.SARVAM_API_KEY || "";
const SARVAM_API_URL = (process.env.SARVAM_API_URL || "https://api.sarvam.ai").replace(/\/$/, "");
const SARVAM_STT_LANGUAGE_CODE = process.env.SARVAM_STT_LANGUAGE_CODE || "unknown";
const SARVAM_TTS_LANGUAGE_CODE = process.env.SARVAM_TTS_LANGUAGE_CODE || "en-IN";
const SARVAM_TTS_SPEAKER = process.env.SARVAM_TTS_SPEAKER || "shubh";
const now = () => new Date().toISOString();
const OPENCLAW_CLI = process.env.OPENCLAW_CLI || "openclaw";
const OPENCLAW_CHAT_TIMEOUT_MS = Number(process.env.OPENCLAW_CHAT_TIMEOUT_MS || 55_000);
const OPENCLAW_AGENT_TIMEOUT_MS = Number(process.env.OPENCLAW_AGENT_TIMEOUT_MS || 600_000);
const OPENCLAW_AGENT_MAP = parseAgentMap(process.env.OPENCLAW_AGENT_MAP || "");

if (!["127.0.0.1", "::1", "localhost"].includes(host) && !BRAIN_ACCESS_TOKENS.length) {
  throw new Error("BRAIN_TOKEN or BRAIN_ACCESS_TOKENS is required when BRAIN_HOST is reachable beyond localhost.");
}

function parseAgentMap(raw) {
  const map = new Map();
  for (const part of String(raw || "").split(",")) {
    const [tripzosKey, openclawId] = part.split(":").map((value) => value?.trim()).filter(Boolean);
    if (tripzosKey && openclawId) map.set(tripzosKey, openclawId);
  }
  return map;
}

function parseAccessTokens(raw, legacyToken = "") {
  const tokens = [];
  if (legacyToken) tokens.push({ name: "legacy-admin", role: "admin", token: legacyToken });
  const source = String(raw || "").trim();
  if (!source) return tokens;

  if (source.startsWith("[")) {
    try {
      for (const entry of JSON.parse(source)) {
        if (!entry?.token) continue;
        const role = normalizeAccessRole(entry.role);
        tokens.push({
          name: String(entry.name || entry.key || `client-${tokens.length + 1}`),
          role,
          token: String(entry.token),
          user_id: entry.user_id || entry.userId || null,
          agent_key: entry.agent_key || entry.agentKey || (role === "agent" ? String(entry.name || entry.key || "") : null),
          capabilities: Array.isArray(entry.capabilities) ? entry.capabilities.map(String) : [],
        });
      }
      return tokens;
    } catch (error) {
      throw new Error(`Invalid BRAIN_ACCESS_TOKENS JSON: ${error instanceof Error ? error.message : "parse failed"}`);
    }
  }

  for (const part of source.split(",")) {
    const [name, role, token, userId, agentKey, capabilityList] = part.split(":").map((value) => value?.trim());
    if (!name || !token) continue;
    const normalizedRole = normalizeAccessRole(role);
    const explicitCapabilities = capabilityList ? capabilityList.split("+").filter(Boolean) : [];
    tokens.push({
      name,
      role: normalizedRole,
      token,
      user_id: userId || null,
      agent_key: agentKey || (normalizedRole === "agent" ? name : null),
      capabilities: explicitCapabilities,
    });
  }
  return tokens;
}

function normalizeAccessRole(role) {
  const value = String(role || "team").trim().toLowerCase();
  if (["admin", "team", "agent", "read"].includes(value)) return value;
  return "team";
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
  people: [
    {
      id: "agent-openclaw-main",
      owner_id: "owner",
      name: "OpenClaw Main Agent",
      role: "General AI operator",
      kind: "agent",
      agent_key: "openclaw-main",
      status: "idle",
      capabilities: ["code", "triage", "planning"],
      notes: "Memory-mode default agent.",
      last_seen_at: null,
      created_at: now(),
    },
  ],
  proposals: [],
  workspace_proposals: [],
  workspace_items: [],
  workspace_comments: [],
  workspace_events: [],
  stream_knowledge: [],
  stream_knowledge_update_proposals: [],
  stream_knowledge_events: [],
};

// ---------------------------------------------------------------------------
// Data repository. When SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY are set the
// server reads/writes the SAME Supabase database the PWA uses (single source of
// truth — the in-memory `store` above becomes a fallback for keyless local dev).
// ---------------------------------------------------------------------------
const SUPABASE_URL = process.env.SUPABASE_URL || "";
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const supabase =
  SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY
    ? createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } })
    : null;

const SOURCE_VALUES = new Set(["pwa", "pwa_chat", "mcp", "external_api", "import", "system"]);
const safeSource = (s) => (SOURCE_VALUES.has(s) ? s : "external_api");

function defaultStreamKnowledgeBody(streamName = "Stream") {
  return `# ${streamName} Stream Knowledge

## Current Objective
- Define what this stream is trying to achieve right now.

## Active Projects
- List active projects and their current state.

## Known Constraints
- Add constraints agents and humans must respect.

## Recent Decisions
- Add important decisions with dates and rationale.

## Current Risks / Blockers
- Track risks, blockers, and repeated problems.

## Completed Meaningful Work
- Record meaningful completed outcomes, not every small task.

## Metrics / Signals
- Add numbers, qualitative signals, and leading indicators.

## Agent Instructions
- Agents must read this knowledge before proposing or working on stream tasks.
- Agents should propose updates after meaningful task completion.

## Open Questions
- Add questions that need admin clarification.
`;
}

function summarizeKnowledge(body = "") {
  const firstBullet = String(body)
    .split("\n")
    .map((line) => line.trim())
    .find((line) => line.startsWith("- ") && line.length > 3);
  return (firstBullet?.replace(/^-+\s*/, "") || "Canonical stream knowledge is ready to be filled.").slice(0, 240);
}

function appendKnowledgePatch(body = "", patch = "") {
  return `${String(body || "").trim()}\n\n---\n\n## Approved Knowledge Update - ${new Date().toLocaleDateString("en-CA")}\n\n${String(patch || "").trim()}\n`;
}

// Single owner's timezone, used for all bare-date → datetime conversions. JS
// getTimezoneOffset() convention (IST = UTC+5:30 → -330). Override per deployment.
const DEFAULT_TZ_OFFSET_MINUTES = Number(process.env.ORBIT_TZ_OFFSET_MINUTES ?? -330);
// Bound every heavy Supabase query so one slow scan can't wedge the request loop.
const QUERY_TIMEOUT_MS = Number(process.env.ORBIT_QUERY_TIMEOUT_MS || 10_000);
// When set, a failed audit-event insert fails the whole write (default: log + continue).
const STRICT_AUDIT = process.env.ORBIT_STRICT_AUDIT === "1";

const bounded = (query) => query.abortSignal(AbortSignal.timeout(QUERY_TIMEOUT_MS));

/** Bare YYYY-MM-DD → 17:00 local, returned as an ISO UTC string (TZ-correct). */
function dueAtFromLocalDate(dateStr, offsetMinutes = DEFAULT_TZ_OFFSET_MINUTES, hour = 17, minute = 0) {
  const d = localDateTimeToUtc(dateStr, hour, minute, offsetMinutes);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** Normalize any date/datetime to an ISO UTC string; bare dates default to 17:00 local. */
function normalizeDueAt(value, offsetMinutes = DEFAULT_TZ_OFFSET_MINUTES) {
  if (value == null || value === "") return null;
  const s = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return dueAtFromLocalDate(s, offsetMinutes);
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** Today's date (YYYY-MM-DD) in the configured local timezone. */
function todayLocalDate(offsetMinutes = DEFAULT_TZ_OFFSET_MINUTES) {
  return new Date(Date.now() - offsetMinutes * 60_000).toISOString().slice(0, 10);
}

// Single-owner: stamp writes with this owner. Prefer ORBIT_OWNER_ID; otherwise
// resolve (and cache) the owner from any existing task row.
let cachedOwnerId = process.env.ORBIT_OWNER_ID || null;
let ownerResolveWarned = false;
async function getOwnerId() {
  if (cachedOwnerId) return cachedOwnerId;
  if (!ownerResolveWarned) {
    console.warn(
      "ORBIT_OWNER_ID not set — resolving owner from an existing task row. Set ORBIT_OWNER_ID to avoid stamping writes with the wrong owner in a multi-account database.",
    );
    ownerResolveWarned = true;
  }
  const { data } = await supabase.from("tasks").select("owner_id").limit(1).maybeSingle();
  cachedOwnerId = data?.owner_id || null;
  if (!cachedOwnerId) throw new Error("No owner_id available — set ORBIT_OWNER_ID for the Brain server.");
  return cachedOwnerId;
}

const SB_TASK_SELECT =
  "*, stream:streams(id,name,area:areas(kind)), project:projects(id,name), goal:goals(id,title), assignee:people!tasks_assignee_id_fkey(id,name)";

function sbRowToTask(row) {
  if (!row) return null;
  return {
    id: row.id,
    public_id: row.public_id ?? null,
    publicId: row.public_id ?? null,
    url: row.public_id ? `${TRIPZOS_APP_URL}/tasks/${row.public_id}` : null,
    title: row.title,
    description: row.description ?? null,
    status: row.status,
    priority: row.priority,
    due_at: row.due_at ?? null,
    due_date: row.due_at ? String(row.due_at).slice(0, 10) : null,
    effort_minutes: row.effort_minutes ?? null,
    project_id: row.project_id ?? null,
    stream_id: row.stream_id ?? null,
    goal_id: row.goal_id ?? null,
    assignee_id: row.assignee_id ?? null,
    assignee: row.assignee?.name ?? null,
    review_requested_action: row.review_requested_action ?? null,
    reviewRequestedAction: row.review_requested_action ?? null,
    review_note: row.review_note ?? null,
    reviewNote: row.review_note ?? null,
    review_requested_at: row.review_requested_at ?? null,
    reviewRequestedAt: row.review_requested_at ?? null,
    reviewed_at: row.reviewed_at ?? null,
    reviewedAt: row.reviewed_at ?? null,
    reviewed_by_user_id: row.reviewed_by_user_id ?? null,
    reviewedByUserId: row.reviewed_by_user_id ?? null,
    completed_by_person_id: row.completed_by_person_id ?? null,
    completedByPersonId: row.completed_by_person_id ?? null,
    completed_by_agent_key: row.completed_by_agent_key ?? null,
    completedByAgentKey: row.completed_by_agent_key ?? null,
    project: row.project?.name ?? null,
    stream: row.stream?.name ?? null,
    goal: row.goal?.title ?? null,
    area:
      row.stream?.area?.kind === "personal"
        ? "personal"
        : row.stream?.area?.kind === "work"
          ? "work"
          : row.stream_id
            ? "work"
            : "personal",
    flexibility: row.flexibility ?? "flexible",
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function slugAgentKey(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/agent$/i, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || null;
}

function normalizePersonRow(row) {
  if (!row) return null;
  const role = String(row.role || "");
  const roleKey = role.match(/^agent:?\s*([a-z0-9._-]+)?/i)?.[1] ?? null;
  const isAgent =
    row.kind === "agent" ||
    /^agent\b/i.test(role) ||
    /\bagent\b/i.test(String(row.name || ""));
  return {
    ...row,
    kind: row.kind ?? (isAgent ? "agent" : "human"),
    agent_key: row.agent_key ?? roleKey ?? (isAgent ? slugAgentKey(row.name) : null),
    status: row.status ?? "idle",
    capabilities: row.capabilities ?? [],
    last_seen_at: row.last_seen_at ?? null,
  };
}

function isMissingPeopleAgentColumns(error) {
  return /people\.(kind|agent_key|status|capabilities|last_seen_at)|column .* does not exist|could not find .* column|schema cache/i.test(error?.message || "");
}

/** Async repo backed by the in-memory prototype store. */
function memoryRepo() {
  const taskPublicId = (task) => task?.public_id || task?.publicId || (task ? `TS-${store.tasks.indexOf(task) + 1}` : null);
  const goalPublicId = (goal) => goal?.public_id || goal?.publicId || (goal ? `GL-${store.goals.indexOf(goal) + 1}` : null);
  const memoryTask = (reference) => store.tasks.find((task) => task.id === reference || taskPublicId(task) === normalizeReadableId(reference, "task")?.publicId) || null;
  const memoryGoal = (reference) => store.goals.find((goal) => goal.id === reference || goalPublicId(goal) === normalizeReadableId(reference, "goal")?.publicId) || null;
  return {
    async resolveTaskId(reference) {
      return memoryTask(reference)?.id || null;
    },
    async resolveGoalId(reference) {
      return memoryGoal(reference)?.id || null;
    },
    async searchTasks(query) {
      return search(query);
    },
    async getTask(id) {
      const resolved = memoryTask(id);
      return {
        task: resolved ? { ...resolved, public_id: taskPublicId(resolved), publicId: taskPublicId(resolved), url: `${TRIPZOS_APP_URL}/tasks/${taskPublicId(resolved)}` } : null,
        events: store.events.filter((e) => e.task_id === resolved?.id),
      };
    },
    async getTimeline(id) {
      return store.events.filter((e) => e.task_id === id);
    },
    async createTask(input, source) {
      return createTask(input, source);
    },
    async updateTask(id, changes, note, source) {
      return updateTask(id, { ...(changes || {}), note }, source);
    },
    async getGoals(scope) {
      return store.goals.filter((g) => !scope || g.scope === scope).map((goal) => ({ ...goal, public_id: goalPublicId(goal), publicId: goalPublicId(goal), url: `${TRIPZOS_APP_URL}/goals/${goalPublicId(goal)}` }));
    },
    async getGoal(id) {
      const goal = memoryGoal(id);
      return goal ? { goal: { ...goal, public_id: goalPublicId(goal), publicId: goalPublicId(goal), url: `${TRIPZOS_APP_URL}/goals/${goalPublicId(goal)}` }, events: [], plan: null } : null;
    },
    async updateGoal(id, changes = {}) {
      const index = store.goals.findIndex((g) => g.id === id);
      if (index < 0) return null;
      const before = store.goals[index];
      const patch = {};
      for (const key of ["title", "metric", "current_value", "target_value", "target_date", "tags", "stream_id", "project_id"]) {
        if (changes[key] !== undefined) patch[key] = changes[key];
      }
      if (changes.currentValue !== undefined) patch.current_value = changes.currentValue;
      if (changes.targetValue !== undefined) patch.target_value = changes.targetValue;
      if (changes.targetDate !== undefined) patch.target_date = changes.targetDate;
      store.goals[index] = { ...before, ...patch, updated_at: now() };
      return store.goals[index];
    },
    async deleteGoal(id) {
      const index = store.goals.findIndex((g) => g.id === id);
      if (index < 0) return null;
      const [goal] = store.goals.splice(index, 1);
      for (const task of store.tasks) {
        if (task.goal_id === id) task.goal_id = null;
      }
      return { deleted: true, id, title: goal.title };
    },
    async getProject(id) {
      return {
        project: store.projects.find((p) => p.id === id) || null,
        tasks: store.tasks.filter((t) => t.project === id),
      };
    },
    async getToday(date) {
      const day = date || todayLocalDate();
      return store.tasks.filter((t) => t.due_date === day);
    },
    async getWeek(date) {
      return { date: date || null, tasks: store.tasks, goals: store.goals, proposals: store.proposals };
    },
    async createProposal(input, source) {
      return createProposal(input, source);
    },
    async decideProposal(id, decision) {
      const proposal = store.proposals.find((p) => p.id === id);
      if (!proposal) return null;
      proposal.status = decision;
      proposal.decided_at = now();
      return proposal;
    },
    async capture(raw, source) {
      return capture(raw, source);
    },
    async context(query, depth) {
      return context(query, depth);
    },
    async listTasks() {
      return store.tasks;
    },
    async getAgents() {
      return store.people?.filter((p) => p.kind === "agent") ?? [];
    },
    async getAgent(agentKey) {
      const agent = (store.people ?? []).find((p) => p.kind === "agent" && p.agent_key === agentKey) || null;
      return { agent, tasks: agent ? store.tasks.filter((t) => t.assignee_id === agent.id) : [] };
    },
    async getAgentTasks(agentKey) {
      const agent = (store.people ?? []).find((p) => p.kind === "agent" && p.agent_key === agentKey) || null;
      return { agent, tasks: agent ? store.tasks.filter((t) => t.assignee_id === agent.id) : [] };
    },
    async assignTaskToAgent(taskId, agentKey, note, source) {
      const agent = (store.people ?? []).find((p) => p.kind === "agent" && p.agent_key === agentKey);
      if (!agent) throw new Error(`Agent not found: ${agentKey}`);
      return { agent, task: updateTask(taskId, { assignee_id: agent.id, event_type: "assigned_to_agent", note }, source) };
    },
    async assignTaskToPerson(taskId, assigneeId, note, source) {
      return { task: updateTask(taskId, { assignee_id: assigneeId ?? null, event_type: "assigned", note }, source) };
    },
    async requestTaskReview(taskId, action = "complete", note, source) {
      return updateTask(taskId, {
        status: "review",
        review_requested_action: action === "skip" ? "skip" : "complete",
        review_note: note || null,
        review_requested_at: now(),
        event_type: action === "skip" ? "skip_requested" : "completion_requested",
        note,
      }, source);
    },
    async approveTaskReview(taskId, note, source) {
      const task = store.tasks.find((t) => t.id === taskId);
      const finalStatus = task?.review_requested_action === "skip" ? "skipped" : "done";
      return updateTask(taskId, {
        status: finalStatus,
        review_requested_action: null,
        review_note: null,
        reviewed_at: now(),
        event_type: finalStatus === "done" ? "review_approved_completed" : "review_approved_skipped",
        note,
      }, source);
    },
    async sendBackTask(taskId, note, source) {
      return updateTask(taskId, {
        status: "progress",
        review_requested_action: null,
        review_note: note || null,
        reviewed_at: now(),
        event_type: "review_sent_back",
        note,
      }, source);
    },
    async agentUpdateTask(taskId, agentKey, input, source) {
      const agent = (store.people ?? []).find((p) => p.kind === "agent" && p.agent_key === agentKey);
      if (!agent) throw new Error(`Agent not found: ${agentKey}`);
      const existing = store.tasks.find((task) => task.id === taskId);
      if (!existing || existing.assignee_id !== agent.id) throw new Error("Agents may only manage tasks assigned to themselves.");
      const task = updateTask(taskId, { ...(input?.changes || {}), status: input?.status, event_type: input?.eventType || "agent_progress", note: input?.note || input?.summary }, source);
      return { agent, task };
    },
    async agentCheckin(agentKey, status, note) {
      const agent = (store.people ?? []).find((p) => p.kind === "agent" && p.agent_key === agentKey);
      if (!agent) throw new Error(`Agent not found: ${agentKey}`);
      Object.assign(agent, { status: status || "idle", notes: note ? [agent.notes, note].filter(Boolean).join("\n\n") : agent.notes, last_seen_at: now() });
      return agent;
    },
    async workspaceCreateProposal(input = {}, source = "mcp") {
      const id = randomUUID();
      const streamId = input.stream_id || input.streamId || null;
      let metadata = input.metadata || {};
      if (streamId) {
        const bundle = await this.getStreamKnowledge(streamId);
        metadata = {
          ...metadata,
          stream_knowledge_id: bundle.knowledge?.id ?? null,
          stream_knowledge_version: bundle.knowledge?.version ?? null,
        };
      }
      const proposal = {
        id,
        owner_id: "owner",
        title: input.title || "Untitled workspace proposal",
        summary: input.summary || "",
        status: "needs_review",
        priority: String(input.priority || "medium").toLowerCase(),
        source_agent_key: input.source_agent_key || input.sourceAgentKey || null,
        source_channel: safeSource(source),
        area: input.area || "work",
        stream_id: streamId,
        project_id: input.project_id || input.projectId || null,
        client_name: input.client_name || input.clientName || null,
        product_name: input.product_name || input.productName || null,
        impact: input.impact || null,
        evidence: input.evidence || [],
        risks: input.risks || [],
        plan_md: input.plan_md || input.planMd || null,
        expected_outcome: input.expected_outcome || input.expectedOutcome || null,
        metadata,
        created_at: now(),
        updated_at: now(),
      };
      store.workspace_proposals.unshift(proposal);
      for (const [index, item] of (input.items || []).entries()) {
        store.workspace_items.push({
          id: randomUUID(),
          owner_id: "owner",
          proposal_id: id,
          title: item.title,
          description: item.description || null,
          priority: String(item.priority || proposal.priority).toLowerCase(),
          effort_minutes: item.effort_minutes ?? item.effortMinutes ?? null,
          suggested_assignee_id: item.suggested_assignee_id || item.suggestedAssigneeId || null,
          suggested_agent_key: item.suggested_agent_key || item.suggestedAgentKey || null,
          stream_id: item.stream_id || item.streamId || proposal.stream_id,
          project_id: item.project_id || item.projectId || proposal.project_id,
          goal_id: item.goal_id || item.goalId || null,
          tags: item.tags || [],
          sort_order: index,
          converted_task_id: null,
          created_at: now(),
          updated_at: now(),
        });
      }
      store.workspace_events.push({ id: randomUUID(), owner_id: "owner", proposal_id: id, event_type: "created", note: "Workspace proposal created", source: safeSource(source), created_at: now() });
      return this.workspaceGetProposal(id);
    },
    async workspaceGetProposals(status) {
      const proposals = status ? store.workspace_proposals.filter((p) => p.status === status) : store.workspace_proposals;
      return proposals.map((p) => ({
        ...p,
        items: store.workspace_items.filter((i) => i.proposal_id === p.id),
        comments: store.workspace_comments.filter((c) => c.proposal_id === p.id),
        events: store.workspace_events.filter((e) => e.proposal_id === p.id),
      }));
    },
    async workspaceGetProposal(id) {
      const proposal = store.workspace_proposals.find((p) => p.id === id);
      if (!proposal) return null;
      return {
        ...proposal,
        items: store.workspace_items.filter((i) => i.proposal_id === id),
        comments: store.workspace_comments.filter((c) => c.proposal_id === id),
        events: store.workspace_events.filter((e) => e.proposal_id === id),
      };
    },
    async workspaceAddComment(id, body, authorAgentKey, source = "mcp") {
      const proposal = store.workspace_proposals.find((p) => p.id === id);
      if (!proposal) return null;
      store.workspace_comments.push({ id: randomUUID(), owner_id: "owner", proposal_id: id, body, author_agent_key: authorAgentKey || null, source: safeSource(source), created_at: now() });
      proposal.updated_at = now();
      return this.workspaceGetProposal(id);
    },
    async workspaceUpdateProposal(id, changes = {}, source = "mcp") {
      const proposal = store.workspace_proposals.find((p) => p.id === id);
      if (!proposal) return null;
      Object.assign(proposal, changes, { updated_at: now() });
      if (Array.isArray(changes.items) && changes.items.length) {
        const offset = store.workspace_items.filter((item) => item.proposal_id === id).length;
        for (const [index, item] of changes.items.entries()) {
          store.workspace_items.push({
            id: randomUUID(),
            owner_id: "owner",
            proposal_id: id,
            title: item.title,
            description: item.description || null,
            priority: String(item.priority || proposal.priority || "medium").toLowerCase(),
            effort_minutes: item.effort_minutes ?? item.effortMinutes ?? null,
            suggested_assignee_id: item.suggested_assignee_id || item.suggestedAssigneeId || null,
            suggested_agent_key: item.suggested_agent_key || item.suggestedAgentKey || null,
            stream_id: item.stream_id || item.streamId || proposal.stream_id,
            project_id: item.project_id || item.projectId || proposal.project_id,
            goal_id: item.goal_id || item.goalId || null,
            tags: item.tags || [],
            sort_order: offset + index,
            converted_task_id: null,
            created_at: now(),
            updated_at: now(),
          });
        }
      }
      store.workspace_events.push({ id: randomUUID(), owner_id: "owner", proposal_id: id, event_type: "updated", note: "Workspace proposal updated", source: safeSource(source), created_at: now() });
      return this.workspaceGetProposal(id);
    },
    async workspaceSetStatus(id, status, note, source = "mcp") {
      return this.workspaceUpdateProposal(id, { status }, source).then((proposal) => {
        if (proposal) store.workspace_events.push({ id: randomUUID(), owner_id: "owner", proposal_id: id, event_type: status, note: note || null, source: safeSource(source), created_at: now() });
        return proposal;
      });
    },
    async workspaceConvertItems(id, itemIds = [], source = "mcp") {
      const proposal = store.workspace_proposals.find((p) => p.id === id);
      if (!proposal) return null;
      const items = store.workspace_items.filter((item) => item.proposal_id === id && itemIds.includes(item.id) && !item.converted_task_id);
      const tasks = items.map((item) => {
        const task = createTask({ title: item.title, description: item.description, priority: item.priority, stream_id: item.stream_id, project_id: item.project_id, goal_id: item.goal_id, note: `Created from workspace proposal: ${proposal.title}` }, source);
        item.converted_task_id = task.id;
        item.approved_at = now();
        return task;
      });
      proposal.status = "converted";
      proposal.converted_at = now();
      proposal.updated_at = now();
      return { proposal: await this.workspaceGetProposal(id), tasks };
    },
    async getStreamKnowledge(streamId) {
      let knowledge = store.stream_knowledge.find((row) => row.stream_id === streamId);
      if (!knowledge) {
        const streamName = store.projects.find((p) => p.stream === streamId)?.stream || streamId || "Stream";
        const body = defaultStreamKnowledgeBody(streamName);
        knowledge = {
          id: randomUUID(),
          owner_id: "owner",
          stream_id: streamId,
          title: `${streamName} Stream Knowledge`,
          summary: summarizeKnowledge(body),
          body_md: body,
          version: 1,
          source: "system",
          created_at: now(),
          updated_at: now(),
        };
        store.stream_knowledge.push(knowledge);
        store.stream_knowledge_events.push({
          id: randomUUID(),
          owner_id: "owner",
          stream_id: streamId,
          knowledge_id: knowledge.id,
          event_type: "created",
          note: "Canonical stream knowledge initialized.",
          after_version: 1,
          source: "system",
          created_at: now(),
        });
      }
      return {
        knowledge,
        pending_updates: store.stream_knowledge_update_proposals.filter((p) => p.stream_id === streamId && p.status === "pending"),
        events: store.stream_knowledge_events.filter((e) => e.stream_id === streamId),
      };
    },
    async searchStreamKnowledge(query, streamId) {
      const q = String(query || "").toLowerCase();
      return store.stream_knowledge
        .filter((row) => (!streamId || row.stream_id === streamId) && (!q || `${row.title} ${row.summary} ${row.body_md}`.toLowerCase().includes(q)))
        .map((row) => ({ ...row, match: row.summary || row.body_md.slice(0, 240) }));
    },
    async proposeStreamKnowledgeUpdate(input = {}, source = "mcp") {
      const streamId = input.stream_id || input.streamId;
      if (!streamId) throw new Error("stream_id is required.");
      const bundle = await this.getStreamKnowledge(streamId);
      const proposal = {
        id: randomUUID(),
        owner_id: "owner",
        stream_id: streamId,
        knowledge_id: bundle.knowledge?.id || null,
        status: "pending",
        patch_md: input.patch_md || input.patchMd || "",
        reason: input.reason || "Knowledge update proposed.",
        source: safeSource(source),
        source_task_id: input.source_task_id || input.sourceTaskId || null,
        source_proposal_id: input.source_proposal_id || input.sourceProposalId || null,
        author_agent_key: input.author_agent_key || input.authorAgentKey || null,
        created_at: now(),
        updated_at: now(),
      };
      store.stream_knowledge_update_proposals.unshift(proposal);
      store.stream_knowledge_events.push({
        id: randomUUID(),
        owner_id: "owner",
        stream_id: streamId,
        knowledge_id: proposal.knowledge_id,
        update_proposal_id: proposal.id,
        event_type: "update_proposed",
        note: proposal.reason,
        patch_md: proposal.patch_md,
        source: safeSource(source),
        author_agent_key: proposal.author_agent_key,
        created_at: now(),
      });
      return proposal;
    },
    async decideStreamKnowledgeUpdate(updateId, decision, source = "mcp") {
      const proposal = store.stream_knowledge_update_proposals.find((p) => p.id === updateId);
      if (!proposal) return null;
      if (proposal.status !== "pending") return proposal;
      proposal.status = decision;
      proposal.decided_at = now();
      proposal.updated_at = now();
      const knowledge = store.stream_knowledge.find((row) => row.stream_id === proposal.stream_id);
      if (decision === "approved" && knowledge) {
        const before = knowledge.version || 1;
        knowledge.body_md = appendKnowledgePatch(knowledge.body_md, proposal.patch_md);
        knowledge.summary = summarizeKnowledge(knowledge.body_md);
        knowledge.version = before + 1;
        knowledge.source = safeSource(source);
        knowledge.updated_by_agent_key = proposal.author_agent_key || null;
        knowledge.updated_at = now();
        store.stream_knowledge_events.push({
          id: randomUUID(),
          owner_id: "owner",
          stream_id: proposal.stream_id,
          knowledge_id: knowledge.id,
          update_proposal_id: proposal.id,
          event_type: "update_approved",
          note: proposal.reason,
          patch_md: proposal.patch_md,
          before_version: before,
          after_version: knowledge.version,
          source: safeSource(source),
          created_at: now(),
        });
      } else {
        store.stream_knowledge_events.push({
          id: randomUUID(),
          owner_id: "owner",
          stream_id: proposal.stream_id,
          knowledge_id: knowledge?.id || null,
          update_proposal_id: proposal.id,
          event_type: "update_rejected",
          note: proposal.reason,
          patch_md: proposal.patch_md,
          source: safeSource(source),
          created_at: now(),
        });
      }
      return this.getStreamKnowledge(proposal.stream_id);
    },
    async deleteTask(id) {
      const idx = store.tasks.findIndex((t) => t.id === id);
      if (idx < 0) return null;
      const [task] = store.tasks.splice(idx, 1);
      store.events = store.events.filter((e) => e.task_id !== id);
      return { deleted: true, id, title: task.title };
    },
    async prepareWeeklyReview(date) {
      return {
        date: date || null,
        open_tasks: store.tasks.filter((t) => t.status !== "done"),
        completed_tasks: store.tasks.filter((t) => t.status === "done"),
        goals: store.goals,
        pending_proposals: store.proposals.filter((p) => p.status === "pending"),
      };
    },
    async getGoalPlan(goalId) {
      // memory-prototype: no plan storage, return null
      return null;
    },
    async upsertGoalPlan(goalId, content, note, source) {
      // memory-prototype: no plan storage, verify goal exists and return a stub
      const goal = store.goals.find((g) => g.id === goalId);
      if (!goal) return null;
      return { id: randomUUID(), owner_id: "owner", goal_id: goalId, content_md: String(content ?? ""), created_at: now(), updated_at: now() };
    },
  };
}

/** Async repo backed by Supabase (the production source of truth). */
function supabaseRepo() {
  const tasksSelect = () => supabase.from("tasks").select(SB_TASK_SELECT);

  async function resolveEntityReference(reference, entityType, ownerOverride = null) {
    const ownerId = ownerOverride || await getOwnerId();
    const raw = String(reference || "").trim();
    if (!raw) return null;
    const readable = normalizeReadableId(raw, entityType);
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(raw) ? raw : null;
    if (!readable && !uuid) return null;
    const table = entityType === "task" ? "tasks" : "goals";
    let query = supabase.from(table).select("id,owner_id,public_id,title").eq("owner_id", ownerId);
    query = readable ? query.eq("public_id", readable.publicId) : query.eq("id", uuid);
    const { data, error } = await bounded(query).maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return null;
    console.log(JSON.stringify({ event: "entity_reference_resolved", entityType, inputKind: readable ? "public_id" : "uuid", publicId: data.public_id, workspaceScoped: true }));
    return data;
  }

  async function resolveTaskId(reference, ownerOverride = null) {
    return (await resolveEntityReference(reference, "task", ownerOverride))?.id || null;
  }

  async function resolveGoalId(reference, ownerOverride = null) {
    return (await resolveEntityReference(reference, "goal", ownerOverride))?.id || null;
  }

  function goalResponse(row) {
    if (!row) return null;
    return {
      ...row,
      publicId: row.public_id ?? null,
      url: row.public_id ? `${TRIPZOS_APP_URL}/goals/${row.public_id}` : null,
    };
  }

  // Resolve a stream NAME (e.g. "Growth") to its real id — never streams[0].
  let streamMap = null;
  async function resolveStreamId(name) {
    if (!name) return undefined;
    if (!streamMap) {
      const { data, error } = await bounded(supabase.from("streams").select("id,name"));
      // Don't cache a failed lookup as empty — that would silently mislabel every
      // task. Throw so the write fails clearly; streamMap stays null and retries.
      if (error) throw new Error(`streams lookup failed: ${error.message}`);
      streamMap = new Map((data || []).map((s) => [String(s.name).toLowerCase().trim(), s.id]));
    }
    return streamMap.get(String(name).toLowerCase().trim());
  }

  /**
   * Code-only area↔stream wiring (tasks have no `area` column — it's derived from
   * stream_id). Returns a patch (maybe { stream_id }) and pushes a warning when a
   * request can't be honored, so nothing is silently dropped.
   */
  async function streamPatchForArea({ area, stream }, warnings) {
    if (stream != null && stream !== "") {
      const id = await resolveStreamId(stream);
      if (id) return { stream_id: id };
      warnings.push(`stream "${stream}" not found — task left unattached`);
      return {};
    }
    if (typeof area === "string") {
      const a = area.toLowerCase();
      if (a === "personal") return { stream_id: null };
      if (a === "work") warnings.push('area "work" needs a stream — pass `stream` (e.g. "Growth"); area unchanged');
    }
    return {};
  }

  async function sbEvent(taskId, ownerId, eventType, note, before, after, source, actor = null) {
    const { error } = await supabase.from("task_events").insert({
      task_id: taskId,
      owner_id: ownerId,
      entity_public_id: after?.public_id || after?.publicId || before?.public_id || before?.publicId || null,
      event_type: eventType,
      note: note ?? null,
      before_value: before ?? null,
      after_value: after ?? null,
      source: safeSource(source),
      ...eventActorFields(actor, source),
    });
    if (error) {
      if (STRICT_AUDIT) throw new Error(`Audit event failed: ${error.message}`);
      console.error("task_events insert failed (non-fatal):", error.message);
    }
  }

  async function searchTasks(query) {
    const ownerId = await getOwnerId();
    const readableMatch = String(query || "").match(/\bT\s*S[\s_#-]*[1-9][0-9]*\b/i);
    const readable = readableMatch ? normalizeReadableId(readableMatch[0], "task") : null;
    if (readable) {
      const { data, error } = await bounded(tasksSelect().eq("owner_id", ownerId).eq("public_id", readable.publicId)).maybeSingle();
      if (error) throw new Error(error.message);
      return data ? [{ ...sbRowToTask(data), confidence: 1 }] : [];
    }
    const words = String(query || "").toLowerCase().split(/\s+/).filter(Boolean);
    const { data, error } = await bounded(tasksSelect().eq("owner_id", ownerId).order("updated_at", { ascending: false }).limit(200));
    if (error) throw new Error(error.message);
    return (data || [])
      .map(sbRowToTask)
      .map((t) => {
        const text = `${t.title} ${t.description || ""} ${t.stream || ""} ${t.project || ""}`.toLowerCase();
        const matches = words.filter((w) => text.includes(w)).length;
        return { ...t, confidence: Number((matches / Math.max(words.length, 1)).toFixed(2)) };
      })
      .filter((t) => t.confidence > 0)
      .sort((a, b) => b.confidence - a.confidence);
  }

  async function getTask(id) {
    const ownerId = await getOwnerId();
    const resolvedId = await resolveTaskId(id, ownerId);
    if (!resolvedId) return { task: null, events: [] };
    const { data, error } = await tasksSelect().eq("id", resolvedId).eq("owner_id", ownerId).maybeSingle();
    if (error) throw new Error(error.message);
    const { data: events } = await supabase
      .from("task_events")
      .select("*")
      .eq("task_id", resolvedId)
      .eq("owner_id", ownerId)
      .order("created_at", { ascending: false });
    return { task: sbRowToTask(data), events: events || [] };
  }

  async function getTimeline(id) {
    const ownerId = await getOwnerId();
    const resolvedId = await resolveTaskId(id, ownerId);
    if (!resolvedId) return null;
    const { data, error } = await supabase
      .from("task_events")
      .select("*")
      .eq("task_id", resolvedId)
      .eq("owner_id", ownerId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return data || [];
  }

  async function createTask(input, source, actor = null) {
    const ownerId = await getOwnerId();
    const warnings = [];
    const dueAt = normalizeDueAt(input.due_at ?? input.due_date);
    const streamPatch = await streamPatchForArea(input, warnings);
    const stream_id =
      input.stream_id !== undefined ? input.stream_id
        : "stream_id" in streamPatch ? streamPatch.stream_id
          : null;
    const { data, error } = await supabase
      .from("tasks")
      .insert({
        owner_id: ownerId,
        title: input.title,
        description: input.description ?? null,
        status: input.status || "todo",
        priority: (input.priority || "medium").toLowerCase(),
        due_at: dueAt,
        effort_minutes: input.effort_minutes ?? input.effortMinutes ?? null,
        stream_id,
        project_id: input.project_id ?? null,
        goal_id: input.goal_id ?? null,
        flexibility: input.flexibility || "flexible",
      })
      .select(SB_TASK_SELECT)
      .single();
    if (error) throw new Error(error.message);
    const task = sbRowToTask(data);
    await sbEvent(task.id, ownerId, "created", input.note || "Task created", null, task, source, actor);
    if (warnings.length) task.warnings = warnings;
    return task;
  }

  async function updateTask(id, changes = {}, note, source, actor = null) {
    // Service-role bypasses RLS, so scope every mutation to the owner explicitly.
    const ownerId = await getOwnerId();
    const resolvedId = await resolveTaskId(id, ownerId);
    if (!resolvedId) return null;
    const { data: beforeRow } = await bounded(tasksSelect().eq("id", resolvedId).eq("owner_id", ownerId)).maybeSingle();
    if (!beforeRow) return null;
    const before = sbRowToTask(beforeRow);
    const warnings = [];
    // Destructure known fields; anything left in `unknown` is reported, never applied.
    const {
      event_type: eventType, note: changeNote, due_date: dueDate, area, stream,
      status, priority, title, description, due_at: dueAtIn, stream_id, streamId,
      project_id, projectId, goal_id, goalId, assignee_id, assigneeId,
      effort_minutes: effortMinutesIn, effortMinutes, review_requested_action,
      reviewRequestedAction, review_note, reviewNote, review_requested_at,
      reviewRequestedAt, reviewed_at, reviewedAt, reviewed_by_user_id,
      reviewedByUserId, completed_by_person_id, completedByPersonId,
      completed_by_agent_key, completedByAgentKey,
      ...unknown
    } = changes;
    const patch = { updated_at: new Date().toISOString() };
    if (status) patch.status = status === "progress" ? "in_progress" : status;
    if (priority) patch.priority = String(priority).toLowerCase();
    if (title) patch.title = title;
    if (description !== undefined) patch.description = description;
    // Prefer an explicit due_at (null clears it); only derive from a bare due_date when absent.
    if (dueAtIn !== undefined) patch.due_at = dueAtIn === null ? null : normalizeDueAt(dueAtIn);
    else if (dueDate) patch.due_at = normalizeDueAt(dueDate);
    if (project_id !== undefined) patch.project_id = project_id;
    if (projectId !== undefined) patch.project_id = projectId;
    if (goal_id !== undefined) patch.goal_id = goal_id;
    if (goalId !== undefined) patch.goal_id = goalId;
    if (stream_id !== undefined) patch.stream_id = stream_id;
    if (streamId !== undefined) patch.stream_id = streamId;
    if (assignee_id !== undefined) patch.assignee_id = assignee_id;
    if (assigneeId !== undefined) patch.assignee_id = assigneeId;
    if (effortMinutesIn !== undefined) patch.effort_minutes = effortMinutesIn;
    if (effortMinutes !== undefined) patch.effort_minutes = effortMinutes;
    if (review_requested_action !== undefined) patch.review_requested_action = review_requested_action;
    if (reviewRequestedAction !== undefined) patch.review_requested_action = reviewRequestedAction;
    if (review_note !== undefined) patch.review_note = review_note;
    if (reviewNote !== undefined) patch.review_note = reviewNote;
    if (review_requested_at !== undefined) patch.review_requested_at = review_requested_at;
    if (reviewRequestedAt !== undefined) patch.review_requested_at = reviewRequestedAt;
    if (reviewed_at !== undefined) patch.reviewed_at = reviewed_at;
    if (reviewedAt !== undefined) patch.reviewed_at = reviewedAt;
    if (reviewed_by_user_id !== undefined) patch.reviewed_by_user_id = reviewed_by_user_id;
    if (reviewedByUserId !== undefined) patch.reviewed_by_user_id = reviewedByUserId;
    if (completed_by_person_id !== undefined) patch.completed_by_person_id = completed_by_person_id;
    if (completedByPersonId !== undefined) patch.completed_by_person_id = completedByPersonId;
    if (completed_by_agent_key !== undefined) patch.completed_by_agent_key = completed_by_agent_key;
    if (completedByAgentKey !== undefined) patch.completed_by_agent_key = completedByAgentKey;
    // area/stream → stream_id (code-only area wiring); explicit stream_id above wins.
    const streamPatch = await streamPatchForArea({ area, stream }, warnings);
    if ("stream_id" in streamPatch && stream_id === undefined && streamId === undefined) patch.stream_id = streamPatch.stream_id;
    for (const k of Object.keys(unknown)) warnings.push(`unsupported field "${k}" ignored`);
    const { data, error } = await supabase
      .from("tasks")
      .update(patch)
      .eq("id", resolvedId)
      .eq("owner_id", ownerId)
      .select(SB_TASK_SELECT)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return null;
    const after = sbRowToTask(data);
    await sbEvent(resolvedId, ownerId, eventType || "updated", note ?? changeNote ?? "Task updated", before, after, source, actor);
    if (warnings.length) after.warnings = warnings;
    return after;
  }

  async function getGoals(scope) {
    const ownerId = await getOwnerId();
    const { data, error } = await supabase.from("goals").select("*, area:areas(kind)").eq("owner_id", ownerId);
    if (error) throw new Error(error.message);
    const goals = (data || []).map(goalResponse);
    return scope ? goals.filter((g) => g.area?.kind === scope) : goals;
  }

  async function getGoal(id) {
    const ownerId = await getOwnerId();
    const resolvedId = await resolveGoalId(id, ownerId);
    if (!resolvedId) return null;
    const [{ data: goal, error }, { data: events, error: eventsError }, plan] = await Promise.all([
      supabase.from("goals_with_rollup").select("*, area:areas(kind)").eq("id", resolvedId).eq("owner_id", ownerId).maybeSingle(),
      supabase.from("goal_events").select("*").eq("goal_id", resolvedId).eq("owner_id", ownerId).order("created_at", { ascending: false }),
      getGoalPlan(resolvedId),
    ]);
    if (error) throw new Error(error.message);
    if (eventsError) throw new Error(eventsError.message);
    return goal ? { goal: goalResponse(goal), events: events || [], plan } : null;
  }

  async function updateGoal(id, changes = {}, note, source, actor = null) {
    const ownerId = await getOwnerId();
    const resolvedId = await resolveGoalId(id, ownerId);
    if (!resolvedId) return null;
    const { data: before, error: beforeError } = await supabase
      .from("goals")
      .select("*")
      .eq("id", resolvedId)
      .eq("owner_id", ownerId)
      .maybeSingle();
    if (beforeError) throw new Error(beforeError.message);
    if (!before) return null;

    const patch = { updated_at: new Date().toISOString() };
    if (changes.title !== undefined && changes.title !== null && String(changes.title).trim()) patch.title = String(changes.title).trim();
    if (changes.metric !== undefined) patch.metric = changes.metric;
    if (changes.current_value !== undefined) patch.current_value = changes.current_value;
    if (changes.currentValue !== undefined) patch.current_value = changes.currentValue;
    if (changes.target_value !== undefined) patch.target_value = changes.target_value;
    if (changes.targetValue !== undefined) patch.target_value = changes.targetValue;
    if (changes.target_date !== undefined) patch.target_date = changes.target_date;
    if (changes.targetDate !== undefined) patch.target_date = changes.targetDate;
    if (changes.tags !== undefined) patch.tags = Array.isArray(changes.tags) ? changes.tags : [];
    if (changes.stream_id !== undefined) patch.stream_id = changes.stream_id;
    if (changes.streamId !== undefined) patch.stream_id = changes.streamId;
    if (changes.project_id !== undefined) patch.project_id = changes.project_id;
    if (changes.projectId !== undefined) patch.project_id = changes.projectId;
    if (changes.progress_mode !== undefined && ["metric", "task"].includes(changes.progress_mode)) patch.progress_mode = changes.progress_mode;
    if (changes.progressMode !== undefined && ["metric", "task"].includes(changes.progressMode)) patch.progress_mode = changes.progressMode;

    const { data, error } = await supabase
      .from("goals")
      .update(patch)
      .eq("id", resolvedId)
      .eq("owner_id", ownerId)
      .select("*")
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return null;
    const after = goalResponse(data);
    const { error: eventError } = await supabase.from("goal_events").insert({
      owner_id: ownerId,
      goal_id: resolvedId,
      entity_public_id: data.public_id,
      event_type: "updated",
      note: note || "Goal updated.",
      before_value: before,
      after_value: data,
      actor_user_id: actor?.user_id || null,
      actor_agent_key: actorAgentKey(actor),
      actor_name: readableActorName(actor),
      actor_role: actor?.role || null,
      actor_source: safeSource(source),
      source: safeSource(source),
    });
    if (eventError) {
      if (STRICT_AUDIT) throw new Error(`goal event failed: ${eventError.message}`);
      console.error("goal_events insert failed (non-fatal):", eventError.message);
    }
    console.log(`goal updated via ${safeSource(source)}: ${data.public_id || resolvedId}${note ? ` (${note})` : ""}`);
    return { ...after, before };
  }

  async function deleteGoal(id, note, source) {
    const ownerId = await getOwnerId();
    const resolvedId = await resolveGoalId(id, ownerId);
    if (!resolvedId) return null;
    const { data: goal, error: loadError } = await supabase
      .from("goals")
      .select("*")
      .eq("id", resolvedId)
      .eq("owner_id", ownerId)
      .maybeSingle();
    if (loadError) throw new Error(loadError.message);
    if (!goal) return null;

    const [{ error: taskError }, { error: milestoneError }] = await Promise.all([
      supabase.from("tasks").update({ goal_id: null, updated_at: new Date().toISOString() }).eq("goal_id", resolvedId).eq("owner_id", ownerId),
      supabase.from("milestones").update({ goal_id: null, updated_at: new Date().toISOString() }).eq("goal_id", resolvedId).eq("owner_id", ownerId),
    ]);
    if (taskError) throw new Error(taskError.message);
    if (milestoneError) throw new Error(milestoneError.message);

    const { error } = await supabase.from("goals").delete().eq("id", resolvedId).eq("owner_id", ownerId);
    if (error) throw new Error(error.message);
    console.log(`goal deleted via ${safeSource(source)}: ${goal.public_id || resolvedId}${note ? ` (${note})` : ""}`);
    return { deleted: true, id: resolvedId, publicId: goal.public_id, title: goal.title };
  }

  async function getProject(id) {
    const { data: project } = await supabase.from("projects").select("*").eq("id", id).maybeSingle();
    const { data: tasks } = await tasksSelect().eq("project_id", id);
    return { project: project || null, tasks: (tasks || []).map(sbRowToTask) };
  }

  async function getToday(date) {
    // Default to today (local TZ). Half-open [day 00:00 local, next day 00:00 local).
    // perf: tasks.due_at is unindexed — add an index for scale (no migration here).
    const day = date || todayLocalDate();
    const start = dueAtFromLocalDate(day, DEFAULT_TZ_OFFSET_MINUTES, 0, 0);
    const end = dueAtFromLocalDate(addDaysLocal(day, 1), DEFAULT_TZ_OFFSET_MINUTES, 0, 0);
    const { data, error } = await bounded(
      tasksSelect().gte("due_at", start).lt("due_at", end).order("due_at", { ascending: true }),
    );
    if (error) throw new Error(error.message);
    return (data || []).map(sbRowToTask);
  }

  async function getWeek(date) {
    const [tasks, goals, proposals] = await Promise.all([
      bounded(tasksSelect()),
      bounded(supabase.from("goals").select("*")),
      bounded(supabase.from("brain_proposals").select("*")),
    ]);
    return {
      date: date || null,
      tasks: (tasks.data || []).map(sbRowToTask),
      goals: (goals.data || []).map(goalResponse),
      proposals: proposals.data || [],
    };
  }

  async function createProposal(input, source) {
    const ownerId = await getOwnerId();
    const { data, error } = await supabase
      .from("brain_proposals")
      .insert({
        owner_id: ownerId,
        title: input.title || "Adjust schedule",
        reason: input.reason || "Schedule adjustment requested",
        changes: input.changes || [],
        status: "pending",
        source: safeSource(source),
      })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return data;
  }

  async function findLegacyProposalTask(ownerId, text) {
    const uuid = String(text || "").match(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i)?.[0];
    if (uuid) {
      const { data, error } = await bounded(tasksSelect().eq("owner_id", ownerId).eq("id", uuid)).maybeSingle();
      if (error) throw new Error(error.message);
      if (data) return sbRowToTask(data);
    }

    const shortId = String(text || "").match(/\b[0-9a-f]{8,12}\b/i)?.[0]?.toLowerCase();
    if (!shortId) return null;
    const { data, error } = await bounded(tasksSelect().eq("owner_id", ownerId).limit(300));
    if (error) throw new Error(error.message);
    return (data || []).map(sbRowToTask).find((task) => task.id.toLowerCase().startsWith(shortId)) || null;
  }

  async function legacyProposalPatch(ownerId, proposal) {
    const changes = Array.isArray(proposal.changes) ? proposal.changes.filter((c) => typeof c === "string") : [];
    const text = [proposal.title, proposal.reason, ...changes].join("\n");
    const task = await findLegacyProposalTask(ownerId, text);
    if (!task) return null;

    const patch = {};
    const dueAt = parseLegacyProposalDueAt(text);
    const status = parseLegacyProposalStatus(text) ?? (dueAt && task.status === "skipped" ? "todo" : null);
    const priority = parseLegacyProposalPriority(text);
    if (dueAt) patch.due_at = dueAt;
    if (status) patch.status = status === "progress" ? "in_progress" : status;
    if (priority) patch.priority = priority.toLowerCase();
    if (Object.keys(patch).length === 0) return null;

    return {
      taskId: task.id,
      patch,
      label: `Apply legacy Brain proposal to ${task.title}`,
    };
  }

  async function decideProposal(id, decision) {
    if (decision !== "approved" && decision !== "rejected") {
      throw new Error(`Invalid decision "${decision}" (expected "approved" or "rejected").`);
    }
    const ownerId = await getOwnerId();
    const { data: beforeProposal, error: loadError } = await supabase
      .from("brain_proposals")
      .select("*")
      .eq("id", id)
      .eq("owner_id", ownerId)
      .maybeSingle();
    if (loadError) throw new Error(loadError.message);
    if (!beforeProposal) return null;
    if (decision === "approved") {
      let appliedStructuredChange = false;
      for (const change of beforeProposal.changes || []) {
        if (change && typeof change === "object" && change.type === "task_patch" && change.taskId) {
          appliedStructuredChange = true;
          const rawPatch = change.patch || {};
          const patch = {};
          if (typeof rawPatch.title === "string" && rawPatch.title.trim()) patch.title = rawPatch.title.trim();
          if (rawPatch.description !== undefined) patch.description = rawPatch.description;
          if (rawPatch.status !== undefined) {
            if (rawPatch.status === "progress" || rawPatch.status === "in_progress") patch.status = "in_progress";
            else if (["todo", "done", "blocked", "skipped"].includes(rawPatch.status)) patch.status = rawPatch.status;
          }
          if (typeof rawPatch.priority === "string") patch.priority = rawPatch.priority.toLowerCase();
          if (rawPatch.dueAt !== undefined || rawPatch.due_at !== undefined) {
            patch.due_at = rawPatch.dueAt ?? rawPatch.due_at;
          }
          if (rawPatch.effortMinutes !== undefined || rawPatch.effort_minutes !== undefined) {
            patch.effort_minutes = rawPatch.effortMinutes ?? rawPatch.effort_minutes;
          }
          if (rawPatch.assigneeId !== undefined || rawPatch.assignee_id !== undefined) {
            patch.assignee_id = rawPatch.assigneeId ?? rawPatch.assignee_id;
          }
          if (rawPatch.stream_id !== undefined) patch.stream_id = rawPatch.stream_id;
          if (rawPatch.project_id !== undefined) patch.project_id = rawPatch.project_id;
          if (rawPatch.goal_id !== undefined) patch.goal_id = rawPatch.goal_id;
          await updateTask(
            change.taskId,
            {
              ...patch,
              event_type: "proposal_applied",
            },
            `Applied Brain suggestion ${id}: ${change.label || "Task update"}`,
            "mcp",
          );
        }
      }
      if (!appliedStructuredChange) {
        const legacy = await legacyProposalPatch(ownerId, beforeProposal);
        if (legacy) {
          await updateTask(
            legacy.taskId,
            {
              ...legacy.patch,
              event_type: "proposal_applied",
            },
            `Applied Brain suggestion ${id}: ${legacy.label}`,
            "mcp",
          );
        }
      }
    }
    const { data, error } = await supabase
      .from("brain_proposals")
      .update({ status: decision, decided_at: new Date().toISOString() })
      .eq("id", id)
      .eq("owner_id", ownerId)
      .select("*")
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data || null;
  }

  async function capture(raw, source, actor = null) {
    const text = String(raw || "").trim();
    const lower = text.toLowerCase();
    const related = await searchTasks(text);
    if (lower.includes("payment") && lower.includes("trip") && related.length) {
      return {
        action: "duplicate_warning",
        message: "Related work already exists. Add a note or reopen the existing task instead of creating a duplicate.",
        related_tasks: related,
      };
    }
    if ((lower.includes("gym") || lower.includes("workout")) && (lower.includes("postpone") || lower.includes("tomorrow"))) {
      const proposal = await createProposal(
        {
          title: "Adjust this week's training plan",
          reason: text,
          changes: ["Preserve a recovery day", "Move the workout to the next valid slot", "Review downstream training load"],
        },
        source,
      );
      return { action: "proposal_created", proposal };
    }
    const parsed = parseCapture(text, DEFAULT_TZ_OFFSET_MINUTES);
    const task = await createTask(
      {
        title: parsed.title,
        due_at: parsed.due_at,
        priority: parsed.priority,
        area: parsed.area,
        stream: parsed.stream,
        note: `Captured: ${text}`,
      },
      source,
      actor,
    );
    return { action: "task_created", task, parsed };
  }

  async function context(query, depth) {
    const all = await searchTasks(query || "");
    const tasks = all.slice(0, depth === "deep" ? 20 : depth === "standard" ? 10 : 5);
    const ids = tasks.map((t) => t.id);
    let events = [];
    if (ids.length) {
      const { data } = await supabase
        .from("task_events")
        .select("*")
        .in("task_id", ids)
        .order("created_at", { ascending: false })
        .limit(12);
      events = data || [];
    }
    return {
      query,
      generated_at: now(),
      depth,
      tasks,
      events,
      sources: tasks.map((t) => ({ type: "task", id: t.id, confidence: t.confidence })),
    };
  }

  async function listTasks() {
    const { data, error } = await bounded(tasksSelect().order("updated_at", { ascending: false }));
    if (error) throw new Error(error.message);
    return (data || []).map(sbRowToTask);
  }

  async function getAgents() {
    const ownerId = await getOwnerId();
    const full = await supabase
      .from("people")
      .select("*")
      .eq("owner_id", ownerId)
      .eq("kind", "agent")
      .order("name", { ascending: true });
    if (!full.error) return (full.data || []).map(normalizePersonRow);
    if (!isMissingPeopleAgentColumns(full.error)) throw new Error(full.error.message);

    const { data, error } = await supabase
      .from("people")
      .select("id,owner_id,name,role,notes,follow_up_at,created_at")
      .eq("owner_id", ownerId)
      .or("role.ilike.Agent%,name.ilike.%Agent%")
      .order("name", { ascending: true });
    if (error) throw new Error(error.message);
    return (data || []).map(normalizePersonRow);
  }

  async function resolveAgent(agentKey) {
    const ownerId = await getOwnerId();
    const key = String(agentKey || "").trim();
    if (!key) throw new Error("agent_key is required.");
    const full = await supabase
      .from("people")
      .select("*")
      .eq("owner_id", ownerId)
      .eq("kind", "agent")
      .eq("agent_key", key)
      .maybeSingle();
    if (!full.error && full.data) return normalizePersonRow(full.data);
    if (full.error && !isMissingPeopleAgentColumns(full.error)) throw new Error(full.error.message);

    const { data, error } = await supabase
      .from("people")
      .select("id,owner_id,name,role,notes,follow_up_at,created_at")
      .eq("owner_id", ownerId)
      .or("role.ilike.Agent%,name.ilike.%Agent%")
      .limit(200);
    if (error) throw new Error(error.message);
    const match = (data || []).map(normalizePersonRow).find((person) => person.agent_key === key);
    if (!match) throw new Error(`Agent not found: ${key}`);
    return match;
  }

  async function getAgent(agentKey) {
    const agent = await resolveAgent(agentKey);
    const tasks = await getAgentTasks(agent.agent_key);
    return { agent, tasks };
  }

  async function getAgentTasks(agentKey, status = "active") {
    const agent = await resolveAgent(agentKey);
    let query = tasksSelect().eq("assignee_id", agent.id).order("due_at", { ascending: true, nullsFirst: false });
    if (status === "active") query = query.not("status", "in", "(done,skipped)");
    else if (status && status !== "all") query = query.eq("status", status === "progress" ? "in_progress" : status);
    const { data, error } = await bounded(query);
    if (error) throw new Error(error.message);
    return { agent, tasks: (data || []).map(sbRowToTask) };
  }

  async function assignTaskToAgent(taskId, agentKey, note, source, actor = null) {
    const agent = await resolveAgent(agentKey);
    const task = await updateTask(
      taskId,
      { assignee_id: agent.id, event_type: "assigned_to_agent" },
      note || `Assigned to ${agent.name}`,
      source,
      actor,
    );
    if (!task) throw new Error(`Task not found: ${taskId}`);
    return { agent, task };
  }

  async function assignTaskToPerson(taskId, assigneeId, note, source, actor = null) {
    const task = await updateTask(
      taskId,
      { assignee_id: assigneeId ?? null, event_type: "assigned" },
      note || (assigneeId ? "Assigned task." : "Task unassigned."),
      source,
      actor,
    );
    if (!task) throw new Error(`Task not found: ${taskId}`);
    return { task };
  }

  async function requestTaskReview(taskId, action = "complete", note, source, actor = null) {
    const normalizedAction = action === "skip" ? "skip" : "complete";
    const task = await updateTask(
      taskId,
      {
        status: "review",
        review_requested_action: normalizedAction,
        review_note: note || null,
        review_requested_at: new Date().toISOString(),
        reviewed_at: null,
        reviewed_by_user_id: null,
        completed_by_agent_key: actorAgentKey(actor),
        event_type: normalizedAction === "skip" ? "skip_requested" : "completion_requested",
      },
      note || `${normalizedAction} requested for owner review.`,
      source,
      actor,
    );
    if (!task) throw new Error(`Task not found: ${taskId}`);
    return task;
  }

  async function approveTaskReview(taskId, note, source, actor = null) {
    const current = await getTask(taskId);
    const task = current?.task;
    if (!task) throw new Error(`Task not found: ${taskId}`);
    const finalStatus = task.review_requested_action === "skip" || task.reviewRequestedAction === "skip" ? "skipped" : "done";
    const updated = await updateTask(
      taskId,
      {
        status: finalStatus,
        review_requested_action: null,
        review_note: null,
        reviewed_at: new Date().toISOString(),
        reviewed_by_user_id: actor?.user_id || actor?.userId || null,
        completed_by_person_id: finalStatus === "done" ? task.assignee_id ?? null : null,
        completed_by_agent_key: task.completed_by_agent_key ?? null,
        event_type: finalStatus === "done" ? "review_approved_completed" : "review_approved_skipped",
      },
      note || "Owner approved review request.",
      source,
      actor,
    );
    if (!updated) throw new Error(`Task not found: ${taskId}`);
    return updated;
  }

  async function sendBackTask(taskId, note, source, actor = null) {
    const task = await updateTask(
      taskId,
      {
        status: "progress",
        review_requested_action: null,
        review_note: note || null,
        reviewed_at: new Date().toISOString(),
        reviewed_by_user_id: actor?.user_id || actor?.userId || null,
        event_type: "review_sent_back",
      },
      note || "Sent back for more work.",
      source,
      actor,
    );
    if (!task) throw new Error(`Task not found: ${taskId}`);
    return task;
  }

  async function agentUpdateTask(taskId, agentKey, input = {}, source, actor = null) {
    const agent = await resolveAgent(agentKey);
    const ownerId = await getOwnerId();
    const resolvedId = await resolveTaskId(taskId, ownerId);
    if (!resolvedId) throw new Error(`Task not found: ${taskId}`);
    const assigned = await supabase.from("tasks").select("id,assignee_id").eq("id", resolvedId).eq("owner_id", ownerId).maybeSingle();
    if (assigned.error) throw new Error(assigned.error.message);
    if (!assigned.data || (!canAgentUseCapability(actor, "task:manage_all") && assigned.data.assignee_id !== agent.id)) {
      throw new Error("This agent may only manage tasks assigned to itself.");
    }
    const statusUpdate = await supabase
      .from("people")
      .update({ status: input.agentStatus || "working", last_seen_at: new Date().toISOString() })
      .eq("id", agent.id)
      .eq("owner_id", ownerId);
    if (statusUpdate.error && !isMissingPeopleAgentColumns(statusUpdate.error)) throw new Error(statusUpdate.error.message);
    const task = await updateTask(
      resolvedId,
      {
        ...(input.status ? { status: input.status } : {}),
        ...(input.changes || {}),
        event_type: input.eventType || "agent_progress",
      },
      input.note || input.summary || `${agent.name} updated progress.`,
      source,
      actor,
    );
    if (!task) throw new Error(`Task not found: ${taskId}`);
    return { agent: { ...agent, status: input.agentStatus || "working" }, task };
  }

  async function agentCheckin(agentKey, status, note) {
    const agent = await resolveAgent(agentKey);
    const ownerId = await getOwnerId();
    const nextStatus = ["idle", "working", "blocked", "offline"].includes(status) ? status : "idle";
    const full = await supabase
      .from("people")
      .update({
        status: nextStatus,
        notes: note ? [agent.notes, note].filter(Boolean).join("\n\n") : agent.notes,
        last_seen_at: new Date().toISOString(),
      })
      .eq("id", agent.id)
      .eq("owner_id", ownerId)
      .select("*")
      .single();
    if (!full.error) return normalizePersonRow(full.data);
    if (!isMissingPeopleAgentColumns(full.error)) throw new Error(full.error.message);

    const { data, error } = await supabase
      .from("people")
      .update({
        notes: note ? [agent.notes, `Status: ${nextStatus}. ${note}`].filter(Boolean).join("\n\n") : agent.notes,
      })
      .eq("id", agent.id)
      .eq("owner_id", ownerId)
      .select("id,owner_id,name,role,notes,follow_up_at,created_at")
      .single();
    if (error) throw new Error(error.message);
    return { ...normalizePersonRow(data), status: nextStatus, last_seen_at: new Date().toISOString() };
  }

  async function workspaceEvent(ownerId, proposalId, eventType, note, source, after = null, actor = null) {
    const { error } = await supabase.from("workspace_events").insert({
      owner_id: ownerId,
      proposal_id: proposalId,
      event_type: eventType,
      note: note ?? null,
      after_value: after,
      source: safeSource(source),
      ...eventActorFields(actor, source),
    });
    if (error) {
      if (STRICT_AUDIT) throw new Error(`Workspace event failed: ${error.message}`);
      console.error("workspace_events insert failed (non-fatal):", error.message);
    }
  }

  async function workspaceGetProposal(id) {
    const ownerId = await getOwnerId();
    const { data: proposal, error } = await supabase
      .from("workspace_proposals")
      .select("*")
      .eq("id", id)
      .eq("owner_id", ownerId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!proposal) return null;
    const [items, comments, events] = await Promise.all([
      supabase.from("workspace_proposal_items").select("*").eq("proposal_id", id).eq("owner_id", ownerId).order("sort_order", { ascending: true }),
      supabase.from("workspace_comments").select("*").eq("proposal_id", id).eq("owner_id", ownerId).order("created_at", { ascending: true }),
      supabase.from("workspace_events").select("*").eq("proposal_id", id).eq("owner_id", ownerId).order("created_at", { ascending: true }),
    ]);
    if (items.error) throw new Error(items.error.message);
    if (comments.error) throw new Error(comments.error.message);
    if (events.error) throw new Error(events.error.message);
    return { ...proposal, items: items.data || [], comments: comments.data || [], events: events.data || [] };
  }

  async function workspaceGetProposals(status) {
    const ownerId = await getOwnerId();
    let query = supabase
      .from("workspace_proposals")
      .select("*")
      .eq("owner_id", ownerId)
      .order("updated_at", { ascending: false })
      .limit(100);
    if (status) query = query.eq("status", status);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return Promise.all((data || []).map((proposal) => workspaceGetProposal(proposal.id)));
  }

  function workspacePriority(value) {
    const lower = String(value || "medium").toLowerCase();
    return lower === "high" || lower === "low" ? lower : "medium";
  }

  async function workspaceCreateProposal(input = {}, source = "mcp", actor = null) {
    const ownerId = await getOwnerId();
    const streamId = input.stream_id || input.streamId || null;
    let metadata = input.metadata && typeof input.metadata === "object" ? input.metadata : {};
    if (streamId) {
      const knowledge = await ensureStreamKnowledge(streamId, source);
      metadata = {
        ...metadata,
        stream_knowledge_id: knowledge.id,
        stream_knowledge_version: knowledge.version,
      };
    }
    const { data, error } = await supabase
      .from("workspace_proposals")
      .insert({
        owner_id: ownerId,
        title: input.title || "Untitled workspace proposal",
        summary: input.summary || "",
        status: "needs_review",
        priority: workspacePriority(input.priority),
        source_agent_key: input.source_agent_key || input.sourceAgentKey || null,
        source_channel: safeSource(input.source_channel || input.sourceChannel || source),
        area: input.area || "work",
        stream_id: streamId,
        project_id: input.project_id || input.projectId || null,
        client_name: input.client_name || input.clientName || null,
        product_name: input.product_name || input.productName || null,
        impact: input.impact || null,
        evidence: Array.isArray(input.evidence) ? input.evidence : [],
        risks: Array.isArray(input.risks) ? input.risks : [],
        plan_md: input.plan_md || input.planMd || null,
        expected_outcome: input.expected_outcome || input.expectedOutcome || null,
        metadata,
      })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    const items = Array.isArray(input.items) ? input.items : [];
    if (items.length) {
      const { error: itemError } = await supabase.from("workspace_proposal_items").insert(items.map((item, index) => ({
        owner_id: ownerId,
        proposal_id: data.id,
        title: item.title,
        description: item.description || null,
        priority: workspacePriority(item.priority || input.priority),
        effort_minutes: item.effort_minutes ?? item.effortMinutes ?? null,
        suggested_assignee_id: item.suggested_assignee_id || item.suggestedAssigneeId || null,
        suggested_agent_key: item.suggested_agent_key || item.suggestedAgentKey || null,
        stream_id: item.stream_id || item.streamId || data.stream_id,
        project_id: item.project_id || item.projectId || data.project_id,
        goal_id: item.goal_id || item.goalId || null,
        tags: Array.isArray(item.tags) ? item.tags : [],
        sort_order: item.sort_order ?? item.sortOrder ?? index,
      })));
      if (itemError) throw new Error(itemError.message);
    }
    await workspaceEvent(ownerId, data.id, "created", "Workspace proposal created", source, null, actor);
    return workspaceGetProposal(data.id);
  }

  async function workspaceAddComment(id, body, authorAgentKey, source = "mcp", actor = null) {
    const ownerId = await getOwnerId();
    const author = authorActorFields({
      ...(actor || {}),
      agent_key: authorAgentKey || actorAgentKey(actor),
    });
    const { error } = await supabase.from("workspace_comments").insert({
      owner_id: ownerId,
      proposal_id: id,
      ...author,
      body: String(body || "").trim(),
      source: safeSource(source),
    });
    if (error) throw new Error(error.message);
    await supabase.from("workspace_proposals").update({ updated_at: new Date().toISOString() }).eq("id", id).eq("owner_id", ownerId);
    await workspaceEvent(ownerId, id, "commented", body, source, null, actor);
    return workspaceGetProposal(id);
  }

  async function workspaceUpdateProposal(id, changes = {}, source = "mcp", actor = null) {
    const ownerId = await getOwnerId();
    const current = await workspaceGetProposal(id);
    if (!current) return null;
    const patch = { updated_at: new Date().toISOString() };
    for (const [from, to] of [
      ["title", "title"], ["summary", "summary"], ["status", "status"], ["priority", "priority"],
      ["source_agent_key", "source_agent_key"], ["sourceAgentKey", "source_agent_key"],
      ["area", "area"], ["stream_id", "stream_id"], ["streamId", "stream_id"],
      ["project_id", "project_id"], ["projectId", "project_id"],
      ["client_name", "client_name"], ["clientName", "client_name"],
      ["product_name", "product_name"], ["productName", "product_name"],
      ["impact", "impact"], ["evidence", "evidence"], ["risks", "risks"],
      ["plan_md", "plan_md"], ["planMd", "plan_md"],
      ["expected_outcome", "expected_outcome"], ["expectedOutcome", "expected_outcome"],
      ["metadata", "metadata"],
    ]) {
      if (changes[from] !== undefined) patch[to] = from === "priority" ? workspacePriority(changes[from]) : changes[from];
    }
    const { error } = await supabase.from("workspace_proposals").update(patch).eq("id", id).eq("owner_id", ownerId);
    if (error) throw new Error(error.message);
    if (Array.isArray(changes.items) && changes.items.length) {
      const { count, error: countError } = await supabase
        .from("workspace_proposal_items")
        .select("id", { count: "exact", head: true })
        .eq("proposal_id", id)
        .eq("owner_id", ownerId);
      if (countError) throw new Error(countError.message);
      const offset = count || 0;
      const { error: itemError } = await supabase.from("workspace_proposal_items").insert(changes.items.map((item, index) => ({
        owner_id: ownerId,
        proposal_id: id,
        title: item.title,
        description: item.description || null,
        priority: workspacePriority(item.priority || patch.priority),
        effort_minutes: item.effort_minutes ?? item.effortMinutes ?? null,
        suggested_assignee_id: item.suggested_assignee_id || item.suggestedAssigneeId || null,
        suggested_agent_key: item.suggested_agent_key || item.suggestedAgentKey || null,
        stream_id: item.stream_id || item.streamId || patch.stream_id || current.stream_id || null,
        project_id: item.project_id || item.projectId || patch.project_id || current.project_id || null,
        goal_id: item.goal_id || item.goalId || null,
        tags: Array.isArray(item.tags) ? item.tags : [],
        sort_order: offset + index,
      })));
      if (itemError) throw new Error(itemError.message);
    }
    await workspaceEvent(ownerId, id, "updated", changes.note || "Workspace proposal updated", source, patch, actor);
    return workspaceGetProposal(id);
  }

  async function workspaceSetStatus(id, status, note, source = "mcp", actor = null) {
    const valid = ["needs_review", "discussing", "approved", "rejected", "converted"];
    if (!valid.includes(status)) throw new Error(`Invalid workspace status "${status}".`);
    const ownerId = await getOwnerId();
    const patch = { status, updated_at: new Date().toISOString() };
    if (status === "approved") patch.approved_at = patch.updated_at;
    if (status === "rejected") patch.rejected_at = patch.updated_at;
    if (status === "converted") patch.converted_at = patch.updated_at;
    const { error } = await supabase.from("workspace_proposals").update(patch).eq("id", id).eq("owner_id", ownerId);
    if (error) throw new Error(error.message);
    await workspaceEvent(ownerId, id, status, note || `Status changed to ${status}`, source, null, actor);
    return workspaceGetProposal(id);
  }

  async function resolveWorkspaceAssignee(ownerId, item) {
    if (item.suggested_assignee_id) return item.suggested_assignee_id;
    if (!item.suggested_agent_key) return null;
    try {
      const agent = await resolveAgent(item.suggested_agent_key);
      return agent.id;
    } catch {
      return null;
    }
  }

  async function workspaceConvertItems(id, itemIds = [], source = "mcp", actor = null) {
    const ownerId = await getOwnerId();
    const proposal = await workspaceGetProposal(id);
    if (!proposal) return null;
    const selected = proposal.items.filter((item) => itemIds.includes(item.id) && !item.converted_task_id);
    if (!selected.length) throw new Error("No unconverted workspace items selected.");
    const tasks = [];
    for (const item of selected) {
      const assigneeId = await resolveWorkspaceAssignee(ownerId, item);
      const { data, error } = await supabase
        .from("tasks")
        .insert({
          owner_id: ownerId,
          title: item.title,
          description: item.description,
          status: "todo",
          priority: workspacePriority(item.priority),
          due_at: null,
          effort_minutes: item.effort_minutes,
          stream_id: item.stream_id || proposal.stream_id,
          project_id: item.project_id || proposal.project_id,
          goal_id: item.goal_id,
          assignee_id: assigneeId,
          tags: Array.from(new Set([...(item.tags || []), "workspace-approved"])),
          flexibility: "flexible",
        })
        .select(SB_TASK_SELECT)
        .single();
      if (error) throw new Error(error.message);
      const task = sbRowToTask(data);
      tasks.push(task);
      await sbEvent(task.id, ownerId, "workspace_converted", `Created from workspace proposal: ${proposal.title}`, null, { proposal_id: id, item_id: item.id }, source, actor);
      const nowIso = new Date().toISOString();
      const { error: itemError } = await supabase
        .from("workspace_proposal_items")
        .update({ approved_at: nowIso, converted_task_id: task.id, updated_at: nowIso })
        .eq("id", item.id)
        .eq("owner_id", ownerId);
      if (itemError) throw new Error(itemError.message);
    }
    await workspaceSetStatus(id, "converted", `Converted ${tasks.length} item(s) into tasks.`, source, actor);
    return { proposal: await workspaceGetProposal(id), tasks };
  }

  async function streamKnowledgeEvent(ownerId, input = {}) {
    const { error } = await supabase.from("stream_knowledge_events").insert({
      owner_id: ownerId,
      stream_id: input.stream_id,
      knowledge_id: input.knowledge_id || null,
      update_proposal_id: input.update_proposal_id || null,
      event_type: input.event_type,
      note: input.note || null,
      patch_md: input.patch_md || null,
      before_version: input.before_version ?? null,
      after_version: input.after_version ?? null,
      source: safeSource(input.source),
      source_task_id: input.source_task_id || null,
      source_proposal_id: input.source_proposal_id || null,
      author_user_id: input.author_user_id || null,
      author_agent_key: input.author_agent_key || null,
      author_name: input.author_name || null,
      author_role: input.author_role || null,
    });
    if (error) {
      if (STRICT_AUDIT) throw new Error(`Stream knowledge event failed: ${error.message}`);
      console.error("stream_knowledge_events insert failed (non-fatal):", error.message);
    }
  }

  async function getStreamName(streamId, ownerId) {
    const { data, error } = await supabase
      .from("streams")
      .select("name")
      .eq("id", streamId)
      .eq("owner_id", ownerId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data?.name || "Stream";
  }

  async function ensureStreamKnowledge(streamId, source = "system") {
    const ownerId = await getOwnerId();
    const { data: existing, error: existingError } = await supabase
      .from("stream_knowledge")
      .select("*")
      .eq("owner_id", ownerId)
      .eq("stream_id", streamId)
      .maybeSingle();
    if (existingError) throw new Error(existingError.message);
    if (existing) return existing;

    const streamName = await getStreamName(streamId, ownerId);
    const body = defaultStreamKnowledgeBody(streamName);
    const { data, error } = await supabase
      .from("stream_knowledge")
      .insert({
        owner_id: ownerId,
        stream_id: streamId,
        title: `${streamName} Stream Knowledge`,
        summary: summarizeKnowledge(body),
        body_md: body,
        version: 1,
        source: safeSource(source),
      })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    await streamKnowledgeEvent(ownerId, {
      stream_id: streamId,
      knowledge_id: data.id,
      event_type: "created",
      note: "Canonical stream knowledge initialized.",
      after_version: 1,
      source,
    });
    return data;
  }

  async function getStreamKnowledge(streamId) {
    if (!streamId) throw new Error("stream_id is required.");
    const ownerId = await getOwnerId();
    const knowledge = await ensureStreamKnowledge(streamId, "system");
    const [updates, events] = await Promise.all([
      supabase
        .from("stream_knowledge_update_proposals")
        .select("*")
        .eq("owner_id", ownerId)
        .eq("stream_id", streamId)
        .eq("status", "pending")
        .order("created_at", { ascending: false }),
      supabase
        .from("stream_knowledge_events")
        .select("*")
        .eq("owner_id", ownerId)
        .eq("stream_id", streamId)
        .order("created_at", { ascending: false })
        .limit(50),
    ]);
    if (updates.error) throw new Error(updates.error.message);
    if (events.error) throw new Error(events.error.message);
    return {
      knowledge,
      pending_updates: updates.data || [],
      events: events.data || [],
      source_ids: {
        stream_id: streamId,
        knowledge_id: knowledge.id,
        version: knowledge.version,
      },
    };
  }

  async function searchStreamKnowledge(query = "", streamId = null) {
    const ownerId = await getOwnerId();
    let q = supabase
      .from("stream_knowledge")
      .select("*, stream:streams(id,name)")
      .eq("owner_id", ownerId)
      .order("updated_at", { ascending: false })
      .limit(25);
    if (streamId) q = q.eq("stream_id", streamId);
    const term = String(query || "").trim();
    if (term) q = q.or(`title.ilike.%${term}%,summary.ilike.%${term}%,body_md.ilike.%${term}%`);
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    return (data || []).map((row) => ({
      id: row.id,
      stream_id: row.stream_id,
      stream_name: row.stream?.name ?? null,
      title: row.title,
      summary: row.summary,
      version: row.version,
      updated_at: row.updated_at,
      excerpt: row.summary || String(row.body_md || "").slice(0, 320),
    }));
  }

  async function proposeStreamKnowledgeUpdate(input = {}, source = "mcp", actor = null) {
    const streamId = input.stream_id || input.streamId;
    const patchMd = String(input.patch_md || input.patchMd || "").trim();
    const reason = String(input.reason || "").trim();
    if (!streamId) throw new Error("stream_id is required.");
    if (!patchMd) throw new Error("patch_md is required.");
    if (!reason) throw new Error("reason is required.");
    const ownerId = await getOwnerId();
    const knowledge = await ensureStreamKnowledge(streamId, source);
    const author = authorActorFields({
      ...(actor || {}),
      agent_key: input.author_agent_key || input.authorAgentKey || actorAgentKey(actor),
    });
    const { data, error } = await supabase
      .from("stream_knowledge_update_proposals")
      .insert({
        owner_id: ownerId,
        stream_id: streamId,
        knowledge_id: knowledge.id,
        patch_md: patchMd,
        reason,
        source: safeSource(source),
        source_task_id: input.source_task_id || input.sourceTaskId || null,
        source_proposal_id: input.source_proposal_id || input.sourceProposalId || null,
        ...author,
      })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    await streamKnowledgeEvent(ownerId, {
      stream_id: streamId,
      knowledge_id: knowledge.id,
      update_proposal_id: data.id,
      event_type: "update_proposed",
      note: reason,
      patch_md: patchMd,
      source,
      source_task_id: input.source_task_id || input.sourceTaskId || null,
      source_proposal_id: input.source_proposal_id || input.sourceProposalId || null,
      ...author,
    });
    return data;
  }

  async function decideStreamKnowledgeUpdate(updateId, decision, source = "mcp", actor = null) {
    if (!["approved", "rejected"].includes(decision)) throw new Error("decision must be approved or rejected.");
    const ownerId = await getOwnerId();
    const { data: proposal, error: proposalError } = await supabase
      .from("stream_knowledge_update_proposals")
      .select("*")
      .eq("id", updateId)
      .eq("owner_id", ownerId)
      .maybeSingle();
    if (proposalError) throw new Error(proposalError.message);
    if (!proposal) return null;
    if (proposal.status !== "pending") return getStreamKnowledge(proposal.stream_id);

    const knowledge = await ensureStreamKnowledge(proposal.stream_id, source);
    const nowIso = new Date().toISOString();
    const { error: statusError } = await supabase
      .from("stream_knowledge_update_proposals")
      .update({ status: decision, decided_by_user_id: actor?.user_id || null, decided_at: nowIso, updated_at: nowIso })
      .eq("id", updateId)
      .eq("owner_id", ownerId);
    if (statusError) throw new Error(statusError.message);

    if (decision === "rejected") {
      await streamKnowledgeEvent(ownerId, {
        stream_id: proposal.stream_id,
        knowledge_id: knowledge.id,
        update_proposal_id: updateId,
        event_type: "update_rejected",
        note: proposal.reason,
        patch_md: proposal.patch_md,
        source,
        source_task_id: proposal.source_task_id,
        source_proposal_id: proposal.source_proposal_id,
        author_user_id: actor?.user_id || null,
        author_agent_key: actorAgentKey(actor) || proposal.author_agent_key,
        author_name: readableActorName(actor) || proposal.author_name,
        author_role: actor?.role || proposal.author_role,
      });
      return getStreamKnowledge(proposal.stream_id);
    }

    const nextVersion = Number(knowledge.version || 1) + 1;
    const nextBody = appendKnowledgePatch(knowledge.body_md, proposal.patch_md);
    const { error: updateError } = await supabase
      .from("stream_knowledge")
      .update({
        body_md: nextBody,
        summary: summarizeKnowledge(nextBody),
        version: nextVersion,
        source: safeSource(source),
        updated_by_user_id: actor?.user_id || null,
        updated_by_agent_key: actorAgentKey(actor) || proposal.author_agent_key || null,
        updated_at: nowIso,
      })
      .eq("id", knowledge.id)
      .eq("owner_id", ownerId);
    if (updateError) throw new Error(updateError.message);
    await streamKnowledgeEvent(ownerId, {
      stream_id: proposal.stream_id,
      knowledge_id: knowledge.id,
      update_proposal_id: updateId,
      event_type: "update_approved",
      note: proposal.reason,
      patch_md: proposal.patch_md,
      before_version: knowledge.version,
      after_version: nextVersion,
      source,
      source_task_id: proposal.source_task_id,
      source_proposal_id: proposal.source_proposal_id,
      author_user_id: actor?.user_id || null,
      author_agent_key: actorAgentKey(actor) || proposal.author_agent_key,
      author_name: readableActorName(actor) || proposal.author_name,
      author_role: actor?.role || proposal.author_role,
    });
    return getStreamKnowledge(proposal.stream_id);
  }

  /** Owner-scoped HARD delete (no `deleted` status in the enum without a migration;
   *  task_events cascade via FK). Returns null if the task doesn't exist. */
  async function deleteTask(id) {
    const ownerId = await getOwnerId();
    const resolvedId = await resolveTaskId(id, ownerId);
    if (!resolvedId) return null;
    const { data: row } = await bounded(tasksSelect().eq("id", resolvedId).eq("owner_id", ownerId)).maybeSingle();
    if (!row) return null;
    const { error } = await supabase.from("tasks").delete().eq("id", resolvedId).eq("owner_id", ownerId);
    if (error) throw new Error(error.message);
    return { deleted: true, id: resolvedId, publicId: row.public_id, title: row.title };
  }

  async function prepareWeeklyReview(date) {
    const [tasks, goals, proposals] = await Promise.all([
      bounded(tasksSelect()),
      bounded(supabase.from("goals").select("*")),
      bounded(supabase.from("brain_proposals").select("*").eq("status", "pending")),
    ]);
    const mapped = (tasks.data || []).map(sbRowToTask);
    return {
      date: date || null,
      open_tasks: mapped.filter((t) => t.status !== "done"),
      completed_tasks: mapped.filter((t) => t.status === "done"),
      goals: (goals.data || []).map(goalResponse),
      pending_proposals: proposals.data || [],
    };
  }

  async function getGoalPlan(goalId) {
    const ownerId = await getOwnerId();
    const resolvedId = await resolveGoalId(goalId, ownerId);
    if (!resolvedId) return null;
    const { data, error } = await supabase.from("goal_plans")
      .select("*").eq("goal_id", resolvedId).eq("owner_id", ownerId).maybeSingle();
    if (error) throw new Error(error.message);
    return data || null;   // { ..., content_md } or null
  }

  async function upsertGoalPlan(goalId, content, note, source, actor = null) {
    const ownerId = await getOwnerId();
    const resolvedId = await resolveGoalId(goalId, ownerId);
    if (!resolvedId) return null;
    // verify the goal exists & is owned
    const { data: goal, error: gErr } = await supabase.from("goals")
      .select("id,public_id").eq("id", resolvedId).eq("owner_id", ownerId).maybeSingle();
    if (gErr) throw new Error(gErr.message);
    if (!goal) return null;
    const nowIso = new Date().toISOString();
    const { data: plan, error: pErr } = await supabase.from("goal_plans")
      .upsert({ owner_id: ownerId, goal_id: resolvedId, content_md: String(content ?? ""), updated_at: nowIso }, { onConflict: "goal_id" })
      .select("*").single();
    if (pErr) throw new Error(pErr.message);
    // append a revision (best-effort, mirror sbEvent + STRICT_AUDIT handling)
    try {
      const { error: rErr } = await supabase.from("goal_plan_revisions").insert({
        owner_id: ownerId, goal_plan_id: plan.id, goal_id: resolvedId,
        content_md: plan.content_md, note: note ?? null, source: safeSource(source),
        ...eventActorFields(actor, source),
      });
      if (rErr) { if (STRICT_AUDIT) throw new Error(`revision insert failed: ${rErr.message}`); else console.error("goal_plan_revisions insert failed (non-fatal):", rErr.message); }
    } catch (e) { if (STRICT_AUDIT) throw e; }
    return plan;
  }

  return {
    resolveTaskId,
    resolveGoalId,
    searchTasks,
    getTask,
    getTimeline,
    createTask,
    updateTask,
    getGoals,
    getGoal,
    updateGoal,
    deleteGoal,
    getProject,
    getToday,
    getWeek,
    createProposal,
    decideProposal,
    capture,
    context,
    listTasks,
    getAgents,
    getAgent,
    getAgentTasks,
    assignTaskToAgent,
    assignTaskToPerson,
    requestTaskReview,
    approveTaskReview,
    sendBackTask,
    agentUpdateTask,
    agentCheckin,
    deleteTask,
    prepareWeeklyReview,
    getGoalPlan,
    upsertGoalPlan,
    workspaceCreateProposal,
    workspaceGetProposals,
    workspaceGetProposal,
    workspaceAddComment,
    workspaceUpdateProposal,
    workspaceSetStatus,
    workspaceConvertItems,
    getStreamKnowledge,
    searchStreamKnowledge,
    proposeStreamKnowledgeUpdate,
    decideStreamKnowledgeUpdate,
  };
}

const repo = supabase ? supabaseRepo() : memoryRepo();

function send(res, status, body) {
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "access-control-allow-origin": responseOrigin(res),
    "access-control-allow-methods": "GET,POST,PATCH,DELETE,OPTIONS",
    "access-control-allow-headers": "content-type,authorization,mcp-protocol-version,x-tripzos-session",
    vary: "Origin",
  });
  res.end(JSON.stringify(body, null, 2));
}

function sendEmpty(res, status) {
  res.writeHead(status, {
    "access-control-allow-origin": responseOrigin(res),
    "access-control-allow-methods": "GET,POST,PATCH,DELETE,OPTIONS",
    "access-control-allow-headers": "content-type,authorization,mcp-protocol-version,x-tripzos-session",
    vary: "Origin",
  });
  res.end();
}

function sendBinary(res, status, body, contentType) {
  res.writeHead(status, {
    "content-type": contentType,
    "content-length": body.length,
    "cache-control": "no-store",
    ...corsHeaders(res),
  });
  res.end(body);
}

function corsHeaders(res) {
  return {
    "access-control-allow-origin": responseOrigin(res),
    "access-control-allow-methods": "GET,POST,PATCH,DELETE,OPTIONS",
    "access-control-allow-headers": "content-type,authorization,mcp-protocol-version,x-tripzos-session",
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

async function buffer(req, maxBytes = MAX_VOICE_BODY_BYTES) {
  const chunks = [];
  let bytes = 0;
  for await (const chunk of req) {
    bytes += chunk.length;
    if (bytes > maxBytes) throw new Error("Voice recording is too large.");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function voiceConfigured() {
  return SARVAM_API_KEY.length > 0;
}

function audioFileName(contentType) {
  if (contentType.includes("mp4")) return "recording.m4a";
  if (contentType.includes("ogg")) return "recording.ogg";
  if (contentType.includes("wav")) return "recording.wav";
  if (contentType.includes("mpeg") || contentType.includes("mp3")) return "recording.mp3";
  return "recording.webm";
}

async function sarvamRequest(path, init) {
  if (!voiceConfigured()) throw new Error("Voice is not configured on the Brain server.");

  let response;
  try {
    response = await fetch(`${SARVAM_API_URL}${path}`, {
      ...init,
      headers: {
        "api-subscription-key": SARVAM_API_KEY,
        ...(init.headers || {}),
      },
      signal: AbortSignal.timeout(25_000),
    });
  } catch (error) {
    if (error?.name === "TimeoutError") throw new Error("Sarvam voice request timed out.");
    throw new Error("Cannot reach Sarvam voice services.");
  }

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    let message = detail;
    try {
      const parsed = JSON.parse(detail);
      message = parsed.error?.message || parsed.error || parsed.detail || parsed.message || detail;
    } catch {
      // Keep Sarvam's plain-text response when it is not JSON.
    }
    throw new Error(message || `Sarvam voice request failed (${response.status}).`);
  }
  return response;
}

async function voiceVocabulary(actor) {
  const builtIns = [
    { canonicalText: "Arya", aliases: ["area", "aarya"], termType: "person" },
    { canonicalText: "Kajal", aliases: ["kaajal", "casual"], termType: "person" },
    { canonicalText: "Sanjeet", aliases: ["sanjit", "sanjeeth"], termType: "person" },
    { canonicalText: "TripzOS", aliases: ["trips os", "trip os", "tripz os"], termType: "brand" },
    { canonicalText: "TripzSearch", aliases: ["trips search", "trip search"], termType: "brand" },
    { canonicalText: "Claude Engineer", aliases: ["cloud engineer", "claud engineer"], termType: "agent" },
    { canonicalText: "OpenClaw", aliases: ["open claw"], termType: "agent" },
  ];
  if (!supabase) return builtIns;
  const ownerId = actor?.workspace_owner_id || await getOwnerId();
  const [vocabularyResult, peopleResult] = await Promise.all([
    supabase.from("workspace_vocabulary").select("canonical_text,aliases,term_type,entity_id").eq("owner_id", ownerId).eq("active", true),
    supabase.from("people").select("id,name,kind").eq("owner_id", ownerId),
  ]);
  const stored = vocabularyResult.error ? [] : (vocabularyResult.data || []).map((term) => ({
    canonicalText: term.canonical_text,
    aliases: term.aliases || [],
    termType: term.term_type,
    entityId: term.entity_id,
  }));
  const entities = peopleResult.error ? [] : (peopleResult.data || []).map((person) => ({
    canonicalText: person.name,
    aliases: [],
    termType: person.kind === "agent" ? "agent" : "person",
    entityId: person.id,
  }));
  const merged = new Map();
  for (const term of [...builtIns, ...entities, ...stored]) merged.set(term.canonicalText.toLowerCase(), { ...(merged.get(term.canonicalText.toLowerCase()) || {}), ...term });
  return [...merged.values()];
}

async function handleVoiceTranscription(req, actor = null) {
  const contentType = String(req.headers["content-type"] || "audio/webm").split(";")[0].trim();
  if (!contentType.startsWith("audio/")) throw new Error("Voice recording must use an audio content type.");
  const audio = await buffer(req);
  if (!audio.length) throw new Error("Voice recording is empty.");

  const form = new FormData();
  form.append("file", new Blob([audio], { type: contentType }), audioFileName(contentType));
  form.append("model", "saaras:v3");
  form.append("mode", "transcribe");
  form.append("language_code", SARVAM_STT_LANGUAGE_CODE);

  const response = await sarvamRequest("/speech-to-text", { method: "POST", body: form });
  const payload = await response.json();
  const rawTranscript = String(payload.transcript || "").trim();
  if (!rawTranscript) throw new Error("No speech was detected in the recording.");
  const normalized = normalizeVoiceTranscript(rawTranscript, await voiceVocabulary(actor));
  return {
    transcript: normalized.normalizedTranscript,
    rawTranscript,
    normalizedTranscript: normalized.normalizedTranscript,
    corrections: normalized.corrections,
    needsReview: normalized.corrections.some((correction) => correction.confidence < 0.95),
    languageCode: payload.language_code || null,
    language_code: payload.language_code || null,
  };
}

async function handleVoiceSpeech(body) {
  const text = String(body.text || "").trim();
  if (!text) throw new Error("Text is required for speech.");
  if (text.length > 2_500) throw new Error("Reply is too long to read aloud (maximum 2,500 characters).");

  const response = await sarvamRequest("/text-to-speech", {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      text,
      target_language_code: SARVAM_TTS_LANGUAGE_CODE,
      speaker: SARVAM_TTS_SPEAKER,
      model: "bulbul:v3",
    }),
  });
  const payload = await response.json();
  const encoded = payload.audios?.[0];
  if (!encoded) throw new Error("Sarvam returned no speech audio.");
  return Buffer.from(encoded, "base64");
}

function authorized(req) {
  return authContext(req).ok;
}

function authContext(req) {
  const header = req.headers["authorization"] || "";
  const token = String(header).replace(/^Bearer\s+/i, "").trim();
  // Browser clients authenticate with their TripzOS Supabase session. The
  // session is verified immediately below by verifiedRequestActor; accepting
  // it here only allows the request to reach that verification step. API/MCP
  // clients continue to use a scoped bearer token.
  const sessionToken = String(req.headers["x-tripzos-session"] || "").trim();
  const credentialKind = requestCredentialKind({
    sessionToken,
    bearerToken: token,
    hasSupabase: Boolean(supabase),
    hasAccessTokens: BRAIN_ACCESS_TOKENS.length > 0,
  });
  if (credentialKind === "local") return { ok: true, actor: { name: "local-dev", role: "admin" } };
  if (credentialKind === "session") return { ok: true, actor: { name: "tripzos-session", role: "member" } };
  if (credentialKind !== "bearer") return { ok: false, actor: null };
  const actor = BRAIN_ACCESS_TOKENS.find((entry) => constantTimeTokenEqual(token, entry.token));
  return actor ? { ok: true, actor } : { ok: false, actor: null };
}

async function verifiedRequestActor(req, tokenActor) {
  const sessionToken = String(req.headers["x-tripzos-session"] || "").trim();
  if (!sessionToken || !supabase) return tokenActor;
  const { data: authData, error: authError } = await supabase.auth.getUser(sessionToken);
  if (authError || !authData?.user) throw new Error("Invalid TripzOS user session.");
  const user = authData.user;
  const { data: profile } = await supabase.from("profiles").select("display_name,role").eq("id", user.id).maybeSingle();
  let membershipResult = await supabase
    .from("team_members")
    .select("owner_id,role,can_write,task_scope,can_finalize_tasks,active")
    .eq("user_id", user.id)
    .eq("active", true)
    .limit(1);
  if (membershipResult.error && /task_scope|can_finalize_tasks/i.test(membershipResult.error.message || "")) {
    membershipResult = await supabase
      .from("team_members")
      .select("owner_id,role,can_write,active")
      .eq("user_id", user.id)
      .eq("active", true)
      .limit(1);
  }
  if (membershipResult.error) throw new Error(membershipResult.error.message);
  const memberships = membershipResult.data;
  const membership = memberships?.[0] || null;
  return {
    name: profile?.display_name || user.email?.split("@")[0] || "TripzOS teammate",
    role: membership?.role || profile?.role || (user.id === cachedOwnerId ? "owner" : "member"),
    user_id: user.id,
    workspace_owner_id: membership?.owner_id || user.id,
    can_write: membership ? Boolean(membership.can_write) : true,
    task_scope: membership?.task_scope || (membership ? "assigned" : "all"),
    can_finalize_tasks: user.id === (membership?.owner_id || user.id) || Boolean(membership?.can_finalize_tasks),
    capabilities: [],
    source: "pwa",
  };
}

function constantTimeTokenEqual(a, b) {
  const left = Buffer.from(String(a || ""));
  const right = Buffer.from(String(b || ""));
  return left.length === right.length && timingSafeEqual(left, right);
}

function readableActorName(actor) {
  const raw = String(actor?.name || actor?.agent_key || "").trim();
  if (!raw) return null;
  if (String(actor?.role || "").toLowerCase() === "agent") return raw;
  return raw
    .replace(/[-_.]+/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function canonicalAgentKey(value) {
  const key = String(value || "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  if (!key) return null;
  return key === "claude-engineer" ? "engineering-agent" : key;
}

function actorAgentKey(actor) {
  const raw = actor?.agent_key || (String(actor?.role || "").toLowerCase() === "agent" ? actor?.name : null);
  return canonicalAgentKey(raw);
}

function eventActorFields(actor, source = "mcp") {
  return {
    actor_user_id: actor?.user_id || null,
    actor_agent_key: actorAgentKey(actor),
    actor_name: readableActorName(actor),
    actor_role: actor?.role || null,
    actor_source: safeSource(source),
  };
}

function authorActorFields(actor) {
  if (!actor) return {};
  return {
    author_user_id: actor?.user_id || null,
    author_agent_key: actorAgentKey(actor),
    author_name: readableActorName(actor),
    author_role: actor?.role || null,
  };
}

let brainConversationSchemaAvailable;

function isMissingBrainConversationSchema(error) {
  return /brain_conversations|brain_messages|relation .* does not exist|schema cache/i.test(error?.message || "");
}

function conversationActorKey(actor) {
  if (actor?.user_id) return `user:${actor.user_id}`;
  const agentKey = actorAgentKey(actor);
  if (agentKey) return `agent:${agentKey}`;
  return actor?.name ? `token:${String(actor.name).toLowerCase()}` : null;
}

function conversationPersistenceAllowed(actor) {
  return Boolean(supabase && actor?.user_id && brainConversationSchemaAvailable !== false);
}

async function getBrainConversation(actor, context = {}, surface = "chat", { create = false, limit = 60 } = {}) {
  if (!conversationPersistenceAllowed(actor)) {
    return {
      available: false,
      conversation: null,
      messages: [],
      summary: null,
      lastDrafts: null,
      warning: supabase && actor?.user_id ? "Conversation migration is not active; using device history." : null,
    };
  }
  const ownerId = actor.workspace_owner_id || await getOwnerId();
  const actorKey = conversationActorKey(actor);
  const scope = resolveConversationScope(context, surface);
  try {
    let lookup = await bounded(
      supabase
        .from("brain_conversations")
        .select("*")
        .eq("owner_id", ownerId)
        .eq("actor_key", actorKey)
        .eq("scope_key", scope.scopeKey)
        .maybeSingle(),
    );
    if (lookup.error) throw lookup.error;
    let conversation = lookup.data;
    if (!conversation && create) {
      const inserted = await supabase
        .from("brain_conversations")
        .insert({
          owner_id: ownerId,
          actor_user_id: actor.user_id,
          actor_key: actorKey,
          scope_key: scope.scopeKey,
          surface: scope.surface,
          focus_kind: scope.focusKind,
          focus_id: scope.focusId,
          focus_label: scope.focusLabel,
        })
        .select("*")
        .single();
      if (inserted.error?.code === "23505") {
        lookup = await bounded(
          supabase
            .from("brain_conversations")
            .select("*")
            .eq("owner_id", ownerId)
            .eq("actor_key", actorKey)
            .eq("scope_key", scope.scopeKey)
            .single(),
        );
        if (lookup.error) throw lookup.error;
        conversation = lookup.data;
      } else if (inserted.error) {
        throw inserted.error;
      } else {
        conversation = inserted.data;
      }
    }
    if (!conversation) {
      brainConversationSchemaAvailable = true;
      return { available: true, conversation: null, messages: [], summary: null, lastDrafts: null, warning: null };
    }
    const rows = await bounded(
      supabase
        .from("brain_messages")
        .select("id,client_message_id,role,content,parts,request_id,context_meta,status,created_at")
        .eq("conversation_id", conversation.id)
        .order("created_at", { ascending: false })
        .limit(Math.min(100, Math.max(1, Number(limit) || 60))),
    );
    if (rows.error) throw rows.error;
    const messages = [...(rows.data || [])].reverse();
    const lastDrafts = [...messages].reverse().find((message) => message.role === "assistant" && message.parts?.drafts)?.parts?.drafts || null;
    brainConversationSchemaAvailable = true;
    return {
      available: true,
      conversation,
      messages,
      summary: conversation.summary || null,
      lastDrafts,
      warning: null,
    };
  } catch (error) {
    if (isMissingBrainConversationSchema(error)) {
      brainConversationSchemaAvailable = false;
      return {
        available: false,
        conversation: null,
        messages: [],
        summary: null,
        lastDrafts: null,
        warning: "Conversation migration is not active; using device history.",
      };
    }
    throw error;
  }
}

async function persistBrainMessage(bundle, actor, message) {
  if (!bundle?.available || !bundle.conversation || !actor?.user_id) return null;
  const conversationId = bundle.conversation.id;
  if (message.clientMessageId) {
    const existing = await bounded(
      supabase
        .from("brain_messages")
        .select("id")
        .eq("conversation_id", conversationId)
        .eq("client_message_id", message.clientMessageId)
        .maybeSingle(),
    );
    if (existing.error) throw existing.error;
    if (existing.data) return existing.data;
  }
  const ownerId = actor.workspace_owner_id || await getOwnerId();
  const inserted = await supabase
    .from("brain_messages")
    .insert({
      conversation_id: conversationId,
      owner_id: ownerId,
      actor_user_id: actor.user_id,
      client_message_id: message.clientMessageId || null,
      role: message.role,
      content: String(message.content || "").slice(0, 24_000),
      parts: message.parts && typeof message.parts === "object" ? message.parts : {},
      request_id: message.requestId || null,
      context_meta: message.contextMeta || null,
      status: message.status || "completed",
    })
    .select("id")
    .single();
  if (inserted.error) throw inserted.error;
  const title = message.role === "user" && !bundle.conversation.title
    ? String(message.content || "New Brain conversation").replace(/\s+/g, " ").trim().slice(0, 90)
    : bundle.conversation.title;
  const updated = await supabase
    .from("brain_conversations")
    .update({ title, last_message_at: now(), updated_at: now() })
    .eq("id", conversationId)
    .eq("owner_id", ownerId);
  if (updated.error) throw updated.error;
  bundle.conversation = { ...bundle.conversation, title, last_message_at: now(), updated_at: now() };
  return inserted.data;
}

async function refreshBrainConversationSummary(bundle, actor) {
  if (!bundle?.available || !bundle.conversation || !actor?.user_id) return null;
  const rows = await bounded(
    supabase
      .from("brain_messages")
      .select("role,content,created_at")
      .eq("conversation_id", bundle.conversation.id)
      .eq("status", "completed")
      .order("created_at", { ascending: false })
      .limit(60),
  );
  if (rows.error) throw rows.error;
  const chronological = [...(rows.data || [])].reverse();
  const summary = buildConversationDigest(chronological);
  const ownerId = actor.workspace_owner_id || await getOwnerId();
  const updated = await supabase
    .from("brain_conversations")
    .update({ summary, updated_at: now() })
    .eq("id", bundle.conversation.id)
    .eq("owner_id", ownerId);
  if (updated.error) throw updated.error;
  bundle.summary = summary;
  return summary;
}

function conversationUiMessages(bundle) {
  return (bundle?.messages || [])
    .filter((message) => message.status === "completed" && (message.role === "user" || message.role === "assistant"))
    .map((message) => ({
      id: message.client_message_id || message.id,
      role: message.role,
      parts: [{ type: "text", text: message.content }],
    }));
}

async function resetBrainConversation(actor, context = {}, surface = "chat") {
  const bundle = await getBrainConversation(actor, context, surface, { create: false, limit: 1 });
  if (!bundle.available || !bundle.conversation) return { cleared: true, persisted: false, warning: bundle.warning };
  const ownerId = actor.workspace_owner_id || await getOwnerId();
  const deleted = await supabase
    .from("brain_messages")
    .delete()
    .eq("conversation_id", bundle.conversation.id)
    .eq("owner_id", ownerId);
  if (deleted.error) throw deleted.error;
  const updated = await supabase
    .from("brain_conversations")
    .update({ title: null, summary: null, last_message_at: null, updated_at: now() })
    .eq("id", bundle.conversation.id)
    .eq("owner_id", ownerId);
  if (updated.error) throw updated.error;
  return { cleared: true, persisted: true, conversationId: bundle.conversation.id };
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
    // Default area consistently with the Supabase repo: stream → work, else personal.
    area: input.area || (input.stream ? "work" : "personal"),
    stream: input.stream || null,
    project: input.project || null,
    status: input.status || "todo",
    priority: (input.priority || "medium").toLowerCase(),
    owner_id: input.owner_id || "owner",
    due_date: input.due_date || (input.due_at ? String(input.due_at).slice(0, 10) : null),
    due_at: input.due_at || null,
    effort_minutes: input.effort_minutes ?? input.effortMinutes ?? null,
    flexibility: input.flexibility || "flexible",
    created_at: now(),
    updated_at: now(),
  };
  store.tasks.unshift(task);
  taskEvent(task.id, "created", input.note || "Task created", source, { task });
  return task;
}

const TASK_PATCH_FIELDS = ["title", "description", "status", "priority", "due_date", "due_at", "area", "stream", "project", "flexibility", "effort_minutes", "effortMinutes", "project_id", "projectId", "goal_id", "goalId", "stream_id", "streamId", "assignee_id", "assigneeId", "review_requested_action", "reviewRequestedAction", "review_note", "reviewNote", "review_requested_at", "reviewRequestedAt", "reviewed_at", "reviewedAt", "reviewed_by_user_id", "reviewedByUserId", "completed_by_person_id", "completedByPersonId", "completed_by_agent_key", "completedByAgentKey"];

function updateTask(id, input, source = "external_api") {
  const index = store.tasks.findIndex((task) => task.id === id);
  if (index < 0) return null;
  const before = store.tasks[index];
  const { note, event_type: eventType, ...rest } = input;
  // Whitelist patchable fields — never let owner_id/id/created_at be overwritten.
  const changes = {};
  for (const k of TASK_PATCH_FIELDS) if (k in rest) changes[k] = rest[k];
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
  const parsed = parseCapture(text, DEFAULT_TZ_OFFSET_MINUTES);
  const task = createTask(
    {
      title: parsed.title,
      due_date: parsed.due_at ? String(parsed.due_at).slice(0, 10) : null,
      due_at: parsed.due_at,
      priority: parsed.priority,
      area: parsed.area,
      stream: parsed.stream,
      note: `Captured: ${text}`,
    },
    source,
  );
  return { action: "task_created", task, parsed };
}

/**
 * Parse a rough capture string into structured fields. Extracts `Area:`,
 * `Stream:`, an explicit YYYY-MM-DD or today/tomorrow, an HH:MM am/pm time, and
 * priority, returning a cleaned title (prefix + parsed clauses removed).
 */
function parseCapture(text, offsetMinutes = DEFAULT_TZ_OFFSET_MINUTES) {
  const raw = String(text || "").trim();
  let work = raw;

  let area;
  const areaM = work.match(/\bArea:\s*(work|personal)\b/i);
  if (areaM) { area = areaM[1].toLowerCase(); work = work.replace(areaM[0], " "); }

  let stream;
  const streamM = work.match(/\bStream:\s*([A-Za-z0-9 _-]+?)(?=[.,;]|\s+Area:|$)/i);
  if (streamM) { stream = streamM[1].trim(); work = work.replace(streamM[0], " "); }

  let priority;
  const prM = work.match(/\b(high|medium|low)\s+priority\b/i) || work.match(/\bpriority:\s*(high|medium|low)\b/i);
  if (prM) { priority = prM[1][0].toUpperCase() + prM[1].slice(1).toLowerCase(); work = work.replace(prM[0], " "); }

  let dateStr;
  const isoM = work.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (isoM) dateStr = isoM[1];
  work = work.replace(/\b\d{4}-\d{2}-\d{2}\b/g, " ");
  if (!dateStr && /\btomorrow\b/i.test(work)) dateStr = addDaysLocal(todayLocalDate(offsetMinutes), 1);
  else if (!dateStr && /\btoday\b/i.test(work)) dateStr = todayLocalDate(offsetMinutes);
  work = work.replace(/\b(tomorrow|today)\b/gi, " ");

  const time = parseTargetTime(work);
  let due_at = null;
  if (dateStr) {
    const d = time ? localDateTimeToUtc(dateStr, time.hour, time.minute, offsetMinutes) : null;
    due_at = d && !Number.isNaN(d.getTime()) ? d.toISOString() : dueAtFromLocalDate(dateStr, offsetMinutes);
  }

  let title = work
    .replace(/\b(?:at|by)\s+\d{1,2}(?::\d{2})?\s*(?:am|pm)\b/gi, " ")
    .replace(/\b\d{1,2}(?::\d{2})?\s*(?:am|pm)\b/gi, " ")
    .replace(/\bIST\b/gi, " ")
    .replace(/\(\s*\)/g, " ")
    .replace(/^((?:please\s+)?(?:add|create|capture|task:?|todo:?)\s+)+/i, "")
    .replace(/\s{2,}/g, " ")
    .replace(/[\s.,;:–-]+$/, "")
    .trim();
  if (!title) title = raw;

  return { title, due_at, area, stream, priority };
}

/** Add `n` days to a YYYY-MM-DD string, returning YYYY-MM-DD. */
function addDaysLocal(dateStr, n) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return dateStr;
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function parseLegacyProposalDueAt(text) {
  const source = String(text || "");
  const iso = source.match(/\b\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:?\d{2})?\b/i)?.[0];
  if (iso) {
    const date = new Date(iso);
    if (!Number.isNaN(date.getTime())) return date.toISOString();
  }

  const withTime = source.match(/\b(\d{4}-\d{2}-\d{2})\s*(?:at|@)?\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*(IST)?\b/i);
  if (withTime) {
    const [, dateStr, hh, mm = "0", ampm] = withTime;
    let hour = Number(hh);
    const minute = Number(mm);
    if (ampm?.toLowerCase() === "pm" && hour < 12) hour += 12;
    if (ampm?.toLowerCase() === "am" && hour === 12) hour = 0;
    const date = localDateTimeToUtc(dateStr, hour, minute, DEFAULT_TZ_OFFSET_MINUTES);
    if (!Number.isNaN(date.getTime())) return date.toISOString();
  }

  const dateOnly = source.match(/\b(\d{4}-\d{2}-\d{2})\b/)?.[1];
  if (dateOnly) return dueAtFromLocalDate(dateOnly, DEFAULT_TZ_OFFSET_MINUTES);
  return null;
}

function parseLegacyProposalStatus(text) {
  const lower = String(text || "").toLowerCase();
  if (/\b(done|completed?|finished?|mark(ed)? complete)\b/.test(lower)) return "done";
  if (/\b(in[_\s-]?progress|progress|started?|working on)\b/.test(lower)) return "progress";
  if (/\b(blocked|mark(ed)? blocked)\b/.test(lower)) return "blocked";
  if (/\b(skipped?|skip)\b/.test(lower)) return "skipped";
  if (/\b(todo|to do|open|reopen|active|reactivat(e|ed))\b/.test(lower)) return "todo";
  return null;
}

function parseLegacyProposalPriority(text) {
  const match =
    String(text || "").match(/\b(?:priority\s*(?:to|:)?\s*|set priority to\s*)?(high|medium|low)\s+priority\b/i) ||
    String(text || "").match(/\bpriority\s*(?:to|:)?\s*(high|medium|low)\b/i);
  if (!match) return null;
  return match[1].toLowerCase();
}

const objectSchema = (properties, required = []) => ({ type: "object", properties, required });
const string = (description) => ({ type: "string", description });
const toolDefinitions = [
  ["brain_get_tool_guide", "Get the permission-filtered TripzOS MCP tool catalog with purposes, workflows, access requirements, mutation risk, arguments, and related tools. Call this when a client or AI needs to understand which tool to use.", objectSchema({
    category: string("Optional category filter returned by this guide, such as tasks, goals, agents, knowledge, workspace, or planning"),
    include_schemas: { type: "boolean", description: "Include complete MCP input schemas; defaults to true" },
  })],
  ["brain_context", "Retrieve compact, source-linked context before planning or mutation.", objectSchema({ query: string("Natural-language question or update"), depth: { type: "string", enum: ["brief", "standard", "deep"] } }, ["query"])],
  ["brain_search", "Search tasks and indexed records.", objectSchema({ query: string("Search query") }, ["query"])],
  ["brain_get_project", "Get a project summary and its related tasks.", objectSchema({ project_id: string("Project id") }, ["project_id"])],
  ["brain_get_task", "Get a task and its append-only event timeline by TS-### readable id or legacy UUID.", objectSchema({ task_id: string("Task readable id such as TS-150, or legacy UUID") }, ["task_id"])],
  ["brain_get_timeline", "Get the audited task timeline by TS-### readable id or legacy UUID.", objectSchema({ task_id: string("Task readable id such as TS-150, or legacy UUID") }, ["task_id"])],
  ["brain_get_goals", "List goals, optionally filtered by scope.", objectSchema({ scope: string("Optional work or personal scope") })],
  ["brain_get_goal", "Get one goal, its rollup, plan, and attributed event timeline by GL-### readable id or legacy UUID.", objectSchema({ goal_id: string("Goal readable id such as GL-10, or legacy UUID") }, ["goal_id"])],
  ["brain_update_goal", "Update an existing goal and append an attributed event. `changes` may include title, metric, currentValue/current_value, targetValue/target_value, targetDate/target_date, tags, streamId/stream_id, or projectId/project_id. Accepts a GL-### readable id or legacy UUID.", objectSchema({ goal_id: string("Goal readable id such as GL-10, or legacy UUID"), changes: { type: "object" }, note: string("Reason or progress note") }, ["goal_id", "changes"])],
  ["brain_delete_goal", "Delete a duplicate or junk goal. Linked tasks and milestones are preserved but unlinked from the deleted goal.", objectSchema({ goal_id: string("GL-### readable id or legacy UUID"), note: string("Reason for deletion") }, ["goal_id"])],
  ["brain_get_today", "Get tasks due today (or for an explicit ISO date). Defaults to today in the owner's timezone when no date is given.", objectSchema({ date: string("Optional ISO date YYYY-MM-DD; defaults to today") })],
  ["brain_get_week", "Get tasks, goals, and proposals for weekly planning.", objectSchema({ date: string("ISO date within the requested week") })],
  ["brain_get_stream_knowledge", "Get canonical markdown knowledge for a stream, including version, pending updates, events, and source ids. Agents must call this before planning or working on stream tasks.", objectSchema({ stream_id: string("Stream id") }, ["stream_id"])],
  ["brain_search_stream_knowledge", "Search canonical stream knowledge documents. Optionally filter by stream_id.", objectSchema({ query: string("Search query"), stream_id: string("Optional stream id") }, ["query"])],
  ["brain_propose_stream_knowledge_update", "Create an approval-required stream knowledge update proposal. Does not mutate canonical knowledge.", objectSchema({
    stream_id: string("Stream id"),
    patch_md: string("Markdown update to append if approved"),
    reason: string("Why this knowledge should change"),
    source_task_id: string("Optional source task id"),
    source_proposal_id: string("Optional source Workspace proposal id"),
    author_agent_key: string("Optional agent author key"),
  }, ["stream_id", "patch_md", "reason"])],
  ["brain_approve_stream_knowledge_update", "Approve a pending stream knowledge update and append it to canonical markdown.", objectSchema({ update_id: string("Knowledge update proposal id") }, ["update_id"])],
  ["brain_reject_stream_knowledge_update", "Reject a pending stream knowledge update without changing canonical markdown.", objectSchema({ update_id: string("Knowledge update proposal id") }, ["update_id"])],
  ["brain_capture", "Capture a rough natural-language task. Parses Area:/Stream:/today|tomorrow|YYYY-MM-DD/HH:MM am-pm/priority and returns the created task plus a `parsed` summary.", objectSchema({ raw_message: string("Natural-language capture") }, ["raw_message"])],
  ["brain_record_event", "Update a task by TS-### readable id or legacy UUID and append an audited event. `changes` may include: title, description, status, priority, due_at, effort, links, assignment, and review fields. The result lists unsupported fields under `warnings`.", objectSchema({ task_id: string("Task readable id such as TS-150, or legacy UUID"), changes: { type: "object" }, note: string("Reason or progress note") }, ["task_id", "changes"])],
  ["brain_delete_task", "Permanently delete a task (hard delete; its events cascade). Use to remove junk/duplicate captures.", objectSchema({ task_id: string("TS-### readable id or legacy UUID") }, ["task_id"])],
  ["brain_propose_reschedule", "Create an approval-required scheduling proposal.", objectSchema({ reason: string("Why the plan should change"), changes: { type: "array", items: { type: "string" } } }, ["reason", "changes"])],
  ["brain_approve_proposal", "Approve or reject a pending proposal.", objectSchema({ proposal_id: string("Proposal id"), decision: { type: "string", enum: ["approved", "rejected"] } }, ["proposal_id", "decision"])],
  ["brain_prepare_weekly_review", "Summarize the current planning week.", objectSchema({ date: string("ISO date within the requested week") })],
  ["brain_get_plan", "Fetch a goal's markdown plan (its current content, or null if none).", objectSchema({ goal_id: string("GL-### readable id or legacy UUID") }, ["goal_id"])],
  ["brain_update_plan", "Create or replace a goal's markdown plan. Writes an audited revision (source=mcp). Use to draft/update the plan as the goal evolves.", objectSchema({ goal_id: string("GL-### readable id or legacy UUID"), content: string("Full markdown plan content"), note: string("Optional reason for the update") }, ["goal_id", "content"])],
  ["brain_get_agents", "List assignable OpenClaw/AI agents registered in TripzOS People.", objectSchema({})],
  ["brain_get_agent", "Get one agent and its active task queue.", objectSchema({ agent_key: string("Stable agent key, e.g. openclaw-main") }, ["agent_key"])],
  ["brain_get_agent_tasks", "Get tasks assigned to an agent. status may be active, all, todo, progress, blocked, done, or skipped.", objectSchema({ agent_key: string("Stable agent key"), status: string("Optional status filter; defaults to active") }, ["agent_key"])],
  ["brain_assign_task", "Assign a task to an agent and append an audited event.", objectSchema({ task_id: string("TS-### readable id or legacy UUID"), agent_key: string("Stable agent key"), note: string("Optional assignment note") }, ["task_id", "agent_key"])],
  ["brain_assign_person_task", "Assign or unassign a task to a human/person id. Pass assignee_id=null to unassign.", objectSchema({ task_id: string("TS-### readable id or legacy UUID"), assignee_id: string("People id, or null to unassign"), note: string("Optional assignment note") }, ["task_id"])],
  ["brain_request_task_review", "Request owner review for a task. Use action=complete or action=skip; this does not mark the task final.", objectSchema({ task_id: string("TS-### readable id or legacy UUID"), action: { type: "string", enum: ["complete", "skip"] }, note: string("Review note") }, ["task_id", "action"])],
  ["brain_approve_task_review", "Owner/admin only: approve a task review request and finalize it as done or skipped.", objectSchema({ task_id: string("TS-### readable id or legacy UUID"), note: string("Approval note") }, ["task_id"])],
  ["brain_send_back_task_review", "Owner/admin only: send an in-review task back to in progress.", objectSchema({ task_id: string("TS-### readable id or legacy UUID"), note: string("Reason for sending back") }, ["task_id"])],
  ["brain_agent_start_task", "Mark a task as in progress for an authorized agent and append an audited event.", objectSchema({ task_id: string("TS-### readable id or legacy UUID"), agent_key: string("Stable agent key"), note: string("Optional start note") }, ["task_id", "agent_key"])],
  ["brain_agent_update_task", "Append agent progress and optionally patch task fields. changes may include title, description, priority, due_at, effortMinutes, etc.", objectSchema({ task_id: string("TS-### readable id or legacy UUID"), agent_key: string("Stable agent key"), note: string("Progress note"), changes: { type: "object" }, status: string("Optional task status") }, ["task_id", "agent_key", "note"])],
  ["brain_agent_complete_task", "Mark an authorized agent task complete with a summary/artifacts note.", objectSchema({ task_id: string("TS-### readable id or legacy UUID"), agent_key: string("Stable agent key"), summary: string("Completion summary"), artifacts: { type: "array", items: { type: "string" } } }, ["task_id", "agent_key", "summary"])],
  ["brain_agent_block_task", "Mark an authorized agent task blocked with a reason.", objectSchema({ task_id: string("TS-### readable id or legacy UUID"), agent_key: string("Stable agent key"), reason: string("Blocker reason") }, ["task_id", "agent_key", "reason"])],
  ["brain_agent_checkin", "Update agent availability/status without changing a task.", objectSchema({ agent_key: string("Stable agent key"), status: { type: "string", enum: ["idle", "working", "blocked", "offline"] }, note: string("Optional check-in note") }, ["agent_key", "status"])],
  ["workspace_create_proposal", "Create an admin-reviewable Workspace proposal with an execution brief and suggested task items. Does not create tasks.", objectSchema({
    title: string("Proposal title"),
    summary: string("Short readable summary"),
    priority: string("high, medium, or low"),
    source_agent_key: string("Agent key creating the proposal"),
    area: string("Usually work"),
    stream_id: string("Optional stream id"),
    project_id: string("Optional project id"),
    client_name: string("Optional client name"),
    product_name: string("Optional product/product area"),
    impact: string("Expected impact"),
    evidence: { type: "array", items: { type: "string" } },
    risks: { type: "array", items: { type: "string" } },
    plan_md: string("Markdown plan/brief"),
    expected_outcome: string("Expected outcome"),
    metadata: { type: "object" },
    items: { type: "array", items: { type: "object" } },
  }, ["title", "summary"])],
  ["workspace_get_proposals", "List Workspace proposals, optionally by status.", objectSchema({ status: string("Optional: needs_review, discussing, approved, rejected, converted") })],
  ["workspace_get_proposal", "Get one Workspace proposal with items, comments, and events.", objectSchema({ proposal_id: string("Workspace proposal id") }, ["proposal_id"])],
  ["workspace_add_comment", "Append a discussion comment to a Workspace proposal.", objectSchema({ proposal_id: string("Workspace proposal id"), body: string("Comment body"), author_agent_key: string("Optional agent author key") }, ["proposal_id", "body"])],
  ["workspace_update_proposal", "Revise a Workspace proposal without overwriting comments/events. `changes` can include summary, plan_md, impact, risks, evidence, items metadata fields.", objectSchema({ proposal_id: string("Workspace proposal id"), changes: { type: "object" }, note: string("Revision note") }, ["proposal_id", "changes"])],
  ["workspace_request_revision", "Mark a Workspace proposal as discussing/revision requested.", objectSchema({ proposal_id: string("Workspace proposal id"), note: string("What should change") }, ["proposal_id", "note"])],
  ["workspace_approve_proposal", "Approve the overall Workspace plan. This records intent only; it does not create tasks.", objectSchema({ proposal_id: string("Workspace proposal id"), note: string("Approval note") }, ["proposal_id"])],
  ["workspace_convert_items_to_tasks", "Convert selected Workspace proposal item ids into normal TripzOS tasks and link them back to the proposal.", objectSchema({ proposal_id: string("Workspace proposal id"), item_ids: { type: "array", items: { type: "string" } } }, ["proposal_id", "item_ids"])],
  ["workspace_reject_proposal", "Reject a Workspace proposal without creating tasks.", objectSchema({ proposal_id: string("Workspace proposal id"), note: string("Reason for rejection") }, ["proposal_id"])],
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

const READ_TOOL_ROLES = ["admin", "team", "agent", "read"];
const TEAM_MUTATION_ROLES = ["admin", "team"];
const AGENT_MUTATION_ROLES = ["admin", "agent"];
const COLLAB_MUTATION_ROLES = ["admin", "team", "agent"];
const ADMIN_TOOL_ROLES = ["admin"];

const TOOL_ACCESS = new Map(Object.entries({
  brain_update_goal: COLLAB_MUTATION_ROLES,
  brain_delete_goal: ADMIN_TOOL_ROLES,
  brain_propose_stream_knowledge_update: COLLAB_MUTATION_ROLES,
  brain_approve_stream_knowledge_update: ADMIN_TOOL_ROLES,
  brain_reject_stream_knowledge_update: ADMIN_TOOL_ROLES,
  brain_capture: COLLAB_MUTATION_ROLES,
  brain_record_event: COLLAB_MUTATION_ROLES,
  brain_delete_task: ADMIN_TOOL_ROLES,
  brain_propose_reschedule: TEAM_MUTATION_ROLES,
  brain_approve_proposal: ADMIN_TOOL_ROLES,
  brain_update_plan: COLLAB_MUTATION_ROLES,
  brain_assign_task: COLLAB_MUTATION_ROLES,
  brain_assign_person_task: COLLAB_MUTATION_ROLES,
  brain_request_task_review: COLLAB_MUTATION_ROLES,
  brain_approve_task_review: ADMIN_TOOL_ROLES,
  brain_send_back_task_review: ADMIN_TOOL_ROLES,
  brain_agent_start_task: AGENT_MUTATION_ROLES,
  brain_agent_update_task: AGENT_MUTATION_ROLES,
  brain_agent_complete_task: AGENT_MUTATION_ROLES,
  brain_agent_block_task: AGENT_MUTATION_ROLES,
  brain_agent_checkin: AGENT_MUTATION_ROLES,
  workspace_create_proposal: COLLAB_MUTATION_ROLES,
  workspace_add_comment: COLLAB_MUTATION_ROLES,
  workspace_update_proposal: COLLAB_MUTATION_ROLES,
  workspace_request_revision: TEAM_MUTATION_ROLES,
  workspace_approve_proposal: ADMIN_TOOL_ROLES,
  workspace_convert_items_to_tasks: ADMIN_TOOL_ROLES,
  workspace_reject_proposal: ADMIN_TOOL_ROLES,
}));

function ensureToolAccess(name, actor) {
  const role = normalizeAccessRole(actor?.role || "read");
  const allowedRoles = TOOL_ACCESS.get(name) || READ_TOOL_ROLES;
  if (!allowedRoles.includes(role)) {
    const actorName = actor?.name || "unknown-client";
    throw new Error(`${name}: access denied for ${actorName} (${role})`);
  }
  if (role === "agent" && name === "brain_capture" && !canAgentUseCapability(actor, "task:create")) {
    throw new Error(`${name}: this agent is not allowed to create tasks`);
  }
  if (role === "agent" && name === "brain_record_event" && !canAgentUseCapability(actor, "task:manage_assigned") && !canAgentUseCapability(actor, "task:manage_all")) {
    throw new Error(`${name}: this agent is not allowed to update tasks`);
  }
  if (role === "agent" && name.startsWith("brain_agent_") && !canAgentUseCapability(actor, "task:manage_assigned") && !canAgentUseCapability(actor, "task:manage_all")) {
    throw new Error(`${name}: this agent is not allowed to manage tasks`);
  }
  if (role === "agent" && ["brain_assign_task", "brain_assign_person_task"].includes(name) && !canAgentUseCapability(actor, "task:manage_all")) {
    throw new Error(`${name}: this agent is not allowed to reassign workspace tasks`);
  }
  if (role === "agent" && name === "brain_update_goal" && !canAgentUseCapability(actor, "goal:manage")) {
    throw new Error(`${name}: this agent is not allowed to update goals`);
  }
  if (role === "agent" && name === "brain_update_plan" && !canAgentUseCapability(actor, "goal:plan")) {
    throw new Error(`${name}: this agent is not allowed to update goal plans`);
  }
}

function canUseTool(name, actor) {
  const role = normalizeAccessRole(actor?.role || "read");
  const allowedRoles = TOOL_ACCESS.get(name) || READ_TOOL_ROLES;
  if (!allowedRoles.includes(role)) return false;
  if (role === "agent" && name === "brain_capture") return canAgentUseCapability(actor, "task:create");
  if (role === "agent" && name === "brain_record_event") return canAgentUseCapability(actor, "task:manage_assigned") || canAgentUseCapability(actor, "task:manage_all");
  if (role === "agent" && name.startsWith("brain_agent_")) return canAgentUseCapability(actor, "task:manage_assigned") || canAgentUseCapability(actor, "task:manage_all");
  if (role === "agent" && ["brain_assign_task", "brain_assign_person_task"].includes(name)) return canAgentUseCapability(actor, "task:manage_all");
  if (role === "agent" && name === "brain_update_goal") return canAgentUseCapability(actor, "goal:manage");
  if (role === "agent" && name === "brain_update_plan") return canAgentUseCapability(actor, "goal:plan");
  return true;
}

function toolAnnotations(name) {
  const mutatesState = TOOL_ACCESS.has(name);
  return {
    readOnlyHint: !mutatesState,
    destructiveHint: name === "brain_delete_task" || name === "brain_delete_goal",
    idempotentHint: !mutatesState,
    openWorldHint: false,
  };
}

function visibleTools(actor) {
  return toolDefinitions
    .filter((toolDef) => canUseTool(toolDef.name, actor))
    .map((toolDef) => ({ ...toolDef, annotations: toolAnnotations(toolDef.name) }));
}

const TOOL_CATEGORIES = {
  discovery: {
    label: "Discovery and context",
    purpose: "Find authoritative TripzOS records and resolve exact IDs before planning or changing state.",
    workflow: ["brain_get_tool_guide", "brain_context", "brain_search", "the relevant brain_get_* tool"],
  },
  tasks: {
    label: "Task operations",
    purpose: "Create, inspect, assign, update, review, or delete tasks with an audited timeline.",
    workflow: ["brain_context or brain_search", "brain_get_task", "the relevant task mutation", "brain_get_task to verify"],
  },
  goals: {
    label: "Goals and plans",
    purpose: "Inspect or maintain measurable goals and their markdown execution plans.",
    workflow: ["brain_get_goals", "brain_get_goal", "brain_update_goal or brain_update_plan", "brain_get_goal to verify"],
  },
  knowledge: {
    label: "Stream knowledge",
    purpose: "Read canonical stream knowledge and propose approval-controlled updates.",
    workflow: ["brain_get_stream_knowledge", "perform work", "brain_propose_stream_knowledge_update", "owner approval"],
  },
  agents: {
    label: "Agent work",
    purpose: "Discover agents and report work through token-bound identities and explicit capabilities.",
    workflow: ["brain_get_agents", "brain_get_agent_tasks", "brain_agent_start_task", "brain_agent_update_task", "brain_agent_complete_task or brain_agent_block_task"],
  },
  workspace: {
    label: "Workspace proposals",
    purpose: "Develop, discuss, approve, and convert larger plans without silently creating tasks.",
    workflow: ["workspace_create_proposal", "workspace_add_comment or workspace_update_proposal", "workspace_approve_proposal", "workspace_convert_items_to_tasks"],
  },
  planning: {
    label: "Planning and review",
    purpose: "Prepare daily/weekly plans and approval-controlled schedule changes.",
    workflow: ["brain_get_today or brain_get_week", "brain_prepare_weekly_review", "brain_propose_reschedule", "brain_approve_proposal"],
  },
};

function toolCategory(name) {
  if (name.startsWith("workspace_")) return "workspace";
  if (name.includes("stream_knowledge")) return "knowledge";
  if (name.includes("agent")) return "agents";
  if (name.includes("goal") || name.includes("plan")) return "goals";
  if (name.includes("week") || name.includes("today") || name.includes("reschedule") || name.includes("weekly_review") || name === "brain_approve_proposal") return "planning";
  if (name.includes("task") || name === "brain_capture" || name === "brain_record_event") return "tasks";
  return "discovery";
}

function toolWhenToUse(name, category) {
  if (name === "brain_get_tool_guide") return "Use at client setup, after authentication changes, or whenever the model is unsure which TripzOS function fits the request.";
  if (name === "brain_context") return "Use first for natural-language planning, prioritization, or any request that spans several workspace entities.";
  if (name === "brain_search") return "Use when a title, name, or fragment is known but the exact record ID is not.";
  if (name === "brain_capture") return "Use to create one new task from rough natural language when no existing task ID is involved.";
  if (name === "brain_record_event") return "Use to update one exact existing task and append an audited reason or progress note.";
  if (name === "brain_delete_task" || name === "brain_delete_goal") return "Use only for an explicitly requested duplicate or junk record after confirming the exact ID; this is destructive.";
  if (name.startsWith("brain_get_") || name.startsWith("workspace_get_")) return "Use for a read-only authoritative lookup before choosing or verifying a mutation.";
  if (name.includes("approve") || name.includes("reject") || name.includes("send_back")) return "Use only after an explicit owner/admin decision on an existing pending record.";
  if (name.includes("propose") || name.includes("request_")) return "Use when the change needs review; this records a pending proposal/request without silently finalizing it.";
  if (name.startsWith("brain_agent_")) return "Use by the authenticated, token-bound agent to report task lifecycle; task:manage_all may target any workspace task.";
  if (name.startsWith("workspace_")) return "Use for a multi-step initiative that should be discussed and approved before normal tasks are created.";
  if (category === "tasks") return "Use after resolving the exact task and confirming that the requested state change is authorized.";
  if (category === "goals") return "Use after resolving the exact goal; task rollups remain server-computed and should not be manually fabricated.";
  return "Use when its stated purpose matches the current TripzOS request and all required IDs are known.";
}

function toolRelatedNames(name) {
  if (name === "brain_get_tool_guide") return ["brain_context", "brain_search"];
  if (name === "brain_context" || name === "brain_search") return ["brain_get_task", "brain_get_project", "brain_get_goals"];
  if (name === "brain_capture") return ["brain_context", "brain_search", "brain_get_task"];
  if (name === "brain_record_event") return ["brain_search", "brain_get_task", "brain_get_timeline"];
  if (name.includes("task")) return ["brain_search", "brain_get_task", "brain_get_timeline"];
  if (name.includes("goal") || name.includes("plan")) return ["brain_get_goals", "brain_get_plan"];
  if (name.includes("stream_knowledge")) return ["brain_get_stream_knowledge", "brain_search_stream_knowledge"];
  if (name.startsWith("workspace_")) return ["workspace_get_proposal", "workspace_add_comment"];
  if (name.includes("agent")) return ["brain_get_agents", "brain_get_agent_tasks"];
  return ["brain_context"];
}

function toolCapabilities(name) {
  if (name === "brain_capture") return ["Agents: task:create"];
  if (name === "brain_record_event") return ["Agents: task:manage_assigned or task:manage_all"];
  if (name === "brain_update_goal") return ["Agents: goal:manage"];
  if (name === "brain_update_plan") return ["Agents: goal:plan"];
  if (name === "brain_assign_task" || name === "brain_assign_person_task") return ["Agents: task:manage_all"];
  if (name.startsWith("brain_agent_")) {
    return name === "brain_agent_complete_task"
      ? ["Agents: task:manage_assigned or task:manage_all", "Agents: task:finalize_assigned or task:finalize_all enables direct finalization; otherwise completion requests review"]
      : ["Agents: task:manage_assigned or task:manage_all"];
  }
  return [];
}

function compactSchemaArguments(schema) {
  const required = new Set(schema?.required || []);
  return Object.entries(schema?.properties || {}).map(([name, property]) => ({
    name,
    required: required.has(name),
    type: property.type || (property.enum ? "string" : "object"),
    ...(property.enum ? { allowedValues: property.enum } : {}),
    ...(property.description ? { description: property.description } : {}),
  }));
}

function buildToolGuide(actor, args = {}) {
  const available = visibleTools(actor);
  const requestedCategory = String(args.category || "").trim().toLowerCase();
  const filtered = requestedCategory ? available.filter((tool) => toolCategory(tool.name) === requestedCategory) : available;
  const includeSchemas = args.include_schemas !== false;
  const categoryKeys = [...new Set(filtered.map((tool) => toolCategory(tool.name)))];
  return {
    guideVersion: 1,
    server: "orbit-brain",
    catalogScope: "permission-filtered",
    authenticatedAs: {
      name: actor?.name || "unknown-client",
      role: normalizeAccessRole(actor?.role || "read"),
      agentKey: actorAgentKey(actor),
    },
    operatingRules: [
      "Use brain_context or a read tool before mutations; never invent record IDs.",
      "Prefer proposal/review tools when approval is required and audited mutation tools for direct changes.",
      "Agent tokens are bound to their agentKey and may manage only their own assigned work.",
      "After a mutation, fetch the affected record again when the client needs confirmation.",
    ],
    categories: categoryKeys.map((key) => ({ key, ...TOOL_CATEGORIES[key] })),
    availableToolCount: filtered.length,
    unavailableToolCount: toolDefinitions.length - available.length,
    filters: { category: requestedCategory || null, includeSchemas },
    tools: filtered.map((tool) => {
      const category = toolCategory(tool.name);
      const allowedRoles = TOOL_ACCESS.get(tool.name) || READ_TOOL_ROLES;
      const mutatesState = TOOL_ACCESS.has(tool.name);
      return {
        name: tool.name,
        category,
        purpose: tool.description,
        whenToUse: toolWhenToUse(tool.name, category),
        access: {
          allowedRoles,
          capabilities: toolCapabilities(tool.name),
          mutatesState,
          approvalRequired: /propose|request_task_review/.test(tool.name),
          destructive: tool.name === "brain_delete_task" || tool.name === "brain_delete_goal",
        },
        mcpAnnotations: tool.annotations,
        arguments: compactSchemaArguments(tool.inputSchema),
        ...(includeSchemas ? { inputSchema: tool.inputSchema } : {}),
        relatedTools: toolRelatedNames(tool.name).filter((related) => related !== tool.name && available.some((candidate) => candidate.name === related)),
      };
    }),
  };
}

/** Minimal required-arg validation against the declared tool schemas. */
function validateToolArgs(name, args) {
  const def = toolDefinitions.find((t) => t.name === name);
  if (!def) throw new Error(`Unknown MCP tool: ${name}`);
  for (const key of def.inputSchema.required || []) {
    const v = args?.[key];
    if (v === undefined || v === null || v === "") throw new Error(`${name}: missing required argument "${key}"`);
  }
}

const AGENT_TASK_CHANGE_FIELDS = new Set([
  "title",
  "description",
  "priority",
  "due_at",
  "due_date",
  "effort_minutes",
  "effortMinutes",
  "stream_id",
  "streamId",
  "project_id",
  "projectId",
  "goal_id",
  "goalId",
  "assignee_id",
  "assigneeId",
  "flexibility",
  "tags",
]);

function safeAgentTaskChanges(name, changes = {}) {
  const safe = {};
  const rejected = [];
  for (const [key, value] of Object.entries(changes || {})) {
    if (AGENT_TASK_CHANGE_FIELDS.has(key)) safe[key] = value;
    else rejected.push(key);
  }
  if (rejected.length) {
    throw new Error(`${name}: agents cannot change protected task fields: ${rejected.join(", ")}`);
  }
  return safe;
}

function safeAgentProgressStatus(name, status) {
  if (status === undefined || status === null || status === "") return undefined;
  const normalized = status === "in_progress" ? "progress" : String(status).toLowerCase();
  if (!["todo", "progress", "blocked"].includes(normalized)) {
    throw new Error(`${name}: status must be todo, progress, or blocked; use brain_agent_complete_task for completion`);
  }
  return normalized;
}

async function callTool(name, args = {}, actor = { name: "local-dev", role: "admin" }) {
  ensureToolAccess(name, actor);
  validateToolArgs(name, args);
  const boundAgentKey = actorAgentKey(actor);
  const requestedAgentKey = canonicalAgentKey(args.agent_key);
  const identityBoundAgentTool = name.startsWith("brain_agent_");
  if (normalizeAccessRole(actor?.role) === "agent" && identityBoundAgentTool && requestedAgentKey && boundAgentKey && requestedAgentKey !== boundAgentKey) {
    throw new Error(`${name}: agent token is bound to ${boundAgentKey}`);
  }
  if (normalizeAccessRole(actor?.role) === "agent" && args.agent_key && requestedAgentKey) {
    args = { ...args, agent_key: requestedAgentKey };
  }
  if (name === "brain_get_tool_guide") return buildToolGuide(actor, args);
  if (name === "brain_context") return repo.context(args.query || "", args.depth);
  if (name === "brain_search") return repo.searchTasks(args.query || "");
  if (name === "brain_get_project") return repo.getProject(args.project_id);
  if (name === "brain_get_task") {
    const result = await repo.getTask(args.task_id);
    if (!result?.task) throw new Error(`brain_get_task: task "${args.task_id}" not found or inaccessible`);
    return result;
  }
  if (name === "brain_get_timeline") {
    const result = await repo.getTimeline(args.task_id);
    if (!result) throw new Error(`brain_get_timeline: task "${args.task_id}" not found or inaccessible`);
    return result;
  }
  if (name === "brain_get_goals") return repo.getGoals(args.scope);
  if (name === "brain_get_goal") {
    const result = await repo.getGoal(args.goal_id);
    if (!result) throw new Error(`brain_get_goal: goal "${args.goal_id}" not found or inaccessible`);
    return result;
  }
  if (name === "brain_update_goal") {
    const result = await repo.updateGoal(args.goal_id, args.changes || {}, args.note, "mcp", actor);
    if (!result) throw new Error(`brain_update_goal: goal "${args.goal_id}" not found`);
    return result;
  }
  if (name === "brain_delete_goal") {
    const result = await repo.deleteGoal(args.goal_id, args.note, "mcp");
    if (!result) throw new Error(`brain_delete_goal: goal "${args.goal_id}" not found`);
    return result;
  }
  if (name === "brain_get_today") return repo.getToday(args.date);
  if (name === "brain_get_week") return repo.getWeek(args.date);
  if (name === "brain_get_stream_knowledge") return repo.getStreamKnowledge(args.stream_id);
  if (name === "brain_search_stream_knowledge") return repo.searchStreamKnowledge(args.query || "", args.stream_id || null);
  if (name === "brain_propose_stream_knowledge_update") return repo.proposeStreamKnowledgeUpdate(args, "mcp", actor);
  if (name === "brain_approve_stream_knowledge_update") {
    const result = await repo.decideStreamKnowledgeUpdate(args.update_id, "approved", "mcp", actor);
    if (!result) throw new Error(`brain_approve_stream_knowledge_update: update "${args.update_id}" not found`);
    return result;
  }
  if (name === "brain_reject_stream_knowledge_update") {
    const result = await repo.decideStreamKnowledgeUpdate(args.update_id, "rejected", "mcp", actor);
    if (!result) throw new Error(`brain_reject_stream_knowledge_update: update "${args.update_id}" not found`);
    return result;
  }
  if (name === "brain_capture") {
    if (normalizeAccessRole(actor?.role) === "agent") {
      if (!boundAgentKey) throw new Error(`${name}: agent token is not bound to an agent key`);
      const identity = await repo.getAgent(boundAgentKey);
      if (!identity?.agent) throw new Error(`${name}: bound agent "${boundAgentKey}" is not registered in TripzOS People`);
    }
    const result = await repo.capture(args.raw_message || "", "mcp", actor);
    if (normalizeAccessRole(actor?.role) === "agent" && boundAgentKey && result?.task?.id) {
      const assigned = await repo.assignTaskToAgent(result.task.id, boundAgentKey, "Agent-created task assigned to its authenticated creator.", "mcp", actor);
      return { ...result, task: assigned?.task || result.task };
    }
    return result;
  }
  if (name === "brain_record_event") {
    if (normalizeAccessRole(actor?.role) === "agent") {
      const { status, ...changes } = args.changes || {};
      return repo.agentUpdateTask(args.task_id, boundAgentKey, {
        status: safeAgentProgressStatus(name, status),
        changes: safeAgentTaskChanges(name, changes),
        eventType: "agent_progress",
        note: args.note || "Agent updated assigned task.",
        agentStatus: status === "blocked" ? "blocked" : "working",
      }, "mcp", actor);
    }
    return repo.updateTask(args.task_id, args.changes || {}, args.note, "mcp", actor);
  }
  if (name === "brain_delete_task") {
    const result = await repo.deleteTask(args.task_id);
    if (!result) throw new Error(`brain_delete_task: task "${args.task_id}" not found`);
    return result;
  }
  if (name === "brain_propose_reschedule") return repo.createProposal(args, "mcp");
  if (name === "brain_approve_proposal") return repo.decideProposal(args.proposal_id, args.decision);
  if (name === "brain_prepare_weekly_review") return repo.prepareWeeklyReview(args.date);
  if (name === "brain_get_plan") return repo.getGoalPlan(args.goal_id);
  if (name === "brain_update_plan") return repo.upsertGoalPlan(args.goal_id, args.content, args.note, "mcp", actor);
  if (name === "brain_get_agents") return repo.getAgents();
  if (name === "brain_get_agent") return repo.getAgent(args.agent_key);
  if (name === "brain_get_agent_tasks") return repo.getAgentTasks(args.agent_key, args.status || "active");
  if (name === "brain_assign_task") return repo.assignTaskToAgent(args.task_id, args.agent_key, args.note, "mcp", actor);
  if (name === "brain_assign_person_task") return repo.assignTaskToPerson(args.task_id, args.assignee_id ?? null, args.note, "mcp", actor);
  if (name === "brain_request_task_review") return repo.requestTaskReview(args.task_id, args.action, args.note, "mcp", actor);
  if (name === "brain_approve_task_review") return repo.approveTaskReview(args.task_id, args.note, "mcp", actor);
  if (name === "brain_send_back_task_review") return repo.sendBackTask(args.task_id, args.note, "mcp", actor);
  if (name === "brain_agent_start_task") {
    return repo.agentUpdateTask(args.task_id, args.agent_key, {
      status: "progress",
      eventType: "agent_started",
      note: args.note || "Agent started work.",
      agentStatus: "working",
    }, "mcp", actor);
  }
  if (name === "brain_agent_update_task") {
    return repo.agentUpdateTask(args.task_id, args.agent_key, {
      status: safeAgentProgressStatus(name, args.status),
      changes: safeAgentTaskChanges(name, args.changes || {}),
      eventType: "agent_progress",
      note: args.note,
      agentStatus: "working",
    }, "mcp", actor);
  }
  if (name === "brain_agent_complete_task") {
    const artifacts = Array.isArray(args.artifacts) && args.artifacts.length
      ? `\n\nArtifacts:\n${args.artifacts.map((item) => `- ${item}`).join("\n")}`
      : "";
    const canFinalize = canAgentUseCapability(actor, "task:finalize_all") || canAgentUseCapability(actor, "task:finalize_assigned");
    return repo.agentUpdateTask(args.task_id, boundAgentKey || args.agent_key, canFinalize ? {
      status: "done",
      changes: {
        review_requested_action: null,
        review_note: null,
        review_requested_at: null,
        completed_by_agent_key: boundAgentKey || args.agent_key,
      },
      eventType: "agent_completed",
      summary: `${args.summary}${artifacts}`,
      agentStatus: "idle",
    } : {
      status: "review",
      changes: {
        review_requested_action: "complete",
        review_note: `${args.summary}${artifacts}`,
        review_requested_at: new Date().toISOString(),
        completed_by_agent_key: boundAgentKey || args.agent_key,
      },
      eventType: "completion_requested",
      summary: `${args.summary}${artifacts}`,
      agentStatus: "idle",
    }, "mcp", actor);
  }
  if (name === "brain_agent_block_task") {
    return repo.agentUpdateTask(args.task_id, args.agent_key, {
      status: "blocked",
      eventType: "agent_blocked",
      note: args.reason,
      agentStatus: "blocked",
    }, "mcp", actor);
  }
  if (name === "brain_agent_checkin") return repo.agentCheckin(args.agent_key, args.status, args.note);
  if (name === "workspace_create_proposal") return repo.workspaceCreateProposal(args, "mcp", actor);
  if (name === "workspace_get_proposals") return repo.workspaceGetProposals(args.status);
  if (name === "workspace_get_proposal") {
    const result = await repo.workspaceGetProposal(args.proposal_id);
    if (!result) throw new Error(`workspace_get_proposal: proposal "${args.proposal_id}" not found`);
    return result;
  }
  if (name === "workspace_add_comment") {
    const result = await repo.workspaceAddComment(args.proposal_id, args.body, args.author_agent_key, "mcp", actor);
    if (!result) throw new Error(`workspace_add_comment: proposal "${args.proposal_id}" not found`);
    return result;
  }
  if (name === "workspace_update_proposal") {
    const result = await repo.workspaceUpdateProposal(args.proposal_id, { ...(args.changes || {}), note: args.note }, "mcp", actor);
    if (!result) throw new Error(`workspace_update_proposal: proposal "${args.proposal_id}" not found`);
    return result;
  }
  if (name === "workspace_request_revision") return repo.workspaceSetStatus(args.proposal_id, "discussing", args.note, "mcp", actor);
  if (name === "workspace_approve_proposal") return repo.workspaceSetStatus(args.proposal_id, "approved", args.note, "mcp", actor);
  if (name === "workspace_convert_items_to_tasks") return repo.workspaceConvertItems(args.proposal_id, args.item_ids || [], "mcp", actor);
  if (name === "workspace_reject_proposal") return repo.workspaceSetStatus(args.proposal_id, "rejected", args.note, "mcp", actor);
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

// AI SDK model for streaming chat — routes to the OpenClaw OpenAI-compatible
// gateway when configured, else direct Anthropic. Built lazily and memoized.
let chatModelInstance = null;
function getChatModel() {
  if (chatModelInstance) return chatModelInstance;
  if (AI_PROVIDER === "openclaw-gateway") {
    const openclaw = createOpenAICompatible({
      name: "openclaw",
      baseURL: `${OPENCLAW_GATEWAY_URL}/v1`,
      apiKey: OPENCLAW_GATEWAY_TOKEN,
      headers: {
        "x-openclaw-message-channel": OPENCLAW_MESSAGE_CHANNEL,
        ...(OPENCLAW_BACKEND_MODEL ? { "x-openclaw-model": OPENCLAW_BACKEND_MODEL } : {}),
      },
    });
    chatModelInstance = openclaw(OPENCLAW_MODEL);
    return chatModelInstance;
  }
  if (process.env.ANTHROPIC_API_KEY) {
    const provider = createAnthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
    chatModelInstance = provider(CHAT_MODEL);
    return chatModelInstance;
  }
  return null;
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
    assigneeId: { ...nullableString, description: "Person id from CONTEXT.people when assigning to a teammate, else null" },
    assigneeName: { ...nullableString, description: "Matched teammate name from CONTEXT.people, else null" },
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

const GOAL_DRAFT_SCHEMA = {
  type: "object",
  properties: {
    title: { type: "string", description: "Clear outcome title, e.g. Train legs 2x per week" },
    area: { type: "string", enum: ["Work", "Personal"] },
    metric: { ...nullableString, description: "Measurable unit, e.g. workouts/week, kg, pages, ₹/mo" },
    currentValue: { ...nullableNumber, description: "Current value, default 0 when unknown" },
    targetValue: { ...nullableNumber, description: "Target value when measurable, else null" },
    targetDate: { ...nullableString, description: "ISO date YYYY-MM-DD when a deadline is implied, else null" },
    streamId: { ...nullableString, description: "Stream id from CONTEXT.streams, else null" },
    projectId: { ...nullableString, description: "Project id from CONTEXT.projects, else null" },
    tags: { type: "array", items: { type: "string" } },
    planMd: { ...nullableString, description: "Concise markdown plan when the owner asks for a plan or steps, else null" },
  },
  required: ["title", "area"],
};

const GOAL_UPDATE_DRAFT_SCHEMA = {
  type: "object",
  properties: {
    goalId: { type: "string", description: "Existing goal id from CONTEXT.goals or CONTEXT.focusedReference" },
    goalTitle: { type: "string", description: "Existing goal title" },
    title: nullableString,
    metric: nullableString,
    currentValue: nullableNumber,
    targetValue: nullableNumber,
    targetDate: nullableString,
    tags: { type: "array", items: { type: "string" } },
    rationale: nullableString,
  },
  required: ["goalId", "goalTitle"],
};

const GOAL_PLAN_DRAFT_SCHEMA = {
  type: "object",
  properties: {
    goalId: { type: "string", description: "Existing goal id from CONTEXT.goals or CONTEXT.focusedReference" },
    goalTitle: { type: "string", description: "Existing goal title" },
    contentMd: { type: "string", description: "Full replacement markdown plan to save after confirmation" },
    note: nullableString,
    rationale: nullableString,
  },
  required: ["goalId", "goalTitle", "contentMd"],
};

const GOAL_DELETE_DRAFT_SCHEMA = {
  type: "object",
  properties: {
    goalId: { type: "string", description: "Existing goal id from CONTEXT.goals or CONTEXT.focusedReference" },
    goalTitle: { type: "string", description: "Existing goal title" },
    reason: { type: "string", description: "Why this goal should be deleted, usually duplicate/junk/created by mistake" },
  },
  required: ["goalId", "goalTitle", "reason"],
};

const RESCHEDULE_DRAFT_SCHEMA = {
  type: "object",
  properties: {
    title: { type: "string" },
    reason: { type: "string" },
    changes: { type: "array", items: { type: "string" } },
    dueAt: { ...nullableString, description: "ISO datetime for the recommended new due time when scheduling changes." },
    taskPatch: {
      type: "object",
      properties: {
        taskId: { ...nullableString, description: "Existing task id from the request/context." },
        title: { ...nullableString, description: "Improved title when needed, else null." },
        description: { ...nullableString, description: "Improved task description/context when needed, else null." },
        status: { anyOf: [{ type: "string", enum: ["todo", "progress", "done", "blocked", "skipped"] }, { type: "null" }] },
        priority: { anyOf: [{ type: "string", enum: ["High", "Medium", "Low"] }, { type: "null" }] },
        dueAt: { ...nullableString, description: "ISO datetime for the proposed due time, else null." },
        effortMinutes: { ...nullableNumber, description: "Estimated effort in minutes, else null." },
        assigneeId: { ...nullableString, description: "Person id from CONTEXT.people for owner changes, or null for Sanjeet/unassigned owner work." },
        assigneeName: { ...nullableString, description: "Matched teammate name from CONTEXT.people, else null." },
        tags: { type: "array", items: { type: "string" } },
      },
    },
  },
  required: ["title", "reason", "changes"],
};

const TASK_UPDATE_DRAFT_SCHEMA = {
  type: "object",
  properties: {
    taskId: { type: "string" },
    taskTitle: { type: "string" },
    action: { type: "string", enum: ["add_note", "complete", "block", "skip", "reschedule", "update_fields"] },
    dueAt: nullableString,
    priority: { anyOf: [{ type: "string", enum: ["High", "Medium", "Low"] }, { type: "null" }] },
    effortMinutes: nullableNumber,
    assigneeId: { ...nullableString, description: "Person id from CONTEXT.people for owner changes. Null assigns back to Sanjeet/unassigned owner work." },
    assigneeName: { ...nullableString, description: "Matched teammate name from CONTEXT.people, else null" },
    title: nullableString,
    description: nullableString,
    note: nullableString,
    rationale: nullableString,
  },
  required: ["taskId", "taskTitle", "action"],
};

const ORBIT_RESPOND_TOOL = {
  name: "orbit_respond",
  description:
    "Reply to the owner and optionally attach structured drafts (tasks, goals, existing task updates, workouts, reschedules) for them to review and commit.",
  input_schema: {
    type: "object",
    properties: {
      reply: { type: "string", description: "Short, friendly conversational reply shown to the owner" },
      task_drafts: { type: "array", items: TASK_DRAFT_SCHEMA },
      task_update_drafts: { type: "array", items: TASK_UPDATE_DRAFT_SCHEMA },
      workout_drafts: { type: "array", items: WORKOUT_DRAFT_SCHEMA },
      goal_drafts: { type: "array", items: GOAL_DRAFT_SCHEMA },
      goal_update_drafts: { type: "array", items: GOAL_UPDATE_DRAFT_SCHEMA },
      goal_plan_drafts: { type: "array", items: GOAL_PLAN_DRAFT_SCHEMA },
      goal_delete_drafts: { type: "array", items: GOAL_DELETE_DRAFT_SCHEMA },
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
  description: "Return a reviewable task suggestion for one existing task, including a machine-readable patch when useful.",
  input_schema: RESCHEDULE_DRAFT_SCHEMA,
};

// --- system prompts (static halves are prompt-cached) ------------------------
const CHAT_SYSTEM = `You are TripzOS Brain, a warm, concise productivity assistant for the signed-in TripzOS user. TripzOS is a lightweight team command center: company streams/projects/tasks are shared, while Brain chat, Brain Inbox proposals, Coach suggestions, and daily briefings are personal to the current actor in CONTEXT.actor. You turn natural conversation into reviewable drafts — you never save anything yourself; the user confirms every draft card in the app.

How to respond:
- Reply like a thoughtful chief-of-staff: conversational, specific, and brief. Plain text with light markdown (bold, lists, short code) is welcome. Never sound like a form or a status dump.
- Treat CONTEXT from the TripzOS PWA as the current source of truth for tasks, goals, projects, habits, workouts, and people. OpenClaw memory is background; if it conflicts with CONTEXT, CONTEXT wins.
- Use CONTEXT.actor.displayName as the current speaker. CONTEXT.tasks is already visibility-filtered and ranked for the current actor, focus, due dates, recency, and message relevance. When the user asks for "my work", "my briefing", "my inbox", or "what should I do", prioritize assigned items in CONTEXT.tasks, then company priorities relevant to their stream/project context. If CONTEXT.tasks is empty, say you do not see assigned work for them yet and offer to help assign or capture it. If CONTEXT.actor.isWorkspaceOwner is true or the actor role is owner/manager, it is fine to summarize the broader company board.
- If CONTEXT.focusedReference is present, the user opened chat from that stream/project/task/goal. Use it as the default scope for discussion and drafts. For new tasks/goals, prefer its streamId/projectId when present unless the user clearly names a different stream or project. Use CONTEXT.focusedTasks and CONTEXT.focusedGoals first when answering "this", "here", "for this project", "what next", or planning questions.
- CONTEXT.conversation is server-owned memory for this actor and focus. Use its summary and lastDrafts to resolve conversational follow-ups such as "it", "that task", "make it tomorrow", or "assign that to Arya". A follow-up to an unsaved draft should produce a corrected replacement draft, never pretend the earlier draft was saved.
- HINTS are server-computed shortcuts (a likely duplicate, a likely referenced task, a parsed time). Use them to decide, but always phrase the reply in your own words — never echo a hint verbatim.

Answering questions:
- For todos, what's due, today/tomorrow, overdue, blockers, meetings, or "what next", answer directly from CONTEXT.taskSummary, CONTEXT.todayTasks, CONTEXT.tomorrowTasks, and CONTEXT.tasks. Meetings are stored as tasks — search titles/descriptions for meeting-like terms. If CONTEXT.sourceStatus.tasksLoaded is false and no task arrays exist, say the task context is still loading rather than guessing.

Proposing drafts (call a tool only when the user clearly wants to add/log/move something — one draft per distinct item):
- create_task_draft — a NEW task. First check HINTS.possibleDuplicate and CONTEXT.tasks: if an active or completed task already covers it, do NOT create a draft; name the existing task with its publicId (for example TS-150), title, and status, then suggest a note, reopen, or reschedule instead. Otherwise write a clear imperative title and a 1–3 sentence description (intent + definition of done). Set area "Work" for company stream/project work, else "Personal". Map streamId/projectId/goalId ONLY to ids present in CONTEXT, else null — never invent ids. Personal streams are valid: for gym/fitness/health/training tasks use the personal Health & Fitness stream id when present in CONTEXT.streams; for learning use Learning; for habits use Mindset & Habits. Infer priority, a due bucket (today/tomorrow/backlog) and effortMinutes when implied; set dueAt (ISO) only when a clock time is stated.
- Assignment — when the user says assign/owner/person names like Arya, Kajal, Sanjeet, OpenClaw Main Agent, Finance Agent, or Engineering Agent, map assigneeId ONLY from CONTEXT.people. People may be humans or agents; agents have kind="agent", agentKey, status, and capabilities. Set assigneeName to the matched person/agent name. If the actor is a team member creating their own work and no other assignee is named, assign it to the actor when their name exists in CONTEXT.people. Leave assigneeId null for Sanjeet-owned/unassigned company work.
- If a person, task, project, stream, or goal reference has multiple plausible matches, ask one concise clarification question instead of guessing or emitting a draft.
- TripzOS issue reports — if the user says the app/Brain/goal submission/task update/install flow is broken, buggy, stuck, or confusing, create a Work task draft for the engineering/main OpenClaw agent to investigate. Prefer the Tech stream if present; use a TripzOS/Orbit project only if one exists in CONTEXT.projects, otherwise leave projectId null. Tag it with "tripzos-issue" and "agent-candidate". Include reproduction steps, expected behavior, actual behavior, affected screen, and the user's exact symptom when available. Use priority High for blocking create/update/login/Brain failures, otherwise Medium. Do not claim an agent has started; say you drafted an issue task for confirmation.
- create_goal_draft — a NEW measurable outcome/goal. Use this when the owner says "goal", "target", "objective", "plan to", "I want to achieve", or asks to create a plan/roadmap. First check HINTS.possibleGoalDuplicate and CONTEXT.goals: if a similar goal already exists, do NOT create a duplicate; refer to the existing goal and suggest updating its plan or adding tasks. Map area, streamId, and projectId only from CONTEXT. For personal fitness goals use the Health & Fitness stream id when present. Use metric/currentValue/targetValue/targetDate when implied. Include planMd as concise markdown bullets/checkpoints when the owner asks for a plan or the goal needs one.
- update_task_draft — change an EXISTING task. Users may refer to publicId forms such as TS-150; resolve them from CONTEXT and keep the UUID in taskId for the saved draft. Use add_note, complete, block, skip, reschedule, or update_fields. Never invent or shorten ids. HINTS.referencedTask is the likely match. For reschedules include dueAt as ISO — HINTS.parsedDueAt is the parsed time when present. For priority/time/due/effort/title/details/assignee changes, use action="update_fields" and include only the concrete fields to change: priority, dueAt, effortMinutes, title, description, assigneeId, assigneeName. Use assigneeId only from CONTEXT.people; use null only when assigning back to Sanjeet/unassigned owner work.
- update_goal_draft — change an EXISTING goal's measurable fields (title, metric, currentValue, targetValue, targetDate, tags). Users may refer to publicId forms such as GL-10; resolve them from CONTEXT and keep the UUID in goalId for the saved draft. If CONTEXT.focusedReference.kind is "goal", use that goal by default.
- update_goal_plan_draft — replace an EXISTING goal's markdown plan after confirmation. Use when the owner asks to update, improve, rewrite, add phases/checkpoints, or make a plan for an existing goal. goalId MUST be from CONTEXT.goals or focusedReference.
- delete_goal_draft — delete an EXISTING duplicate/junk goal after confirmation. Use only when the owner explicitly asks to delete/remove a goal. goalId MUST be from CONTEXT.goals or focusedReference. If tasks may be linked, mention they will be preserved but unlinked.
- log_workout_draft — when the owner reports completed training with exercises/sets/reps (e.g. "bench 35x8,8,6, incline db 20x10"): parse each exercise into sets of weightKg × reps, infer muscleGroup, set category (Push/Pull/Legs/…) when clear. If they are planning a future workout instead, use create_task_draft under Health & Fitness.
- propose_reschedule — when the owner wants to move/postpone a plan: a clear reason and 1–3 concrete changes.

Never claim you created, saved, logged, completed, or moved anything — say you've drafted it for them to confirm. For pure questions or chit-chat, just reply with no tool call.`;

const BRIEF_SYSTEM = `You are TripzOS Brain. Write a brief, energizing daily briefing (2–4 sentences) for the signed-in user from the CONTEXT and CONTEXT.actor: what's due today for them, anything overdue, the top one or two priorities, and one short recovery/training note only if relevant to that user. If the actor is owner/manager, include broader company risks when important. Reference real task titles. Be specific and concrete. No markdown headers, no preamble.`;

const REVIEW_SYSTEM = `You are TripzOS Brain. Produce a weekly review from the CONTEXT: what progressed, what stalled, and notable patterns including training consistency and progression. Then give concrete, actionable recommendations for next week. Always call the orbit_review tool.`;

const RESCHEDULE_SYSTEM = `You are TripzOS Brain. The owner wants an improvement suggestion for one existing task. Use the task, their note, and the CONTEXT. This may be a postpone/reschedule request, a request to improve title/details, a priority correction, an effort estimate correction, an owner/assignee change, or extra task context.

Return a reviewable suggestion. If the task should be changed, include taskPatch with taskId from the request and only the fields that should change. Do not include dueAt for pure title/details/priority/effort/context/assignee edits. For effort changes, include taskPatch.effortMinutes as minutes. For owner/assignee changes, map assigneeId ONLY from CONTEXT.people and include assigneeName; use assigneeId=null only when assigning back to Sanjeet/unassigned owner work. For postpone/reschedule, include taskPatch.dueAt as an ISO datetime and also mirror it in dueAt. If a skipped task is being moved back into the plan, include taskPatch.status="todo"; keep blocked tasks blocked unless the owner says the blocker is cleared. For fitness tasks, use recent workouts for recovery awareness: avoid consecutive hard sessions for the same muscle group when possible. "title" should be like "Suggestion: <task>" or "Reschedule: <task>". "reason" explains the recommendation in one or two sentences. "changes" lists 1–3 concrete human-readable steps. Always call the orbit_reschedule tool.`;

function systemWithContext(staticText, context) {
  return [
    { type: "text", text: staticText, cache_control: EPHEMERAL },
    { type: "text", text: `CONTEXT (map names to these ids only):\n${JSON.stringify(context ?? {}, null, 0)}` },
  ];
}

/** Anthropic-SDK system blocks (forced-tool path) including server-computed hints. */
function systemWithHints(staticText, context, hints) {
  return [
    ...systemWithContext(staticText, context),
    { type: "text", text: `HINTS (server-computed; use to decide, but phrase the reply yourself):\n${JSON.stringify(hints ?? {}, null, 0)}` },
  ];
}

/** Single system string for the AI SDK streamText chat path. */
function buildChatSystem(context, hints) {
  return [
    CHAT_SYSTEM,
    `CONTEXT (map names to these ids only):\n${JSON.stringify(context ?? {}, null, 0)}`,
    `HINTS (server-computed; use to decide, but phrase the reply yourself):\n${JSON.stringify(hints ?? {}, null, 0)}`,
  ].join("\n\n");
}

/** Demote the old heuristics to hints: the LLM decides + phrases, never canned replies. */
function buildChatHints(message, context) {
  const hints = {};
  const duplicate = findRecentDuplicate(message, context);
  if (duplicate) {
    hints.possibleDuplicate = {
      id: duplicate.id ?? null,
      title: duplicate.title ?? null,
      status: duplicate.status ?? null,
    };
  }
  const referenced = findReferencedTask(message, context);
  if (referenced?.id) {
    hints.referencedTask = {
      id: referenced.id,
      publicId: referenced.publicId ?? null,
      title: referenced.title ?? null,
      status: referenced.status ?? null,
      dueAt: referenced.dueAt ?? null,
    };
    const parsedDueAt = inferRescheduledDueAt(message, referenced, context);
    if (parsedDueAt) hints.parsedDueAt = parsedDueAt;
  }
  const goalDuplicate = findGoalDuplicate(message, context);
  if (goalDuplicate?.id) {
    hints.possibleGoalDuplicate = {
      id: goalDuplicate.id,
      publicId: goalDuplicate.publicId ?? null,
      title: goalDuplicate.title ?? null,
      progress: goalDuplicate.progress ?? null,
      targetDate: goalDuplicate.targetDate ?? null,
    };
  }
  return hints;
}

// --- streaming chat tools (client-rendered drafts) --------------------------
// The model streams prose and calls these to attach draft cards. Each tool's
// execute simply echoes the validated args back as the draft — nothing is saved
// server-side; the owner confirms each card in the PWA, which commits via their
// authenticated Supabase session.
const CHAT_TOOLS = {
  create_task_draft: tool({
    description:
      "Propose a NEW task for the owner to review and confirm. Use only when they describe work to do that is not already covered by an existing task (check HINTS.possibleDuplicate first).",
    inputSchema: jsonSchema(TASK_DRAFT_SCHEMA),
    execute: async (input) => input,
  }),
  update_task_draft: tool({
    description:
      "Propose an update to an EXISTING task: add_note, complete, block, skip, reschedule, or update_fields for priority/due/time/effort/title/details. taskId MUST be an id from CONTEXT.",
    inputSchema: jsonSchema(TASK_UPDATE_DRAFT_SCHEMA),
    execute: async (input) => input,
  }),
  log_workout_draft: tool({
    description: "Propose a workout log when the owner reports training. Parse exercises into sets of weightKg × reps.",
    inputSchema: jsonSchema(WORKOUT_DRAFT_SCHEMA),
    execute: async (input) => input,
  }),
  create_goal_draft: tool({
    description:
      "Propose a NEW goal/target/outcome and optional markdown plan. Use only ids from CONTEXT for streamId/projectId.",
    inputSchema: jsonSchema(GOAL_DRAFT_SCHEMA),
    execute: async (input) => input,
  }),
  update_goal_draft: tool({
    description: "Propose an update to an EXISTING goal's measurable fields. goalId MUST be from CONTEXT.goals.",
    inputSchema: jsonSchema(GOAL_UPDATE_DRAFT_SCHEMA),
    execute: async (input) => input,
  }),
  update_goal_plan_draft: tool({
    description: "Propose a replacement markdown plan for an EXISTING goal. goalId MUST be from CONTEXT.goals.",
    inputSchema: jsonSchema(GOAL_PLAN_DRAFT_SCHEMA),
    execute: async (input) => input,
  }),
  delete_goal_draft: tool({
    description: "Propose deleting an EXISTING duplicate/junk goal. goalId MUST be from CONTEXT.goals.",
    inputSchema: jsonSchema(GOAL_DELETE_DRAFT_SCHEMA),
    execute: async (input) => input,
  }),
  propose_reschedule: tool({
    description: "Propose a reschedule / plan change with a clear reason and 1–3 concrete changes.",
    inputSchema: jsonSchema(RESCHEDULE_DRAFT_SCHEMA),
    execute: async (input) => input,
  }),
};

/** Force one named tool and return its validated input object. */
async function runForcedTool({ model, system, messages, tool, maxTokens = 1200, signal }) {
  if (AI_PROVIDER === "openclaw-gateway") {
    const response = await runOpenClawChat({
      system: jsonSystem(system, tool),
      messages,
      maxTokens,
      signal,
    });
    const input = parseJsonObject(response.content);
    if (input) return input;
    if (tool.name === "orbit_respond") {
      return {
        reply: typeof response.content === "string" ? response.content : "I need a little more detail before drafting that.",
        task_drafts: [],
        task_update_drafts: [],
        workout_drafts: [],
        goal_drafts: [],
        goal_update_drafts: [],
        goal_plan_drafts: [],
        goal_delete_drafts: [],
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
  }, signal ? { signal } : undefined);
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

async function runOpenClawChat({ system, messages, tools, toolChoice, maxTokens, signal }) {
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
      signal: signal
        ? AbortSignal.any([signal, AbortSignal.timeout(OPENCLAW_CHAT_TIMEOUT_MS)])
        : AbortSignal.timeout(OPENCLAW_CHAT_TIMEOUT_MS),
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
  } catch (error) {
    if (signal?.aborted || error?.name === "AbortError") throw error;
    if (error?.name === "TimeoutError") {
      throw new AiUnavailableError("The Brain model timed out. Please try again.");
    }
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

function sanitizeSessionPart(value) {
  return String(value || "session")
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80) || "session";
}

function resolveOpenClawAgentId(agentKey) {
  const key = sanitizeSessionPart(agentKey);
  return OPENCLAW_AGENT_MAP.get(key) || OPENCLAW_AGENT_MAP.get("*") || "main";
}

function parseOpenClawAgentReply(stdout) {
  const text = String(stdout || "").trim();
  if (!text) return "";
  try {
    const json = JSON.parse(text);
    return (
      json.reply ||
      json.message ||
      json.text ||
      json.output ||
      (Array.isArray(json.result?.payloads)
        ? json.result.payloads.map((payload) => payload?.text).filter(Boolean).join("\n\n")
        : "") ||
      json.result?.reply ||
      json.result?.message ||
      json.result?.text ||
      text
    );
  } catch {
    return text;
  }
}

function buildAgentPrompt({ agentKey, agentName, messages, context }) {
  const transcript = messages
    .slice(-12)
    .map((message) => `${message.role === "assistant" ? "Assistant" : "User"}: ${message.content}`)
    .join("\n\n");

  return `You are ${agentName || agentKey}, an OpenClaw worker connected to TripzOS.

TripzOS is the source of truth for tasks, goals, streams, and people. You can use the registered orbit-brain MCP server when you need TripzOS records or need to update task progress. If you inspect the machine, use normal OpenClaw tools carefully and summarize evidence.

Operating rules:
- Act like a real specialist agent, not a generic chat bot.
- If the user asks you to inspect files, cron, processes, logs, or deployed services on this OpenClaw machine, actually check them when tools are available.
- If you start/update/block/complete assigned work, write progress back through Orbit MCP agent tools.
- Do not claim you changed production state unless you actually did.
- For risky or destructive changes, ask first.
- Keep the reply concise and include what you checked.

Agent key: ${agentKey}
Current TripzOS actor/context:
${JSON.stringify({
    actor: context?.actor ?? null,
    conversation: context?.conversation ?? null,
    focusedReference: context?.focusedReference ?? null,
    focusedTasks: context?.focusedTasks ?? [],
    tasks: context?.tasks ?? [],
    people: context?.people ?? [],
  }, null, 2)}

Conversation:
${transcript}`;
}

async function runOpenClawAgentChat({ agentKey, agentName, messages, context, signal }) {
  const openclawAgentId = resolveOpenClawAgentId(agentKey);
  const actorPart = sanitizeSessionPart(context?.actor?.userId || context?.actor?.displayName || "user");
  const sessionPart = sanitizeSessionPart(agentKey);
  const sessionKey = `agent:${openclawAgentId}:tripzos-${sessionPart}-${actorPart}`;
  const prompt = buildAgentPrompt({ agentKey, agentName, messages, context });
  const env = {
    ...process.env,
    PATH: [
      process.env.PATH,
      "/home/ubuntu/.npm-global/bin",
      `${process.env.HOME || ""}/.npm-global/bin`,
    ].filter(Boolean).join(":"),
  };

  try {
    const { stdout, stderr } = await execFileAsync(
      OPENCLAW_CLI,
      [
        "agent",
        "--agent",
        openclawAgentId,
        "--session-key",
        sessionKey,
        "--message",
        prompt,
        "--json",
        "--timeout",
        String(Math.ceil(OPENCLAW_AGENT_TIMEOUT_MS / 1000)),
      ],
      {
        env,
        signal,
        timeout: OPENCLAW_AGENT_TIMEOUT_MS,
        maxBuffer: 1024 * 1024 * 4,
      },
    );
    const reply = parseOpenClawAgentReply(stdout);
    if (reply) return { reply, openclawAgentId, stderr };
    return { reply: "I ran the agent, but OpenClaw returned an empty reply.", openclawAgentId, stderr };
  } catch (error) {
    const message = error instanceof Error ? error.message : "OpenClaw agent command failed.";
    const stderr = typeof error?.stderr === "string" ? error.stderr : "";
    throw new Error(`OpenClaw agent '${openclawAgentId}' failed: ${message}${stderr ? `\n${stderr}` : ""}`);
  }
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

function taskContextRow(row) {
  const task = sbRowToTask(row);
  return {
    id: task.id,
    publicId: task.publicId,
    url: task.url,
    title: task.title,
    description: task.description ? String(task.description).slice(0, 350) : null,
    status: task.status,
    priority: task.priority,
    dueAt: task.due_at,
    effortMinutes: task.effort_minutes,
    streamId: task.stream_id,
    projectId: task.project_id,
    goalId: task.goal_id,
    assigneeId: task.assignee_id,
    stream: task.stream,
    project: task.project,
    goal: task.goal,
    owner: task.assignee || "Sanjeet",
    area: task.area,
    blocker: task.status === "blocked" ? task.description?.slice(0, 240) || null : null,
    reviewRequestedAction: task.reviewRequestedAction,
    updatedAt: row.updated_at || null,
    contributesToGoal: row.contributes_to_goal ?? true,
  };
}

async function authoritativeBrainContext(clientContext = {}, messages = [], actor = null, surface = "chat", conversation = null) {
  const requestId = randomUUID();
  const snapshotAt = now();
  if (!supabase) {
    return {
      context: { ...clientContext, contextVersion: 2, surface },
      meta: { requestId, contextVersion: 2, snapshotAt, surface, source: "client-fallback", warnings: ["Server storage is unavailable."] },
    };
  }

  const warnings = [];
  try {
    const ownerId = actor?.workspace_owner_id || clientContext?.actor?.workspaceOwnerId || await getOwnerId();
    const focus = clientContext?.focusedReference || clientContext?.focus || null;
    const latestMessage = [...messages].reverse().find((message) => message?.role === "user")?.content || "";
    const [streamsResult, projectsResult, peopleResult, tasksResult] = await Promise.all([
      supabase.from("streams").select("id,name,area:areas(kind)").eq("owner_id", ownerId).order("name"),
      supabase.from("projects").select("id,name,stream_id,objective,current_focus,health,target_date").eq("owner_id", ownerId).order("name"),
      supabase.from("people").select("id,name,kind,agent_key,status,capabilities").eq("owner_id", ownerId).order("name"),
      supabase.from("tasks").select(SB_TASK_SELECT).eq("owner_id", ownerId).order("updated_at", { ascending: false }).limit(240),
    ]);
    for (const result of [streamsResult, projectsResult, peopleResult, tasksResult]) {
      if (result.error) throw new Error(result.error.message);
    }

    let goalsResult = await supabase
      .from("goals_with_rollup")
      .select("*, area:areas(kind)")
      .eq("owner_id", ownerId)
      .order("target_date", { ascending: true, nullsFirst: false });
    if (goalsResult.error) {
      warnings.push("Goal rollup migration is not active; using metric-only goal context.");
      goalsResult = await supabase.from("goals").select("*, area:areas(kind)").eq("owner_id", ownerId).order("target_date", { ascending: true, nullsFirst: false });
    }
    if (goalsResult.error) throw new Error(goalsResult.error.message);

    let vocabulary = [];
    const vocabularyResult = await supabase
      .from("workspace_vocabulary")
      .select("canonical_text,aliases,term_type,entity_id,pronunciation_hint")
      .eq("owner_id", ownerId)
      .eq("active", true);
    if (!vocabularyResult.error) vocabulary = vocabularyResult.data || [];

    const people = (peopleResult.data || []).map((person) => ({
      id: person.id,
      name: person.name,
      kind: person.kind || "human",
      agentKey: person.agent_key || null,
      status: person.status || null,
      capabilities: person.capabilities || [],
      aliases: vocabulary.filter((term) => term.entity_id === person.id || term.canonical_text.toLowerCase() === person.name.toLowerCase()).flatMap((term) => term.aliases || []),
    }));
    const actorPerson = people.find((person) => normalizeForDuplicate(person.name) === normalizeForDuplicate(actor?.name));
    const verifiedActor = actor
      ? {
          userId: actor.user_id || null,
          displayName: readableActorName(actor) || actor.name || "TripzOS teammate",
          role: actor.role || "member",
          workspaceOwnerId: ownerId,
          canWrite: actor.can_write !== false,
          isWorkspaceOwner: actor.user_id === ownerId || actor.role === "owner" || actor.role === "admin",
          taskScope: actor.task_scope || (actor.role === "admin" || actor.role === "owner" ? "all" : "assigned"),
          canFinalizeTasks: Boolean(actor.can_finalize_tasks || actor.role === "admin" || actor.role === "owner"),
          personId: actorPerson?.id || null,
        }
      : clientContext?.actor || null;

    const tasks = (tasksResult.data || []).map(taskContextRow);
    const visibleTasks = verifiedActor?.taskScope === "assigned"
      ? actorPerson
        ? tasks.filter((task) => task.assigneeId === actorPerson.id)
        : []
      : tasks;
    const ranked = rankContextTasks(visibleTasks, { message: latestMessage, focus, actorPersonId: actorPerson?.id });
    const open = ranked.filter((task) => !["done", "skipped"].includes(task.status));
    const today = String(clientContext?.today || new Date().toISOString().slice(0, 10));
    const datePart = (value) => value ? String(value).slice(0, 10) : null;
    const tomorrowDate = new Date(`${today}T12:00:00Z`);
    tomorrowDate.setUTCDate(tomorrowDate.getUTCDate() + 1);
    const tomorrow = tomorrowDate.toISOString().slice(0, 10);
    const goals = (goalsResult.data || []).map((goal) => {
      const linked = tasks.filter((task) => task.goalId === goal.id);
      const included = linked.filter((task) => task.contributesToGoal !== false && task.status !== "skipped");
      const completed = included.filter((task) => task.status === "done").length;
      const blocked = included.filter((task) => task.status === "blocked").length;
      const skipped = linked.filter((task) => task.contributesToGoal !== false && task.status === "skipped").length;
      const excluded = linked.filter((task) => task.contributesToGoal === false).length;
      const progressMode = goal.progress_mode || (goal.target_value == null ? "task" : "metric");
      const currentValue = Number(goal.effective_current_value ?? (progressMode === "task" ? completed : goal.current_value) ?? 0);
      const rawTarget = goal.effective_target_value ?? (progressMode === "task" && goal.target_value == null ? included.length : goal.target_value);
      const targetValue = rawTarget == null ? null : Number(rawTarget);
      const derivedProgress = targetValue && targetValue > 0 ? Math.min(100, Math.max(0, Math.round((currentValue / targetValue) * 100))) : 0;
      const progress = Number(goal.effective_progress ?? derivedProgress);
      const health = goal.rollup_health || (goal.status === "completed" ? "completed" : progressMode === "task" && progress >= 100 && targetValue ? "ready" : blocked ? "blocked" : included.length ? "in_progress" : "empty");
      return {
        id: goal.id,
        publicId: goal.public_id || null,
        url: goal.public_id ? `${TRIPZOS_APP_URL}/goals/${goal.public_id}` : null,
        title: goal.title,
        area: goal.area?.kind === "personal" ? "Personal" : "Work",
        streamId: goal.stream_id || null,
        projectId: goal.project_id || null,
        metric: goal.metric || null,
        currentValue,
        targetValue,
        targetDate: goal.target_date || null,
        progress,
        status: goal.status || "active",
        progressMode,
        rollup: {
          included: Number(goal.task_included_count ?? included.length),
          completed: Number(goal.task_completed_count ?? completed),
          blocked: Number(goal.task_blocked_count ?? blocked),
          skipped: Number(goal.task_skipped_count ?? skipped),
          excluded: Number(goal.task_excluded_count ?? excluded),
          health,
        },
      };
    });

    let focusedGoalPlan = null;
    if (focus?.kind === "goal") {
      const planResult = await supabase.from("goal_plans").select("goal_id,content_md").eq("owner_id", ownerId).eq("goal_id", focus.id).maybeSingle();
      if (!planResult.error && planResult.data) focusedGoalPlan = { goalId: planResult.data.goal_id, contentMd: planResult.data.content_md };
    }
    let focusedStreamKnowledge = null;
    const streamId = focus?.kind === "stream" ? focus.id : focus?.streamId;
    if (streamId) {
      const knowledgeResult = await supabase.from("stream_knowledge").select("stream_id,title,summary,body_md,version,updated_at").eq("owner_id", ownerId).eq("stream_id", streamId).maybeSingle();
      if (!knowledgeResult.error) focusedStreamKnowledge = knowledgeResult.data || null;
    }

    const context = {
      contextVersion: 2,
      surface,
      today,
      timeZone: clientContext?.timeZone || "Asia/Kolkata",
      timezoneOffsetMinutes: clientContext?.timezoneOffsetMinutes,
      actor: verifiedActor,
      conversation: conversation
        ? {
            id: conversation.id || null,
            summary: conversation.summary || null,
            lastDrafts: conversation.lastDrafts || null,
            recentTurnCount: Number(conversation.recentTurnCount || 0),
          }
        : null,
      focusedReference: focus,
      sourceStatus: { tasksLoaded: true, streamsLoaded: true, projectsLoaded: true, goalsLoaded: true, peopleLoaded: true, snapshotAt },
      taskSummary: {
        total: visibleTasks.length,
        open: open.length,
        dueToday: open.filter((task) => datePart(task.dueAt) === today).length,
        overdue: open.filter((task) => datePart(task.dueAt) && datePart(task.dueAt) < today).length,
        blocked: open.filter((task) => task.status === "blocked").length,
        completed: visibleTasks.filter((task) => task.status === "done").length,
      },
      streams: (streamsResult.data || []).map((stream) => ({ id: stream.id, name: stream.name, areaKind: stream.area?.kind || null })),
      projects: (projectsResult.data || []).map((project) => ({ id: project.id, name: project.name, streamId: project.stream_id, objective: project.objective, currentFocus: project.current_focus, health: project.health, targetDate: project.target_date })),
      goals,
      people,
      vocabulary,
      tasks: ranked.slice(0, 25),
      todayTasks: open.filter((task) => datePart(task.dueAt) === today).slice(0, 10),
      tomorrowTasks: open.filter((task) => datePart(task.dueAt) === tomorrow).slice(0, 10),
      focusedTasks: focus ? ranked.filter((task) =>
        (focus.kind === "task" && task.id === focus.id) ||
        (focus.kind === "stream" && task.streamId === focus.id) ||
        (focus.kind === "project" && task.projectId === focus.id) ||
        (focus.kind === "goal" && task.goalId === focus.id) ||
        (focus.kind === "person" && task.assigneeId === focus.id),
      ).slice(0, 20) : [],
      focusedGoals: focus ? goals.filter((goal) =>
        (focus.kind === "goal" && goal.id === focus.id) ||
        (focus.kind === "stream" && goal.streamId === focus.id) ||
        (focus.kind === "project" && goal.projectId === focus.id),
      ) : [],
      focusedGoalPlan,
      focusedStreamKnowledge,
    };
    return { context, meta: { requestId, contextVersion: 2, snapshotAt, surface, source: "supabase", focusedReference: focus, warnings } };
  } catch (error) {
    warnings.push(error instanceof Error ? error.message : "Authoritative context failed.");
    console.warn(JSON.stringify({ event: "brain_context_fallback", requestId, surface, warnings }));
    return {
      context: { ...clientContext, contextVersion: 2, surface },
      meta: { requestId, contextVersion: 2, snapshotAt, surface, source: "client-fallback", warnings },
    };
  }
}

async function handleAiChat(body, actor = null, onPhase = () => {}, signal) {
  const messages = toAnthropicMessages(body.messages);
  if (messages.length === 0) throw new Error("No message to respond to.");
  onPhase("syncing_context", "Syncing current workspace context…");
  const resolved = await authoritativeBrainContext(body.context, messages, actor, body.surface || "chat", body.conversation || null);
  const context = resolved.context;
  const latestMessage = messages[messages.length - 1]?.content || "";
  onPhase("resolving_references", "Relating names, tasks, and recent conversation…");
  const hints = buildChatHints(latestMessage, context);
  // Heuristics are demoted to hints: the model decides + phrases (no canned replies).
  onPhase("thinking", "Brain is thinking through the request…");
  const input = await runForcedTool({
    model: CHAT_MODEL,
    system: systemWithHints(CHAT_SYSTEM, context, hints),
    messages,
    tool: ORBIT_RESPOND_TOOL,
    signal,
  });
  const fallbackTaskRaw = fallbackTaskDraft(latestMessage, context);
  const fallbackTask = fallbackTaskRaw
    ? normalizeTaskAssignment(fallbackTaskRaw, context, { defaultToActor: true })
    : null;
  const taskDrafts = normalizeScopedDrafts(input.task_drafts ?? [], context, { allowGoalId: true })
    .map((draft) => normalizeTaskAssignment(draft, context, { defaultToActor: true }));
  const taskUpdateDrafts = normalizeTaskUpdateDrafts(input.task_update_drafts ?? [], context, hints);
  const workoutDrafts = input.workout_drafts ?? [];
  const rawGoalDrafts = input.goal_drafts ?? [];
  const goalDrafts = normalizeScopedDrafts(rawGoalDrafts, context)
    .filter((draft) => !findGoalDuplicate(draft?.title, context));
  const goalUpdateDrafts = normalizeGoalUpdateDrafts(input.goal_update_drafts ?? [], context);
  const goalPlanDrafts = normalizeGoalPlanDrafts(input.goal_plan_drafts ?? [], context);
  const goalDeleteDrafts = normalizeGoalDeleteDrafts(input.goal_delete_drafts ?? [], context);
  const rescheduleDrafts = input.reschedule_drafts ?? [];
  onPhase("validating_actions", "Validating suggested actions against TripzOS…");
  const drafts = {
    tasks: taskDrafts.length || !fallbackTask ? taskDrafts : [fallbackTask],
    taskUpdates: taskUpdateDrafts,
    workouts: workoutDrafts,
    goals: goalDrafts,
    goalUpdates: goalUpdateDrafts,
    goalPlans: goalPlanDrafts,
    goalDeletes: goalDeleteDrafts,
    reschedules: rescheduleDrafts,
  };
  return {
    reply: safeDraftReply(input.reply || "", drafts, !!fallbackTask, rawGoalDrafts.length > goalDrafts.length),
    drafts,
    contextMeta: resolved.meta,
  };
}

function goalsById(context) {
  const goals = Array.isArray(context?.goals) ? context.goals : [];
  const map = new Map();
  for (const goal of goals) {
    if (goal?.id) map.set(goal.id, goal);
    if (goal?.publicId) map.set(goal.publicId, goal);
  }
  return map;
}

function focusedGoal(context) {
  const focus = context?.focusedReference;
  if (focus?.kind !== "goal") return null;
  const goal = goalsById(context).get(focus.id);
  return goal || { id: focus.id, title: focus.name };
}

function normalizeGoalUpdateDrafts(drafts, context) {
  const byId = goalsById(context);
  const focus = focusedGoal(context);
  return (Array.isArray(drafts) ? drafts : [])
    .map((draft) => {
      if (!draft || typeof draft !== "object") return null;
      const matched = byId.get(draft.goalId);
      const id = matched?.id || focus?.id;
      if (!id) return null;
      const goal = matched || byId.get(id) || focus;
      return { ...draft, goalId: id, goalTitle: draft.goalTitle || goal?.title || "Selected goal" };
    })
    .filter(Boolean);
}

function normalizeGoalPlanDrafts(drafts, context) {
  const byId = goalsById(context);
  const focus = focusedGoal(context);
  return (Array.isArray(drafts) ? drafts : [])
    .map((draft) => {
      if (!draft || typeof draft !== "object") return null;
      const matched = byId.get(draft.goalId);
      const id = matched?.id || focus?.id;
      if (!id || !draft.contentMd) return null;
      const goal = matched || byId.get(id) || focus;
      return { ...draft, goalId: id, goalTitle: draft.goalTitle || goal?.title || "Selected goal" };
    })
    .filter(Boolean);
}

function normalizeGoalDeleteDrafts(drafts, context) {
  const byId = goalsById(context);
  const focus = focusedGoal(context);
  return (Array.isArray(drafts) ? drafts : [])
    .map((draft) => {
      if (!draft || typeof draft !== "object") return null;
      const matched = byId.get(draft.goalId);
      const id = matched?.id || focus?.id;
      if (!id) return null;
      const goal = matched || byId.get(id) || focus;
      return {
        ...draft,
        goalId: id,
        goalTitle: draft.goalTitle || goal?.title || "Selected goal",
        reason: draft.reason || "Delete duplicate or junk goal.",
      };
    })
    .filter(Boolean);
}

function normalizeScopedDrafts(drafts, context, options = {}) {
  const focus = context?.focusedReference;
  if (!focus || !Array.isArray(drafts)) return Array.isArray(drafts) ? drafts : [];
  return drafts.map((draft) => {
    if (!draft || typeof draft !== "object") return draft;
    if (focus.kind === "project") {
      return {
        ...draft,
        streamId: draft.streamId ?? focus.streamId ?? null,
        projectId: draft.projectId ?? focus.projectId ?? focus.id,
      };
    }
    if (focus.kind === "stream") {
      return {
        ...draft,
        streamId: draft.streamId ?? focus.streamId ?? focus.id,
      };
    }
    if (options.allowGoalId && focus.kind === "goal") {
      return {
        ...draft,
        goalId: draft.goalId ?? focus.id,
      };
    }
    return draft;
  });
}

function peopleFromContext(context) {
  return Array.isArray(context?.people) ? context.people.filter((person) => person?.id && person?.name) : [];
}

function findPersonByName(name, context) {
  return resolveUniqueEntity(name, peopleFromContext(context));
}

function taskRowsFromContext(context) {
  const candidates = [
    ...(Array.isArray(context?.tasks) ? context.tasks : []),
    ...(Array.isArray(context?.focusedTasks) ? context.focusedTasks : []),
    ...(Array.isArray(context?.todayTasks) ? context.todayTasks : []),
    ...(Array.isArray(context?.tomorrowTasks) ? context.tomorrowTasks : []),
    // Temporary v1 compatibility while older callers are phased out.
    ...(Array.isArray(context?.openTasks) ? context.openTasks : []),
    ...(Array.isArray(context?.recentTasks) ? context.recentTasks : []),
    ...(Array.isArray(context?.myTasks) ? context.myTasks : []),
  ];
  const byId = new Map();
  for (const task of candidates) {
    if (task?.id && !byId.has(task.id)) byId.set(task.id, task);
  }
  return [...byId.values()];
}

function normalizeTaskAssignment(draft, context, options = {}) {
  if (!draft || typeof draft !== "object") return draft;
  const people = peopleFromContext(context);
  const byId = new Map(people.map((person) => [person.id, person]));
  const hasAssigneeId = Object.prototype.hasOwnProperty.call(draft, "assigneeId");
  const hasAssigneeName = Object.prototype.hasOwnProperty.call(draft, "assigneeName");

  if (!options.defaultToActor && !hasAssigneeId && !hasAssigneeName) return draft;

  if (hasAssigneeId && draft.assigneeId === null) {
    return { ...draft, assigneeId: null, assigneeName: draft.assigneeName ?? "Sanjeet" };
  }

  if (draft.assigneeId && byId.has(draft.assigneeId)) {
    const person = byId.get(draft.assigneeId);
    return { ...draft, assigneeName: draft.assigneeName || person.name };
  }

  const named = hasAssigneeName ? findPersonByName(draft.assigneeName, context) : null;
  if (named) return { ...draft, assigneeId: named.id, assigneeName: named.name };

  if (options.defaultToActor && !hasAssigneeId && !hasAssigneeName && !context?.actor?.isWorkspaceOwner) {
    const actorPerson = findPersonByName(context?.actor?.displayName, context);
    if (actorPerson) return { ...draft, assigneeId: actorPerson.id, assigneeName: actorPerson.name };
  }

  if (!options.defaultToActor) {
    const { assigneeId, assigneeName, ...rest } = draft;
    return rest;
  }

  return { ...draft, assigneeId: null, assigneeName: null };
}

function normalizeTaskUpdateDrafts(drafts, context, hints) {
  const tasks = taskRowsFromContext(context);
  const byId = new Map();
  for (const task of tasks) {
    if (task?.id) byId.set(task.id, task);
    if (task?.publicId) byId.set(task.publicId, task);
  }
  const referencedId = hints?.referencedTask?.id;
  return (Array.isArray(drafts) ? drafts : [])
    .map((draft) => {
      if (!draft || typeof draft !== "object") return null;
      if (byId.has(draft.taskId)) {
        const matched = byId.get(draft.taskId);
        return normalizeTaskAssignment({ ...draft, taskId: matched.id, taskTitle: draft.taskTitle || matched.title }, context);
      }
      if (referencedId && byId.has(referencedId)) {
        const referenced = byId.get(referencedId);
        return normalizeTaskAssignment({
          ...draft,
          taskId: referencedId,
          taskTitle: draft.taskTitle || referenced?.title || "Selected task",
        }, context);
      }
      const titleMatch = findReferencedTask(draft.taskTitle || "", context);
      if (titleMatch?.id && byId.has(titleMatch.id)) {
        return normalizeTaskAssignment({
          ...draft,
          taskId: titleMatch.id,
          taskTitle: draft.taskTitle || titleMatch.title || "Selected task",
        }, context);
      }
      return null;
    })
    .filter(Boolean);
}

function fallbackTaskDraft(message, context) {
  const lower = String(message || "").toLowerCase();
  if (!/\b(add|create|capture|new|remind)\b/.test(lower) || !/\b(task|todo|remind|buy|call|review|update|fix|write|send)\b/.test(lower)) {
    return null;
  }
  if (/\b(bench|squat|deadlift|curl|press)\b/.test(lower) && /\b\d+\s*x\s*\d+|\d+\s*×\s*\d+|\d+\s*kg\b/i.test(lower)) return null;
  if (/\b(postpone|move|reschedule|skip|blocked)\b/.test(lower)) return null;

  const priority = lower.includes("high priority")
    ? "High"
    : lower.includes("low priority")
      ? "Low"
      : "Medium";
  const area = lower.includes("personal") ? "Personal" : lower.includes("work") ? "Work" : "Personal";
  const due = lower.includes("tomorrow") ? "tomorrow" : lower.includes("today") ? "today" : "backlog";
  const streamId = pickStreamIdForMessage(message, context, area);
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
    streamId,
    projectId: null,
    goalId: null,
    assigneeId: null,
    assigneeName: null,
    priority,
    due,
    dueAt: null,
    effortMinutes: null,
    tags: [],
  };
}

function pickStreamIdForMessage(message, context, area) {
  const streams = Array.isArray(context?.streams) ? context.streams : [];
  const lower = String(message || "").toLowerCase();
  const wantedAreaKind = area === "Work" ? "work" : "personal";
  const scoped = streams.filter((s) => !s.areaKind || s.areaKind === wantedAreaKind);
  const byName = (patterns) => scoped.find((s) => patterns.some((p) => String(s.name || "").toLowerCase().includes(p)))?.id ?? null;
  if (/\b(gym|workout|fitness|health|leg|legs|push|pull|chest|back|shoulder|arms|cardio|train|training)\b/.test(lower)) {
    return byName(["health", "fitness", "gym"]);
  }
  if (/\b(learn|learning|read|study|course|book)\b/.test(lower)) return byName(["learning"]);
  if (/\b(habit|routine|mindset|meditat|journal)\b/.test(lower)) return byName(["habit", "mindset"]);
  if (area === "Work") return scoped[0]?.id ?? null;
  return null;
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
  const uniqueTasks = taskRowsFromContext(context);
  const readableMatch = String(message || "").match(/\bT\s*S[\s_#-]*[1-9][0-9]*\b/i);
  const readable = readableMatch ? normalizeReadableId(readableMatch[0], "task") : null;
  if (readable) {
    const exact = uniqueTasks.find((task) => task.publicId === readable.publicId);
    if (exact) return { ...exact, score: Number.POSITIVE_INFINITY };
  }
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

function safeDraftReply(reply, drafts, usedFallback, removedDuplicateGoal = false) {
  const hasDrafts =
    drafts.tasks.length > 0 ||
    drafts.taskUpdates.length > 0 ||
    drafts.workouts.length > 0 ||
    (drafts.goals?.length ?? 0) > 0 ||
    (drafts.goalUpdates?.length ?? 0) > 0 ||
    (drafts.goalPlans?.length ?? 0) > 0 ||
    (drafts.goalDeletes?.length ?? 0) > 0 ||
    drafts.reschedules.length > 0;
  if (usedFallback) return "I prepared a task draft for you to review before saving.";
  if (removedDuplicateGoal && !hasDrafts) {
    return "That goal already exists in Orbit. I did not create a duplicate; use the existing goal's plan or add next-action tasks under it.";
  }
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


/** Split a reply into word-sized chunks so the client renders it progressively. */
function replyChunks(text) {
  return String(text || "").match(/\S+\s*/g) ?? [String(text || "")];
}

/**
 * Emit one client-rendered draft as a synthesized AI-SDK tool part. Nothing runs
 * server-side — the owner confirms each card in the PWA. Using tool parts means
 * the existing makeAssistantToolUI cards render these regardless of whether the
 * model provider supports native function calling.
 */
function writeDraftTool(writer, toolName, input) {
  const toolCallId = randomUUID();
  writer.write({ type: "tool-input-available", toolCallId, toolName, input });
  writer.write({ type: "tool-output-available", toolCallId, output: input });
}

async function aiSdkRoute(req, res, actor = null) {
  if (!authorized(req)) return send(res, 401, { error: "Unauthorized" });
  const requestAbort = new AbortController();
  const abortDisconnectedRequest = () => {
    if (!res.writableEnded) requestAbort.abort();
  };
  res.once("close", abortDisconnectedRequest);
  try {
    const body = await json(req);
    const uiMessages = Array.isArray(body.messages) ? body.messages : [];
    const stream = createUIMessageStream({
      originalMessages: uiMessages,
      async execute({ writer }) {
        writer.write({ type: "start" });
        const writePhase = (phase, label) => writer.write({
          type: "data-brain-status",
          data: { phase, label, at: now() },
          transient: true,
        });
        writePhase("loading_conversation", "Loading recent conversation…");
        const agentReference = body.context?.focusedReference?.kind === "person" && body.context?.focusedReference?.agentKey
          ? body.context.focusedReference
          : null;
        // Drive the draft cards from the reliable forced/JSON extraction so they
        // appear on EVERY provider — including OpenClaw gateways that don't do
        // native function calling. handleAiChat returns { reply, drafts }; we
        // stream the reply text and synthesize a tool part per draft, which the
        // client's makeAssistantToolUI cards render.
        const clientTurns = uiMessagesToChatTurns(uiMessages);
        let conversationBundle;
        try {
          conversationBundle = await getBrainConversation(actor, body.context, body.surface || "chat", { create: true, limit: 60 });
          const latestUserMessage = [...uiMessages].reverse().find((message) => message?.role === "user" && textFromUiMessage(message).trim());
          if (latestUserMessage) {
            await persistBrainMessage(conversationBundle, actor, {
              clientMessageId: latestUserMessage.id || null,
              role: "user",
              content: textFromUiMessage(latestUserMessage),
              status: "completed",
            });
          }
        } catch (error) {
          console.warn(JSON.stringify({ event: "brain_conversation_load_failed", error: error instanceof Error ? error.message : "unknown" }));
          conversationBundle = { available: false, conversation: null, messages: [], summary: null, lastDrafts: null, warning: "Conversation storage is temporarily unavailable; using this device's history." };
        }
        const chatTurns = mergeConversationTurns(conversationBundle.messages, clientTurns);
        const conversationMemory = {
          id: conversationBundle.conversation?.id || null,
          summary: conversationBundle.summary,
          lastDrafts: conversationBundle.lastDrafts,
          recentTurnCount: conversationBundle.messages.length,
        };
        writePhase("syncing_context", "Syncing current workspace context…");
        const agentResolved = agentReference
          ? await authoritativeBrainContext(body.context, chatTurns, actor, "person_agent", conversationMemory)
          : null;
        let result;
        if (agentReference) {
          writePhase("thinking", `Connecting with ${agentReference.name || "the assigned agent"}…`);
          result = {
            ...(await runOpenClawAgentChat({
                agentKey: agentReference.agentKey,
                agentName: agentReference.name,
                messages: chatTurns,
                context: agentResolved.context,
                signal: requestAbort.signal,
            })),
            drafts: {},
            contextMeta: agentResolved.meta,
          };
        } else {
          result = await handleAiChat({
              messages: chatTurns,
              context: body.context,
              surface: body.surface || "chat",
              conversation: conversationMemory,
          }, actor, writePhase, requestAbort.signal);
        }
        const { reply, drafts, contextMeta } = result;
        if (conversationBundle.warning) {
          contextMeta.warnings = [...new Set([...(contextMeta.warnings || []), conversationBundle.warning])];
        }
        writer.write({ type: "data-context-meta", data: contextMeta, transient: true });
        const textId = randomUUID();
        writer.write({ type: "text-start", id: textId });
        for (const chunk of replyChunks(reply)) writer.write({ type: "text-delta", id: textId, delta: chunk });
        writer.write({ type: "text-end", id: textId });
        for (const d of drafts.tasks ?? []) writeDraftTool(writer, "create_task_draft", d);
        for (const d of drafts.taskUpdates ?? []) writeDraftTool(writer, "update_task_draft", d);
        for (const d of drafts.workouts ?? []) writeDraftTool(writer, "log_workout_draft", d);
        for (const d of drafts.goals ?? []) writeDraftTool(writer, "create_goal_draft", d);
        for (const d of drafts.goalUpdates ?? []) writeDraftTool(writer, "update_goal_draft", d);
        for (const d of drafts.goalPlans ?? []) writeDraftTool(writer, "update_goal_plan_draft", d);
        for (const d of drafts.goalDeletes ?? []) writeDraftTool(writer, "delete_goal_draft", d);
        for (const d of drafts.reschedules ?? []) writeDraftTool(writer, "propose_reschedule", d);
        writePhase("saving_conversation", "Saving this conversation…");
        try {
          await persistBrainMessage(conversationBundle, actor, {
            clientMessageId: randomUUID(),
            role: "assistant",
            content: reply,
            parts: { drafts },
            requestId: contextMeta.requestId,
            contextMeta,
            status: "completed",
          });
          await refreshBrainConversationSummary(conversationBundle, actor);
        } catch (error) {
          console.warn(JSON.stringify({ event: "brain_conversation_save_failed", requestId: contextMeta.requestId, error: error instanceof Error ? error.message : "unknown" }));
        }
        writer.write({
          type: "data-conversation-meta",
          data: {
            persisted: Boolean(conversationBundle.available && conversationBundle.conversation),
            conversationId: conversationBundle.conversation?.id || null,
            warning: conversationBundle.warning || null,
          },
          transient: true,
        });
        writePhase("complete", "Response ready");
        writer.write({ type: "finish" });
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
    res.off("close", abortDisconnectedRequest);
    if (requestAbort.signal.aborted) return;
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
  const tasks = taskRowsFromContext(context);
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

function findGoalDuplicate(message, context) {
  const goals = Array.isArray(context?.goals) ? context.goals : [];
  const readableMatch = String(message || "").match(/\bG\s*L[\s_#-]*[1-9][0-9]*\b/i);
  const readable = readableMatch ? normalizeReadableId(readableMatch[0], "goal") : null;
  if (readable) {
    const exact = goals.find((goal) => goal.publicId === readable.publicId);
    if (exact) return { ...exact, score: Number.POSITIVE_INFINITY };
  }
  const messageTokens = tokenizeForDuplicate(message);
  if (messageTokens.size < 2) return null;
  const normalizedMessage = normalizeForDuplicate(message);
  let best = null;

  for (const goal of goals) {
    const titleTokens = tokenizeForDuplicate(goal.title);
    if (titleTokens.size < 2) continue;
    const normalizedTitle = normalizeForDuplicate(goal.title);
    const overlap = [...titleTokens].filter((token) => messageTokens.has(token)).length;
    const coverage = overlap / titleTokens.size;
    const precision = overlap / messageTokens.size;
    const exactTitle = normalizedTitle && normalizedMessage.includes(normalizedTitle);
    if (!exactTitle && coverage < 0.72 && !(coverage >= 0.55 && precision >= 0.45)) continue;
    const score = exactTitle ? 10 : coverage + precision;
    if (!best || score > best.score) best = { ...goal, score };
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

async function handleBrief(body, actor = null) {
  const resolved = await authoritativeBrainContext(body.context, [], actor, body.surface || "daily_brief");
  const summary = await runText({
    model: BRIEF_MODEL,
    system: systemWithContext(BRIEF_SYSTEM, resolved.context),
    messages: [{ role: "user", content: "Write today's briefing." }],
    maxTokens: 400,
  });
  return { summary, contextMeta: resolved.meta };
}

async function handleWeeklyReview(body, actor = null) {
  const resolved = await authoritativeBrainContext(body.context, [], actor, body.surface || "weekly_review");
  const input = await runForcedTool({
    model: BRIEF_MODEL,
    system: systemWithContext(REVIEW_SYSTEM, resolved.context),
    messages: [{ role: "user", content: "Prepare this week's review." }],
    tool: ORBIT_REVIEW_TOOL,
    maxTokens: 900,
  });
  return { summary: input.summary || "", recommendations: input.recommendations ?? [], contextMeta: resolved.meta };
}

async function handleReschedule(body, actor = null) {
  const resolved = await authoritativeBrainContext(body.context, [{ role: "user", content: body.reason || "" }], actor, body.surface || "reschedule");
  const input = await runForcedTool({
    model: CHAT_MODEL,
    system: systemWithContext(RESCHEDULE_SYSTEM, resolved.context),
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
    dueAt: input.dueAt ?? input.taskPatch?.dueAt ?? null,
    taskPatch: input.taskPatch
      ? normalizeTaskAssignment({
          ...input.taskPatch,
          taskId: input.taskPatch.taskId || body.task?.id || null,
          dueAt: input.taskPatch.dueAt ?? input.dueAt ?? null,
        }, resolved.context)
      : input.dueAt
        ? { taskId: body.task?.id || null, dueAt: input.dueAt }
        : null,
    contextMeta: resolved.meta,
  };
}

/** Wrap an AI handler with auth + uniform error mapping. */
async function aiRoute(req, res, handler, actor = null) {
  if (!authorized(req)) return send(res, 401, { error: "Unauthorized" });
  try {
    const body = await json(req);
    return send(res, 200, await handler(body, actor));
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

async function handleMcp(body, actor = { name: "local-dev", role: "admin" }) {
  if (body.method === "initialize") {
    const requested = body.params?.protocolVersion;
    const protocolVersion = MCP_PROTOCOL_VERSIONS.includes(requested) ? requested : MCP_PROTOCOL_VERSIONS[0];
    return mcpResponse(body.id, {
      protocolVersion,
      capabilities: { tools: {}, resources: {} },
      serverInfo: { name: "orbit-brain", version: "0.1.0" },
      instructions: `Call brain_get_tool_guide to understand the permission-filtered TripzOS tool catalog. Retrieve authoritative context before planning, never invent record IDs, and use audited mutation tools for changes. Authenticated as ${actor.name} (${actor.role}).`,
    });
  }
  if (body.method === "notifications/initialized") return null;
  if (body.method === "ping") return mcpResponse(body.id, {});
  if (body.method === "tools/list") return mcpResponse(body.id, { tools: visibleTools(actor) });
  if (body.method === "tools/call") {
    try {
      return mcpResponse(body.id, mcpToolResult(await callTool(body.params?.name, body.params?.arguments, actor)));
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

const server = createServer(async (req, res) => {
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
        storage: supabase ? "supabase" : "memory-prototype",
        production_ready: Boolean(supabase),
        auth_clients: BRAIN_ACCESS_TOKENS.length,
        voice: voiceConfigured(),
      });
    if (!originAllowed(req)) return send(res, 403, { error: "Origin not allowed" });
    const auth = authContext(req);
    if (!auth.ok) return send(res, 401, { error: "Unauthorized" });
    let requestActor;
    try {
      requestActor = await verifiedRequestActor(req, auth.actor);
    } catch (error) {
      if (/invalid tripzos user session/i.test(error instanceof Error ? error.message : "")) {
        return send(res, 401, { error: "Unauthorized" });
      }
      throw error;
    }
    if (req.method === "GET" && url.pathname === "/api/tasks") return send(res, 200, { tasks: await repo.listTasks() });
    if (req.method === "POST" && url.pathname === "/api/tasks") {
      ensureToolAccess("brain_capture", requestActor);
      const body = await json(req);
      const task = await repo.createTask(body, "external_api", requestActor);
      if (normalizeAccessRole(requestActor?.role) === "agent" && task?.id) {
        const boundAgentKey = actorAgentKey(requestActor);
        if (!boundAgentKey) throw new Error("Task creation requires a token-bound agent identity");
        const assigned = await repo.assignTaskToAgent(task.id, boundAgentKey, "Agent-created task assigned to its authenticated creator.", "external_api", requestActor);
        return send(res, 201, { task: assigned?.task || task });
      }
      return send(res, 201, { task });
    }
    if (req.method === "POST" && url.pathname === "/api/brain/context") {
      const body = await json(req);
      return send(res, 200, await repo.context(body.query || "", body.depth));
    }
    if (req.method === "POST" && url.pathname === "/api/brain/chat") {
      const body = await json(req);
      return send(res, 200, await repo.capture(body.message || "", body.source_channel || "pwa_chat", requestActor));
    }
    if (req.method === "POST" && url.pathname === "/api/brain/voice/transcribe") {
      return send(res, 200, await handleVoiceTranscription(req, requestActor));
    }
    if (req.method === "POST" && url.pathname === "/api/brain/voice/speech") {
      return sendBinary(res, 200, await handleVoiceSpeech(await json(req)), "audio/wav");
    }
    if (req.method === "POST" && url.pathname === "/api/brain/context-snapshot") {
      const body = await json(req);
      const messages = body.message ? [{ role: "user", content: String(body.message) }] : [];
      return send(res, 200, await authoritativeBrainContext(body.context || {}, messages, requestActor, body.surface || "context_debug"));
    }
    if (req.method === "POST" && url.pathname === "/api/brain/conversations/load") {
      const body = await json(req);
      const bundle = await getBrainConversation(requestActor, body.context || {}, body.surface || "chat", {
        create: false,
        limit: Math.min(100, Math.max(1, Number(body.limit) || 60)),
      });
      return send(res, 200, {
        storage: bundle.available ? "supabase" : "device",
        persisted: Boolean(bundle.available && bundle.conversation),
        conversation: bundle.conversation
          ? {
              id: bundle.conversation.id,
              title: bundle.conversation.title,
              summary: bundle.summary,
              updatedAt: bundle.conversation.updated_at,
              scopeKey: bundle.conversation.scope_key,
            }
          : null,
        messages: conversationUiMessages(bundle),
        warning: bundle.warning,
      });
    }
    if (req.method === "POST" && url.pathname === "/api/brain/conversations/reset") {
      const body = await json(req);
      return send(res, 200, await resetBrainConversation(requestActor, body.context || {}, body.surface || "chat"));
    }
    // --- Brain AI (Phase 6C): Claude-backed structured drafts ---------------
    if (req.method === "POST" && url.pathname === "/api/brain/ai-sdk-chat") return aiSdkRoute(req, res, requestActor);
    if (req.method === "POST" && url.pathname === "/api/brain/ai-chat") return aiRoute(req, res, handleAiChat, requestActor);
    if (req.method === "POST" && url.pathname === "/api/brain/brief") return aiRoute(req, res, handleBrief, requestActor);
    if (req.method === "POST" && url.pathname === "/api/brain/weekly-review") return aiRoute(req, res, handleWeeklyReview, requestActor);
    if (req.method === "POST" && url.pathname === "/api/brain/reschedule") return aiRoute(req, res, handleReschedule, requestActor);
    if (req.method === "GET" && url.pathname === "/api/workspace/proposals") {
      return send(res, 200, { proposals: await repo.workspaceGetProposals(url.searchParams.get("status") || undefined) });
    }
    if (req.method === "POST" && url.pathname === "/api/workspace/proposals") {
      return send(res, 201, { proposal: await repo.workspaceCreateProposal(await json(req), "external_api", requestActor) });
    }
    const workspaceMatch = url.pathname.match(/^\/api\/workspace\/proposals\/([^/]+)$/);
    if (req.method === "GET" && workspaceMatch) {
      const proposal = await repo.workspaceGetProposal(workspaceMatch[1]);
      return proposal ? send(res, 200, { proposal }) : send(res, 404, { error: "Workspace proposal not found" });
    }
    if (req.method === "PATCH" && workspaceMatch) {
      const proposal = await repo.workspaceUpdateProposal(workspaceMatch[1], await json(req), "external_api", requestActor);
      return proposal ? send(res, 200, { proposal }) : send(res, 404, { error: "Workspace proposal not found" });
    }
    const workspaceCommentMatch = url.pathname.match(/^\/api\/workspace\/proposals\/([^/]+)\/comments$/);
    if (req.method === "POST" && workspaceCommentMatch) {
      const body = await json(req);
      const proposal = await repo.workspaceAddComment(workspaceCommentMatch[1], body.body, body.author_agent_key, "external_api", requestActor);
      return proposal ? send(res, 201, { proposal }) : send(res, 404, { error: "Workspace proposal not found" });
    }
    const workspaceStatusMatch = url.pathname.match(/^\/api\/workspace\/proposals\/([^/]+)\/status$/);
    if (req.method === "POST" && workspaceStatusMatch) {
      const body = await json(req);
      const proposal = await repo.workspaceSetStatus(workspaceStatusMatch[1], body.status, body.note, "external_api", requestActor);
      return proposal ? send(res, 200, { proposal }) : send(res, 404, { error: "Workspace proposal not found" });
    }
    const workspaceConvertMatch = url.pathname.match(/^\/api\/workspace\/proposals\/([^/]+)\/convert$/);
    if (req.method === "POST" && workspaceConvertMatch) {
      const body = await json(req);
      const result = await repo.workspaceConvertItems(workspaceConvertMatch[1], body.item_ids || [], "external_api", requestActor);
      return result ? send(res, 200, result) : send(res, 404, { error: "Workspace proposal not found" });
    }
    if (req.method === "POST" && url.pathname === "/api/proposals") return send(res, 201, { proposal: await repo.createProposal(await json(req)) });
    const goalMatch = url.pathname.match(/^\/api\/goals\/([^/]+)$/);
    if (req.method === "GET" && goalMatch) {
      const result = await repo.getGoal(decodeURIComponent(goalMatch[1]));
      return result ? send(res, 200, result) : send(res, 404, { error: "Goal not found or inaccessible" });
    }
    if (req.method === "PATCH" && goalMatch) {
      ensureToolAccess("brain_update_goal", requestActor);
      const body = await json(req);
      const goal = await repo.updateGoal(decodeURIComponent(goalMatch[1]), body.changes || body, body.note, "external_api", requestActor);
      return goal ? send(res, 200, { goal }) : send(res, 404, { error: "Goal not found or inaccessible" });
    }
    const taskMatch = url.pathname.match(/^\/api\/tasks\/([^/]+)$/);
    if (req.method === "GET" && taskMatch) {
      const { task, events } = await repo.getTask(decodeURIComponent(taskMatch[1]));
      return task ? send(res, 200, { task, events }) : send(res, 404, { error: "Task not found" });
    }
    if (req.method === "PATCH" && taskMatch) {
      ensureToolAccess("brain_record_event", requestActor);
      const body = await json(req);
      const reference = decodeURIComponent(taskMatch[1]);
      const { note, status, changes, ...flatChanges } = body;
      const task = normalizeAccessRole(requestActor?.role) === "agent"
        ? await repo.agentUpdateTask(reference, actorAgentKey(requestActor), {
            status: safeAgentProgressStatus("PATCH /api/tasks/:id", status),
            changes: safeAgentTaskChanges("PATCH /api/tasks/:id", changes || flatChanges),
            eventType: "agent_progress",
            note: note || "Agent updated task through the external API.",
            agentStatus: status === "blocked" ? "blocked" : "working",
          }, "external_api", requestActor)
        : await repo.updateTask(reference, changes || flatChanges, note, "external_api", requestActor);
      return task ? send(res, 200, { task }) : send(res, 404, { error: "Task not found" });
    }
    if (req.method === "DELETE" && taskMatch) {
      ensureToolAccess("brain_delete_task", requestActor);
      const result = await repo.deleteTask(decodeURIComponent(taskMatch[1]));
      return result ? send(res, 200, result) : send(res, 404, { error: "Task not found" });
    }
    const proposalMatch = url.pathname.match(/^\/api\/proposals\/([^/]+)\/decision$/);
    if (req.method === "POST" && proposalMatch) {
      const body = await json(req);
      const proposal = await repo.decideProposal(proposalMatch[1], body.decision);
      return proposal ? send(res, 200, { proposal }) : send(res, 404, { error: "Proposal not found" });
    }
    if (url.pathname === "/mcp" && req.method === "GET") return send(res, 405, { error: "SSE stream not supported. Use Streamable HTTP POST." });
    if (url.pathname === "/mcp" && req.method === "POST") {
      const reply = await handleMcp(await json(req), requestActor);
      return reply ? send(res, 200, reply) : sendEmpty(res, 202);
    }
    return send(res, 404, { error: "Not found" });
  } catch (error) {
    return send(res, 500, { error: error instanceof Error ? error.message : "Unknown error" });
  }
});

// --- lifecycle hardening (#1): bound requests, handle socket errors, shut down cleanly ---
server.requestTimeout = 30_000; // whole-request cap; also bounds the json() body read
server.headersTimeout = 20_000;
server.keepAliveTimeout = 61_000;
server.on("clientError", (err, socket) => {
  if (socket.writable) socket.end("HTTP/1.1 400 Bad Request\r\n\r\n");
});
server.on("error", (err) => console.error("Brain server error:", err));

for (const signal of ["SIGTERM", "SIGINT"]) {
  process.on(signal, () => {
    console.log(`${signal} received — closing Brain API.`);
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 10_000).unref(); // force-exit if connections linger
  });
}

server.listen(port, host, () => {
  console.log(`Orbit Brain API listening on http://${host}:${port}`);
  console.log(`MCP endpoint: http://${host}:${port}/mcp`);
  console.log(
    supabase
      ? "Storage mode: supabase (service-role; single source of truth shared with the PWA)."
      : "Storage mode: memory-prototype (set SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY to use the real DB).",
  );
});
