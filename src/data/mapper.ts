/**
 * The ONE crossing point between Supabase rows and UI domain types.
 * No other module should import Row shapes from `@/types/database`.
 */
import type {
  TaskRow,
  GoalRow,
  StreamRow,
  ProjectRow,
  HabitRow,
  PersonRow,
  ProposalRow,
  TaskEventRow,
  NoteRow,
  ReviewRow,
  TaskStatusDB,
  ExerciseRow,
  WorkoutSessionRow,
  WorkoutSetRow,
  GoalPlanRow,
  GoalPlanRevisionRow,
  CoachNotificationRow,
  WorkspaceProposalRow,
  WorkspaceProposalItemRow,
  WorkspaceCommentRow,
  WorkspaceEventRow,
  StreamKnowledgeRow,
  StreamKnowledgeUpdateProposalRow,
  StreamKnowledgeEventRow,
} from "@/types/database";
import type {
  Task,
  TaskStatus,
  TaskPriority,
  Goal,
  Stream,
  Project,
  Habit,
  Person,
  Proposal,
  TaskEvent,
  Note,
  Review,
  Exercise,
  WorkoutSession,
  WorkoutSet,
  GoalPlan,
  GoalPlanRevision,
  ProposalChange,
  CoachNotification,
  CoachNotificationSeverity,
  CoachNotificationStatus,
  WorkspaceProposal,
  WorkspaceProposalItem,
  WorkspaceComment,
  WorkspaceEvent,
  StreamKnowledge,
  StreamKnowledgeUpdateProposal,
  StreamKnowledgeEvent,
} from "@/types/domain";
import { formatDue, formatTime, formatEffort } from "@/lib/dateUtils";

// --- status (exhaustive both directions) ------------------------------------
export const DB_STATUS_TO_UI: Record<TaskStatusDB, TaskStatus> = {
  todo: "todo",
  in_progress: "progress",
  review: "review",
  done: "done",
  blocked: "blocked",
  skipped: "skipped",
};

export const UI_STATUS_TO_DB: Record<TaskStatus, TaskStatusDB> = {
  todo: "todo",
  progress: "in_progress",
  review: "review",
  done: "done",
  blocked: "blocked",
  skipped: "skipped",
};

// --- priority (DB lowercase <-> UI Title-case) -------------------------------
export function dbPriorityToUi(p: string): TaskPriority {
  switch (p) {
    case "high":
    case "critical":
      return "High";
    case "low":
      return "Low";
    default:
      return "Medium";
  }
}

export function uiPriorityToDb(p: TaskPriority): string {
  switch (p) {
    case "High":
      return "high";
    case "Low":
      return "low";
    default:
      return "medium";
  }
}

// --- joined-row shapes (TASK_SELECT etc. embed these) ------------------------
type NamedRef = { id: string; name: string } | null;
type TitledRef = { id: string; public_id?: string | null; title: string } | null;

export type TaskRowJoined = TaskRow & {
  stream?: ({ id: string; name: string; area?: { kind: string } | null }) | null;
  project?: NamedRef;
  goal?: TitledRef;
  assignee?: NamedRef;
};

export type GoalRowJoined = GoalRow & {
  area?: { id: string; name: string; kind: string } | null;
  task_included_count?: number | null;
  task_completed_count?: number | null;
  task_blocked_count?: number | null;
  task_skipped_count?: number | null;
  task_excluded_count?: number | null;
  effective_current_value?: number | null;
  effective_target_value?: number | null;
  effective_progress?: number | null;
  rollup_health?: "completed" | "ready" | "blocked" | "empty" | "in_progress" | null;
};

// --- mappers -----------------------------------------------------------------
export function dbTaskToUi(row: TaskRowJoined): Task {
  return {
    id: row.id,
    publicId: row.public_id,
    title: row.title,
    description: row.description ?? null,
    // Area is the task's stream's area kind. A Personal task may live under a
    // personal-area stream; only fall back to the stream_id heuristic when the
    // joined area kind is unavailable.
    area:
      row.stream?.area?.kind === "personal"
        ? "Personal"
        : row.stream?.area?.kind === "work"
          ? "Work"
          : row.stream_id
            ? "Work"
            : "Personal",
    stream: row.stream?.name ?? "",
    project: row.project?.name ?? "",
    priority: dbPriorityToUi(row.priority),
    owner: row.assignee?.name ?? "Sanjeet",
    due: formatDue(row.due_at),
    time: formatTime(row.due_at),
    effort: formatEffort(row.effort_minutes),
    effortMinutes: row.effort_minutes,
    status: DB_STATUS_TO_UI[row.status] ?? "todo",
    tag: row.tags?.[0],
    goal: row.goal?.title ?? undefined,
    dueAt: row.due_at,
    streamId: row.stream_id,
    projectId: row.project_id,
    goalId: row.goal_id,
    goalPublicId: row.goal?.public_id ?? null,
    assigneeId: row.assignee_id,
    reviewRequestedAction:
      row.review_requested_action === "complete" || row.review_requested_action === "skip"
        ? row.review_requested_action
        : null,
    reviewNote: row.review_note ?? null,
    reviewRequestedAt: row.review_requested_at ?? null,
    reviewedAt: row.reviewed_at ?? null,
    reviewedByUserId: row.reviewed_by_user_id ?? null,
    completedByPersonId: row.completed_by_person_id ?? null,
    completedByAgentKey: row.completed_by_agent_key ?? null,
    contributesToGoal: row.contributes_to_goal ?? true,
  };
}

export function dbGoalToUi(row: GoalRowJoined): Goal {
  const target = row.effective_target_value ?? row.target_value ?? 0;
  const current = row.effective_current_value ?? row.current_value;
  const progress =
    row.effective_progress ??
    (target > 0 ? Math.max(0, Math.min(100, Math.round((current / target) * 100))) : 0);
  const areaLabel =
    row.area?.kind === "work" ? "Work" : row.area?.kind === "personal" ? "Personal" : (row.area?.name ?? "");
  return {
    id: row.id,
    publicId: row.public_id,
    title: row.title,
    area: areaLabel,
    metric: row.metric,
    currentValue: current,
    targetValue: row.effective_target_value ?? row.target_value,
    targetDate: row.target_date,
    tags: row.tags ?? [],
    progress,
    status: row.status ?? "active",
    progressMode: row.progress_mode ?? (row.target_value == null ? "task" : "metric"),
    completedAt: row.completed_at ?? null,
    completedByUserId: row.completed_by_user_id ?? null,
    rollup: {
      included: Number(row.task_included_count ?? 0),
      completed: Number(row.task_completed_count ?? 0),
      blocked: Number(row.task_blocked_count ?? 0),
      skipped: Number(row.task_skipped_count ?? 0),
      excluded: Number(row.task_excluded_count ?? 0),
      health: row.rollup_health ?? (row.status === "completed" ? "completed" : "empty"),
    },
    streamId: row.stream_id ?? null,
    projectId: row.project_id ?? null,
  };
}

export type StreamRowJoined = StreamRow & {
  area?: { id: string; name: string; kind: string } | null;
};

export function dbStreamToUi(row: StreamRow | StreamRowJoined): Stream {
  const joined = row as StreamRowJoined;
  const kind = joined.area?.kind;
  const areaKind: "work" | "personal" | null =
    kind === "work" ? "work" : kind === "personal" ? "personal" : null;
  return { id: row.id, name: row.name, color: row.color, areaId: row.area_id, areaKind };
}

export function dbProjectToUi(row: ProjectRow): Project {
  return {
    id: row.id,
    name: row.name,
    objective: row.objective,
    currentFocus: row.current_focus,
    health: row.health,
    targetDate: row.target_date,
    streamId: row.stream_id,
  };
}

export function dbHabitToUi(row: HabitRow): Habit {
  return {
    id: row.id,
    title: row.title,
    category: row.category,
    targetFrequency: row.target_frequency,
    tags: row.tags ?? [],
  };
}

export function dbPersonToUi(row: PersonRow): Person {
  const role = row.role ?? "";
  const roleKey = role.match(/^agent:?\s*([a-z0-9._-]+)?/i)?.[1] ?? null;
  const inferredAgent = row.kind === "agent" || /^agent\b/i.test(role) || /\bagent\b/i.test(row.name);
  const agentKey =
    row.agent_key ??
    roleKey ??
    (inferredAgent
      ? row.name
          .toLowerCase()
          .replace(/agent$/i, "")
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "") || null
      : null);
  return {
    id: row.id,
    name: row.name,
    role: row.role,
    notes: row.notes,
    followUpAt: row.follow_up_at,
    kind: row.kind ?? (inferredAgent ? "agent" : "human"),
    agentKey,
    status: row.status ?? "idle",
    capabilities: row.capabilities ?? [],
    lastSeenAt: row.last_seen_at ?? null,
  };
}

export function dbProposalToUi(row: ProposalRow): Proposal {
  let changes: ProposalChange[] = [];
  if (Array.isArray(row.changes)) {
    changes = row.changes.map((c) => {
      if (typeof c === "string") return c;
      if (
        c &&
        typeof c === "object" &&
        !Array.isArray(c) &&
        (c as { type?: unknown }).type === "task_patch" &&
        typeof (c as { taskId?: unknown }).taskId === "string" &&
        typeof (c as { label?: unknown }).label === "string"
      ) {
        return c as ProposalChange;
      }
      return JSON.stringify(c);
    });
  }
  return {
    id: row.id,
    title: row.title,
    reason: row.reason,
    changes,
    status: row.status,
  };
}

function jsonStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => (typeof item === "string" ? item : JSON.stringify(item)))
    .filter((item) => item.trim().length > 0);
}

function jsonObject(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export function dbWorkspaceItemToUi(row: WorkspaceProposalItemRow): WorkspaceProposalItem {
  return {
    id: row.id,
    proposalId: row.proposal_id,
    title: row.title,
    description: row.description,
    priority: dbPriorityToUi(row.priority),
    effortMinutes: row.effort_minutes,
    suggestedAssigneeId: row.suggested_assignee_id,
    suggestedAgentKey: row.suggested_agent_key,
    streamId: row.stream_id,
    projectId: row.project_id,
    goalId: row.goal_id,
    tags: row.tags ?? [],
    sortOrder: row.sort_order,
    approvedAt: row.approved_at,
    convertedTaskId: row.converted_task_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function dbWorkspaceCommentToUi(row: WorkspaceCommentRow): WorkspaceComment {
  return {
    id: row.id,
    proposalId: row.proposal_id,
    authorUserId: row.author_user_id,
    authorAgentKey: row.author_agent_key,
    authorName: row.author_name,
    authorRole: row.author_role,
    body: row.body,
    source: row.source,
    createdAt: row.created_at,
  };
}

export function dbWorkspaceEventToUi(row: WorkspaceEventRow): WorkspaceEvent {
  return {
    id: row.id,
    proposalId: row.proposal_id,
    eventType: row.event_type,
    note: row.note,
    source: row.source,
    actorUserId: row.actor_user_id,
    actorAgentKey: row.actor_agent_key,
    actorName: row.actor_name,
    actorRole: row.actor_role,
    actorSource: row.actor_source,
    createdAt: row.created_at,
  };
}

export function dbWorkspaceProposalToUi(
  row: WorkspaceProposalRow,
  items: WorkspaceProposalItemRow[] = [],
  comments: WorkspaceCommentRow[] = [],
  events: WorkspaceEventRow[] = [],
): WorkspaceProposal {
  return {
    id: row.id,
    title: row.title,
    summary: row.summary,
    status: row.status,
    priority: dbPriorityToUi(row.priority),
    sourceAgentKey: row.source_agent_key,
    sourceChannel: row.source_channel,
    area: row.area,
    streamId: row.stream_id,
    projectId: row.project_id,
    clientName: row.client_name,
    productName: row.product_name,
    impact: row.impact,
    evidence: jsonStringList(row.evidence),
    risks: jsonStringList(row.risks),
    planMd: row.plan_md,
    expectedOutcome: row.expected_outcome,
    metadata: jsonObject(row.metadata),
    approvedAt: row.approved_at,
    rejectedAt: row.rejected_at,
    convertedAt: row.converted_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    items: items.map(dbWorkspaceItemToUi).sort((a, b) => a.sortOrder - b.sortOrder),
    comments: comments.map(dbWorkspaceCommentToUi),
    events: events.map(dbWorkspaceEventToUi),
  };
}

export function dbStreamKnowledgeToUi(row: StreamKnowledgeRow): StreamKnowledge {
  return {
    id: row.id,
    streamId: row.stream_id,
    title: row.title,
    summary: row.summary,
    bodyMd: row.body_md,
    version: row.version,
    source: row.source,
    updatedByUserId: row.updated_by_user_id,
    updatedByAgentKey: row.updated_by_agent_key,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function dbStreamKnowledgeUpdateProposalToUi(
  row: StreamKnowledgeUpdateProposalRow,
): StreamKnowledgeUpdateProposal {
  return {
    id: row.id,
    streamId: row.stream_id,
    knowledgeId: row.knowledge_id,
    status: row.status,
    patchMd: row.patch_md,
    reason: row.reason,
    source: row.source,
    sourceTaskId: row.source_task_id,
    sourceProposalId: row.source_proposal_id,
    authorUserId: row.author_user_id,
    authorAgentKey: row.author_agent_key,
    authorName: row.author_name,
    authorRole: row.author_role,
    decidedByUserId: row.decided_by_user_id,
    decidedAt: row.decided_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function dbStreamKnowledgeEventToUi(row: StreamKnowledgeEventRow): StreamKnowledgeEvent {
  return {
    id: row.id,
    streamId: row.stream_id,
    knowledgeId: row.knowledge_id,
    updateProposalId: row.update_proposal_id,
    eventType: row.event_type,
    note: row.note,
    patchMd: row.patch_md,
    beforeVersion: row.before_version,
    afterVersion: row.after_version,
    source: row.source,
    sourceTaskId: row.source_task_id,
    sourceProposalId: row.source_proposal_id,
    authorUserId: row.author_user_id,
    authorAgentKey: row.author_agent_key,
    authorName: row.author_name,
    authorRole: row.author_role,
    createdAt: row.created_at,
  };
}

function coachSeverity(value: string): CoachNotificationSeverity {
  return value === "urgent" || value === "warning" || value === "success" ? value : "info";
}

function coachStatus(value: string): CoachNotificationStatus {
  return value === "read" || value === "dismissed" ? value : "unread";
}

export function dbCoachNotificationToUi(row: CoachNotificationRow): CoachNotification {
  const metadata =
    row.metadata && typeof row.metadata === "object" && !Array.isArray(row.metadata)
      ? (row.metadata as Record<string, unknown>)
      : {};
  return {
    id: row.id,
    kind: row.kind,
    title: row.title,
    body: row.body,
    severity: coachSeverity(row.severity),
    status: coachStatus(row.status),
    area: row.area,
    entityType: row.entity_type,
    entityId: row.entity_id,
    actionUrl: row.action_url,
    fingerprint: row.fingerprint,
    metadata,
    dueAt: row.due_at,
    expiresAt: row.expires_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function dbEventToUi(row: TaskEventRow): TaskEvent {
  return {
    id: row.id,
    taskId: row.task_id,
    entityPublicId: row.entity_public_id,
    eventType: row.event_type,
    note: row.note,
    source: row.source,
    actorUserId: row.actor_user_id,
    actorAgentKey: row.actor_agent_key,
    actorName: row.actor_name,
    actorRole: row.actor_role,
    actorSource: row.actor_source,
    createdAt: row.created_at,
  };
}

export function dbNoteToUi(row: NoteRow): Note {
  return {
    id: row.id,
    kind: row.kind,
    title: row.title,
    content: row.content,
    tags: row.tags ?? [],
    projectId: row.project_id,
    createdAt: row.created_at,
  };
}

// --- gym (Phase 6B) ----------------------------------------------------------
type ExerciseRef = { id: string; name: string; muscle_group: string | null } | null;

export type WorkoutSetRowJoined = WorkoutSetRow & { exercise?: ExerciseRef };
export type WorkoutSessionRowJoined = WorkoutSessionRow & { sets?: WorkoutSetRowJoined[] };

export function dbExerciseToUi(row: ExerciseRow): Exercise {
  return { id: row.id, name: row.name, muscleGroup: row.muscle_group };
}

export function dbWorkoutSetToUi(row: WorkoutSetRowJoined): WorkoutSet {
  return {
    id: row.id,
    exerciseId: row.exercise_id,
    exerciseName: row.exercise?.name ?? "",
    muscleGroup: row.exercise?.muscle_group ?? null,
    setIndex: row.set_index,
    weightKg: Number(row.weight_kg),
    reps: row.reps,
    rpe: row.rpe == null ? null : Number(row.rpe),
  };
}

export function dbWorkoutSessionToUi(row: WorkoutSessionRowJoined): WorkoutSession {
  const sets = (row.sets ?? []).map(dbWorkoutSetToUi).sort((a, b) => a.setIndex - b.setIndex);
  return {
    id: row.id,
    date: row.session_date,
    category: row.category,
    notes: row.notes,
    sets,
  };
}

export function dbReviewToUi(row: ReviewRow): Review {
  // content is a Json column; guarantee a plain object so UI casts are always safe.
  const content =
    row.content && typeof row.content === "object" && !Array.isArray(row.content)
      ? (row.content as Record<string, unknown>)
      : {};
  return {
    id: row.id,
    kind: row.kind,
    periodStart: row.period_start,
    content,
    approvedAt: row.approved_at,
    createdAt: row.created_at,
  };
}

// --- goal plans (GP feature) -------------------------------------------------

export function dbGoalPlanToUi(row: GoalPlanRow): GoalPlan {
  return {
    id: row.id,
    goalId: row.goal_id,
    contentMd: row.content_md,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function dbGoalPlanRevisionToUi(row: GoalPlanRevisionRow): GoalPlanRevision {
  return {
    id: row.id,
    goalId: row.goal_id,
    contentMd: row.content_md,
    note: row.note,
    source: row.source,
    actorUserId: row.actor_user_id,
    actorAgentKey: row.actor_agent_key,
    actorName: row.actor_name,
    actorRole: row.actor_role,
    actorSource: row.actor_source,
    createdAt: row.created_at,
  };
}
