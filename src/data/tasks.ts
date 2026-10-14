import { supabase } from "@/lib/supabase";
import type { TaskUpdate } from "@/types/database";
import type { Task, TaskStatus, TaskEvent } from "@/types/domain";
import type { CapturePayload, TaskEventPayload } from "@/types/forms";
import {
  dbTaskToUi,
  dbEventToUi,
  UI_STATUS_TO_DB,
  uiPriorityToDb,
  type TaskRowJoined,
} from "@/data/mapper";
import {
  DEMO,
  demoFetchTasks,
  demoFetchTaskById,
  demoFetchTaskEvents,
  demoMutateTask,
  demoAddTaskNote,
  demoCreateTask,
} from "@/data/demo";
import { eventActorInsert } from "@/lib/actor";
import { isUuid, normalizeReadableId } from "@/lib/readableIds";

/** Embed related names so the UI can render without extra round-trips. */
const TASK_SELECT = `
  *,
  stream:streams ( id, name, area:areas ( kind ) ),
  project:projects ( id, name ),
  goal:goals ( id, public_id, title ),
  assignee:people!tasks_assignee_id_fkey ( id, name )
` as const;

export type TaskFilters = {
  dueToday?: boolean;
  overdue?: boolean;
  status?: TaskStatus[];
  assignedToOthers?: boolean;
  projectId?: string;
  streamId?: string;
  /** Work = has a company stream; Personal = no stream (matches the capture flow). */
  area?: "Work" | "Personal";
  /** No due date and not done — the Backlog. */
  backlog?: boolean;
  goalId?: string;
};

function startOfToday(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

function dueAtFor(due: CapturePayload["due"]): string | null {
  if (due === "backlog") return null;
  const d = new Date();
  if (due === "tomorrow") d.setDate(d.getDate() + 1);
  d.setHours(17, 0, 0, 0);
  return d.toISOString();
}

async function resolveWorkAreaId(ownerId: string): Promise<string> {
  const { data, error } = await supabase
    .from("areas")
    .select("id")
    .eq("owner_id", ownerId)
    .eq("kind", "work")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`Failed to resolve work area: ${error.message}`);
  if (data?.id) return data.id;

  const { data: created, error: createError } = await supabase
    .from("areas")
    .insert({ owner_id: ownerId, name: "Work", kind: "work" })
    .select("id")
    .single();
  if (createError) throw new Error(`Failed to create work area: ${createError.message}`);
  return created.id;
}

async function resolveDefaultWorkStreamId(ownerId: string): Promise<string> {
  const workAreaId = await resolveWorkAreaId(ownerId);
  const { data, error } = await supabase
    .from("streams")
    .select("id,name")
    .eq("owner_id", ownerId)
    .eq("area_id", workAreaId)
    .order("created_at", { ascending: true })
    .limit(1);
  if (error) throw new Error(`Failed to resolve default work stream: ${error.message}`);
  const preferred = data?.find((stream) => /^(inbox|operations|ops)$/i.test(stream.name)) ?? data?.[0];
  if (preferred?.id) return preferred.id;

  const { data: created, error: createError } = await supabase
    .from("streams")
    .insert({ owner_id: ownerId, area_id: workAreaId, name: "Operations", color: "#2563eb" })
    .select("id")
    .single();
  if (createError) throw new Error(`Failed to create default work stream: ${createError.message}`);
  return created.id;
}

export async function fetchTasks(filters: TaskFilters = {}): Promise<Task[]> {
  if (DEMO) return demoFetchTasks(filters);
  let q = supabase.from("tasks").select(TASK_SELECT).order("due_at", { ascending: true, nullsFirst: false });

  if (filters.status?.length) {
    q = q.in(
      "status",
      filters.status.map((s) => UI_STATUS_TO_DB[s]),
    );
  }
  if (filters.projectId) q = q.eq("project_id", filters.projectId);
  if (filters.streamId) q = q.eq("stream_id", filters.streamId);
  if (filters.goalId) q = q.eq("goal_id", filters.goalId);
  // NOTE: `area` is filtered client-side after mapping (below). It's the task's
  // stream's area kind — a Personal task may live under a personal-area stream,
  // so `stream_id IS NULL/NOT NULL` is no longer a correct proxy for area.
  if (filters.assignedToOthers) q = q.not("assignee_id", "is", null);

  if (filters.backlog) {
    q = q.is("due_at", null).not("status", "in", "(done,skipped)");
  }
  if (filters.dueToday) {
    const start = startOfToday();
    const end = new Date(start);
    end.setDate(end.getDate() + 1);
    q = q.gte("due_at", start.toISOString()).lt("due_at", end.toISOString());
  }
  if (filters.overdue) {
    q = q.lt("due_at", startOfToday().toISOString()).neq("status", "done");
  }

  const { data, error } = await q;
  if (error) throw new Error(`Failed to load tasks: ${error.message}`);
  let tasks = (data as TaskRowJoined[]).map(dbTaskToUi);
  if (filters.area) tasks = tasks.filter((t) => t.area === filters.area);
  return tasks;
}

export async function fetchTaskById(id: string): Promise<Task | null> {
  if (DEMO) return demoFetchTaskById(id);
  const { data, error } = await supabase.from("tasks").select(TASK_SELECT).eq("id", id).maybeSingle();
  if (error) throw new Error(`Failed to load task: ${error.message}`);
  return data ? dbTaskToUi(data as TaskRowJoined) : null;
}

export async function fetchTaskByReference(reference: string, ownerId?: string | null): Promise<Task | null> {
  if (DEMO) {
    const tasks = await demoFetchTasks();
    return tasks.find((task) => task.id === reference || task.publicId === normalizeReadableId(reference, "task")) ?? null;
  }
  if (isUuid(reference)) return fetchTaskById(reference);
  const publicId = normalizeReadableId(reference, "task");
  if (!publicId) return null;
  let query = supabase.from("tasks").select(TASK_SELECT).eq("public_id", publicId);
  if (ownerId) query = query.eq("owner_id", ownerId);
  const { data, error } = await query.maybeSingle();
  if (error) throw new Error(`Failed to load task: ${error.message}`);
  return data ? dbTaskToUi(data as TaskRowJoined) : null;
}

export async function fetchTaskEvents(taskId: string): Promise<TaskEvent[]> {
  if (DEMO) return demoFetchTaskEvents(taskId);
  const { data, error } = await supabase
    .from("task_events")
    .select("*")
    .eq("task_id", taskId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Failed to load task timeline: ${error.message}`);
  return data.map(dbEventToUi);
}

/** Append a task_events row. Best-effort: callers treat failure as non-fatal. */
async function appendTaskEvent(taskId: string, ownerId: string, event: TaskEventPayload): Promise<void> {
  const { error } = await supabase.from("task_events").insert({
    task_id: taskId,
    owner_id: ownerId,
    event_type: event.eventType,
    note: event.note ?? null,
    before_value: (event.before ?? null) as never,
    after_value: (event.after ?? null) as never,
    source: event.source ?? "pwa",
    ...eventActorInsert(event.actor, event.source ?? "pwa"),
  });
  if (error) throw new Error(error.message);
}

/**
 * Canonical task mutation: UPDATE the row, then append an audit event.
 * The event write is non-fatal — a failed audit never rolls back the user's change.
 */
export async function mutateTask(
  id: string,
  changes: TaskUpdate,
  event: TaskEventPayload,
): Promise<Task> {
  if (DEMO) return demoMutateTask(id, changes, event.eventType, event.note ?? undefined);
  const { data, error } = await supabase
    .from("tasks")
    .update(changes)
    .eq("id", id)
    .select(TASK_SELECT)
    .maybeSingle();
  if (error) throw new Error(`Failed to update task: ${error.message}`);
  if (!data) throw new Error("Failed to update task: task not found or no longer accessible.");

  const row = data as TaskRowJoined;
  try {
    await appendTaskEvent(id, row.owner_id, event);
  } catch (err) {
    console.error("task_events append failed (non-fatal):", err);
  }
  return dbTaskToUi(row);
}

export function completeTask(id: string, note?: string, actor?: TaskEventPayload["actor"]): Promise<Task> {
  return mutateTask(
    id,
    {
      status: "done",
      review_requested_action: null,
      review_note: null,
      reviewed_at: new Date().toISOString(),
      reviewed_by_user_id: actor?.actorUserId ?? null,
    },
    { eventType: "completed", note, after: { status: "done" }, actor },
  );
}

export function blockTask(id: string, note?: string, actor?: TaskEventPayload["actor"]): Promise<Task> {
  return mutateTask(id, { status: "blocked" }, { eventType: "blocked", note, after: { status: "blocked" }, actor });
}

export function skipTask(id: string, note?: string, actor?: TaskEventPayload["actor"]): Promise<Task> {
  return mutateTask(
    id,
    {
      status: "skipped",
      review_requested_action: null,
      review_note: null,
      reviewed_at: new Date().toISOString(),
      reviewed_by_user_id: actor?.actorUserId ?? null,
    },
    { eventType: "skipped", note, after: { status: "skipped" }, actor },
  );
}

export function startTask(id: string, note?: string, actor?: TaskEventPayload["actor"]): Promise<Task> {
  return mutateTask(
    id,
    { status: "in_progress", review_requested_action: null, review_note: null },
    { eventType: "started", note, after: { status: "in_progress" }, actor },
  );
}

export function requestTaskReview(
  id: string,
  action: "complete" | "skip",
  note?: string,
  actor?: TaskEventPayload["actor"],
): Promise<Task> {
  const patch: TaskUpdate = {
    status: "review",
    review_requested_action: action,
    review_note: note ?? null,
    review_requested_at: new Date().toISOString(),
    reviewed_at: null,
    reviewed_by_user_id: null,
  };
  if (action === "complete") {
    patch.completed_by_person_id = actor?.actorAgentKey ? null : null;
    patch.completed_by_agent_key = actor?.actorAgentKey ?? null;
  }
  return mutateTask(id, patch, {
    eventType: action === "complete" ? "completion_requested" : "skip_requested",
    note,
    after: { status: "review", review_requested_action: action },
    actor,
  });
}

export function approveTaskReview(
  task: Pick<Task, "id" | "reviewRequestedAction" | "assigneeId" | "completedByAgentKey">,
  note?: string,
  actor?: TaskEventPayload["actor"],
): Promise<Task> {
  const finalStatus = task.reviewRequestedAction === "skip" ? "skipped" : "done";
  return mutateTask(
    task.id,
    {
      status: finalStatus,
      review_requested_action: null,
      review_note: null,
      reviewed_at: new Date().toISOString(),
      reviewed_by_user_id: actor?.actorUserId ?? null,
      completed_by_person_id: finalStatus === "done" && task.assigneeId ? task.assigneeId : null,
      completed_by_agent_key: task.completedByAgentKey ?? null,
    },
    {
      eventType: finalStatus === "done" ? "review_approved_completed" : "review_approved_skipped",
      note,
      after: { status: finalStatus },
      actor,
    },
  );
}

export function sendBackTask(id: string, note?: string, actor?: TaskEventPayload["actor"]): Promise<Task> {
  return mutateTask(
    id,
    {
      status: "in_progress",
      review_requested_action: null,
      review_note: note ?? null,
      reviewed_at: new Date().toISOString(),
      reviewed_by_user_id: actor?.actorUserId ?? null,
    },
    { eventType: "review_sent_back", note, after: { status: "in_progress" }, actor },
  );
}

export function rescheduleTask(id: string, dueAt: string, note?: string, actor?: TaskEventPayload["actor"]): Promise<Task> {
  return mutateTask(id, { due_at: dueAt }, { eventType: "rescheduled", note, after: { due_at: dueAt }, source: "pwa_chat", actor });
}

export function updateTaskFields(
  id: string,
  changes: {
    title?: string | null;
    description?: string | null;
    priority?: Task["priority"] | null;
    status?: Task["status"] | null;
    dueAt?: string | null;
    effortMinutes?: number | null;
    assigneeId?: string | null;
    projectId?: string | null;
    streamId?: string | null;
    goalId?: string | null;
    contributesToGoal?: boolean;
  },
  note?: string,
  actor?: TaskEventPayload["actor"],
): Promise<Task> {
  const patch: TaskUpdate = {};
  if (changes.title !== undefined && changes.title !== null) patch.title = changes.title;
  if (changes.description !== undefined) patch.description = changes.description;
  if (changes.priority !== undefined && changes.priority !== null) patch.priority = uiPriorityToDb(changes.priority);
  if (changes.status !== undefined && changes.status !== null) patch.status = UI_STATUS_TO_DB[changes.status];
  if (changes.dueAt !== undefined) patch.due_at = changes.dueAt;
  if (changes.effortMinutes !== undefined) patch.effort_minutes = changes.effortMinutes;
  if (changes.assigneeId !== undefined) patch.assignee_id = changes.assigneeId;
  if (changes.projectId !== undefined) patch.project_id = changes.projectId;
  if (changes.streamId !== undefined) patch.stream_id = changes.streamId;
  if (changes.goalId !== undefined) patch.goal_id = changes.goalId;
  if (changes.contributesToGoal !== undefined) patch.contributes_to_goal = changes.contributesToGoal;
  return mutateTask(id, patch, { eventType: "updated", note, after: patch as Record<string, unknown>, source: "pwa_chat", actor });
}

/** Note-only action: no status change, just an audit event. */
export async function addTaskNote(id: string, ownerId: string, note: string, actor?: TaskEventPayload["actor"]): Promise<void> {
  if (DEMO) return demoAddTaskNote(id, note);
  await appendTaskEvent(id, ownerId, { eventType: "note_added", note, actor });
}

export async function createTask(ownerId: string, payload: CapturePayload, actor?: TaskEventPayload["actor"]): Promise<Task> {
  if (DEMO) return demoCreateTask(payload);
  const streamId =
    payload.streamId ??
    (payload.area === "Work" && !payload.projectId && !payload.goalId
      ? await resolveDefaultWorkStreamId(ownerId)
      : null);
  const { data, error } = await supabase
    .from("tasks")
    .insert({
      owner_id: ownerId,
      title: payload.title.trim(),
      description: payload.description ?? null,
      stream_id: streamId,
      project_id: payload.projectId ?? null,
      goal_id: payload.goalId ?? null,
      assignee_id: payload.assigneeId ?? null,
      status: "todo",
      priority: uiPriorityToDb(payload.priority ?? "Medium"),
      due_at: payload.dueAt ?? dueAtFor(payload.due),
      effort_minutes: payload.effortMinutes ?? null,
      tags: payload.tags ?? [],
      flexibility: "flexible",
    })
    .select(TASK_SELECT)
    .single();
  if (error) throw new Error(`Failed to create task: ${error.message}`);

  const row = data as TaskRowJoined;
  try {
    await appendTaskEvent(row.id, ownerId, { eventType: "created", source: "pwa_chat", actor });
  } catch (err) {
    console.error("task_events append failed (non-fatal):", err);
  }
  return dbTaskToUi(row);
}
