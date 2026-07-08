import { supabase } from "@/lib/supabase";
import type { Proposal, ProposalChange } from "@/types/domain";
import type { ProposalDecision } from "@/types/forms";
import type { Database, TaskStatusDB } from "@/types/database";
import { dbProposalToUi, uiPriorityToDb } from "@/data/mapper";
import { DEMO, demoFetchProposals, demoCreateProposal, demoDecideProposal } from "@/data/demo";

type TaskUpdate = Database["public"]["Tables"]["tasks"]["Update"];
type TaskLookup = Pick<Database["public"]["Tables"]["tasks"]["Row"], "id" | "title" | "status" | "due_at">;
type TaskPatchChange = Extract<ProposalChange, { type: "task_patch" }>;

export async function fetchProposals(
  opts: { status?: "pending" | "approved" | "rejected"; limit?: number } = {},
): Promise<Proposal[]> {
  if (DEMO) return demoFetchProposals(opts);
  let q = supabase.from("brain_proposals").select("*").order("created_at", { ascending: false });
  if (opts.status) q = q.eq("status", opts.status);
  if (opts.limit) q = q.limit(opts.limit);
  const { data, error } = await q;
  if (error) throw new Error(`Failed to load proposals: ${error.message}`);
  return data.map(dbProposalToUi);
}

export async function createProposal(
  ownerId: string,
  input: { title: string; reason: string; changes?: ProposalChange[] },
): Promise<Proposal> {
  if (DEMO) return demoCreateProposal(input);
  const { data, error } = await supabase
    .from("brain_proposals")
    .insert({
      owner_id: ownerId,
      title: input.title,
      reason: input.reason,
      changes: (input.changes ?? []) as never,
      status: "pending",
      source: "pwa",
    })
    .select("*")
    .single();
  if (error) throw new Error(`Failed to create proposal: ${error.message}`);
  return dbProposalToUi(data);
}

function isTaskPatch(change: ProposalChange): change is TaskPatchChange {
  return typeof change === "object" && change !== null && !Array.isArray(change) && change.type === "task_patch";
}

function statusForDb(status: unknown): TaskStatusDB | undefined {
  if (status === "progress" || status === "in_progress") return "in_progress";
  if (status === "todo" || status === "review" || status === "done" || status === "blocked" || status === "skipped") return status;
  return undefined;
}

function taskPatchForDb(change: TaskPatchChange) {
  const patch: TaskUpdate = { updated_at: new Date().toISOString() };
  if (typeof change.patch.title === "string" && change.patch.title.trim()) patch.title = change.patch.title.trim();
  if (change.patch.description !== undefined) patch.description = change.patch.description;
  if (change.patch.status !== undefined) patch.status = statusForDb(change.patch.status);
  if (change.patch.priority !== undefined && change.patch.priority !== null) patch.priority = uiPriorityToDb(change.patch.priority);
  if (change.patch.dueAt !== undefined) patch.due_at = change.patch.dueAt;
  if (change.patch.due_at !== undefined) patch.due_at = change.patch.due_at;
  if (change.patch.effortMinutes !== undefined) patch.effort_minutes = change.patch.effortMinutes;
  if (change.patch.effort_minutes !== undefined) patch.effort_minutes = change.patch.effort_minutes;
  if (change.patch.assigneeId !== undefined) patch.assignee_id = change.patch.assigneeId;
  if (change.patch.assignee_id !== undefined) patch.assignee_id = change.patch.assignee_id;
  if (change.patch.projectId !== undefined) patch.project_id = change.patch.projectId;
  if (change.patch.project_id !== undefined) patch.project_id = change.patch.project_id;
  if (change.patch.streamId !== undefined) patch.stream_id = change.patch.streamId;
  if (change.patch.stream_id !== undefined) patch.stream_id = change.patch.stream_id;
  if (change.patch.goalId !== undefined) patch.goal_id = change.patch.goalId;
  if (change.patch.goal_id !== undefined) patch.goal_id = change.patch.goal_id;
  if (change.patch.reviewRequestedAction !== undefined) patch.review_requested_action = change.patch.reviewRequestedAction;
  if (change.patch.review_requested_action !== undefined) patch.review_requested_action = change.patch.review_requested_action;
  if (change.patch.reviewNote !== undefined) patch.review_note = change.patch.reviewNote;
  if (change.patch.review_note !== undefined) patch.review_note = change.patch.review_note;
  if (Array.isArray(change.patch.tags)) patch.tags = change.patch.tags;
  Object.keys(patch).forEach((key) => {
    if (patch[key as keyof TaskUpdate] === undefined) delete patch[key as keyof TaskUpdate];
  });
  return patch;
}

function parseLegacyDueAt(text: string): string | undefined {
  const iso = text.match(/\b\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:?\d{2})?\b/i)?.[0];
  if (iso) {
    const date = new Date(iso);
    if (!Number.isNaN(date.getTime())) return date.toISOString();
  }

  const withTime = text.match(/\b(\d{4}-\d{2}-\d{2})\s*(?:at|@)?\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*(IST)?\b/i);
  if (withTime) {
    const [, dateStr, hh, mm = "0", ampm, ist] = withTime;
    let hour = Number(hh);
    const minute = Number(mm);
    if (ampm?.toLowerCase() === "pm" && hour < 12) hour += 12;
    if (ampm?.toLowerCase() === "am" && hour === 12) hour = 0;
    const [year, month, day] = dateStr.split("-").map(Number);
    const date = ist
      ? new Date(Date.UTC(year, month - 1, day, hour, minute) - 5.5 * 60 * 60 * 1000)
      : new Date(year, month - 1, day, hour, minute);
    if (!Number.isNaN(date.getTime())) return date.toISOString();
  }

  const dateOnly = text.match(/\b(\d{4}-\d{2}-\d{2})\b/)?.[1];
  if (dateOnly) {
    const [year, month, day] = dateOnly.split("-").map(Number);
    const date = new Date(year, month - 1, day, 17, 0, 0, 0);
    if (!Number.isNaN(date.getTime())) return date.toISOString();
  }
  return undefined;
}

function parseLegacyStatus(text: string): TaskPatchChange["patch"]["status"] | undefined {
  const lower = text.toLowerCase();
  if (/\b(done|completed?|finished?|mark(ed)? complete)\b/.test(lower)) return "done";
  if (/\b(in[_\s-]?progress|progress|started?|working on)\b/.test(lower)) return "progress";
  if (/\b(blocked|mark(ed)? blocked)\b/.test(lower)) return "blocked";
  if (/\b(skipped?|skip)\b/.test(lower)) return "skipped";
  if (/\b(todo|to do|open|reopen|active|reactivat(e|ed))\b/.test(lower)) return "todo";
  return undefined;
}

function parseLegacyPriority(text: string): TaskPatchChange["patch"]["priority"] | undefined {
  const match = text.match(/\b(?:priority\s*(?:to|:)?\s*|set priority to\s*)?(high|medium|low)\s+priority\b/i) ?? text.match(/\bpriority\s*(?:to|:)?\s*(high|medium|low)\b/i);
  if (!match) return undefined;
  const value = match[1].toLowerCase();
  return value === "high" ? "High" : value === "low" ? "Low" : "Medium";
}

async function findLegacyTask(workspaceOwnerId: string, text: string): Promise<TaskLookup | null> {
  const uuid = text.match(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i)?.[0];
  if (uuid) {
    const { data, error } = await supabase
      .from("tasks")
      .select("id,title,status,due_at")
      .eq("owner_id", workspaceOwnerId)
      .eq("id", uuid)
      .maybeSingle();
    if (error) throw new Error(`Failed to resolve proposal task: ${error.message}`);
    if (data) return data;
  }

  const shortId = text.match(/\b[0-9a-f]{8,12}\b/i)?.[0]?.toLowerCase();
  if (!shortId) return null;
  const { data, error } = await supabase
    .from("tasks")
    .select("id,title,status,due_at")
    .eq("owner_id", workspaceOwnerId)
    .limit(300);
  if (error) throw new Error(`Failed to resolve proposal task: ${error.message}`);
  return data.find((task) => task.id.toLowerCase().startsWith(shortId)) ?? null;
}

async function legacyTextChange(workspaceOwnerId: string, proposal: Proposal): Promise<TaskPatchChange | null> {
  const text = [proposal.title, proposal.reason, ...proposal.changes.filter((change) => typeof change === "string")]
    .join("\n")
    .trim();
  const task = await findLegacyTask(workspaceOwnerId, text);
  if (!task) return null;

  const dueAt = parseLegacyDueAt(text);
  const status = parseLegacyStatus(text) ?? (dueAt && task.status === "skipped" ? "todo" : undefined);
  const priority = parseLegacyPriority(text);
  const patch: TaskPatchChange["patch"] = {};
  if (dueAt) patch.dueAt = dueAt;
  if (status) patch.status = status;
  if (priority) patch.priority = priority;
  if (Object.keys(patch).length === 0) return null;

  return {
    type: "task_patch",
    taskId: task.id,
    label: `Apply legacy Brain proposal to ${task.title}`,
    patch,
  };
}

async function applyTaskPatch(workspaceOwnerId: string, proposalId: string, change: TaskPatchChange) {
  const patch = taskPatchForDb(change);
  if (Object.keys(patch).filter((key) => key !== "updated_at").length === 0) return;
  const { data: before, error: beforeError } = await supabase
    .from("tasks")
    .select("*")
    .eq("id", change.taskId)
    .eq("owner_id", workspaceOwnerId)
    .maybeSingle();
  if (beforeError) throw new Error(`Failed to load task for proposal: ${beforeError.message}`);
  if (!before) throw new Error(`Task not found for proposal change: ${change.taskId}`);

  const { data: after, error: updateError } = await supabase
    .from("tasks")
    .update(patch)
    .eq("id", change.taskId)
    .eq("owner_id", workspaceOwnerId)
    .select("*")
    .single();
  if (updateError) throw new Error(`Failed to apply proposal change: ${updateError.message}`);

  const { error: eventError } = await supabase.from("task_events").insert({
    owner_id: workspaceOwnerId,
    task_id: change.taskId,
    event_type: "proposal_applied",
    note: `Applied Brain suggestion ${proposalId}: ${change.label}`,
    before_value: before as never,
    after_value: after as never,
    source: "pwa_chat",
  });
  if (eventError) console.error("task_events append failed (non-fatal):", eventError.message);
}

export async function decideProposal(
  id: string,
  decision: ProposalDecision,
  proposalOwnerId: string,
  workspaceOwnerId = proposalOwnerId,
): Promise<Proposal> {
  if (DEMO) return demoDecideProposal(id, decision);

  const { data: beforeProposal, error: proposalError } = await supabase
    .from("brain_proposals")
    .select("*")
    .eq("id", id)
    .eq("owner_id", proposalOwnerId)
    .single();
  if (proposalError) throw new Error(`Failed to load proposal: ${proposalError.message}`);

  const mappedBefore = dbProposalToUi(beforeProposal);
  if (decision === "approved") {
    let appliedStructuredChange = false;
    for (const change of mappedBefore.changes) {
      if (isTaskPatch(change)) {
        appliedStructuredChange = true;
        await applyTaskPatch(workspaceOwnerId, id, change);
      }
    }
    if (!appliedStructuredChange) {
      const legacyChange = await legacyTextChange(workspaceOwnerId, mappedBefore);
      if (legacyChange) await applyTaskPatch(workspaceOwnerId, id, legacyChange);
    }
  }

  const { data, error } = await supabase
    .from("brain_proposals")
    .update({ status: decision, decided_at: new Date().toISOString() })
    .eq("id", id)
    .eq("owner_id", proposalOwnerId)
    .select("*")
    .single();
  if (error) throw new Error(`Failed to update proposal: ${error.message}`);
  return dbProposalToUi(data);
}
