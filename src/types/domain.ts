/**
 * UI-layer domain types. Components import from here only — never from `database.ts`.
 * The single crossing point between DB rows and these types is `src/data/mapper.ts`.
 */

export type NavId =
  | "home"
  | "work"
  | "workspace"
  | "personal"
  | "goals"
  | "backlog"
  | "completed"
  | "people"
  | "reviews"
  | "brain";

// NOTE: "skipped" is a real DB enum value (task_status). It was missing from the
// prototype's UI type, which silently corrupted round-trips. It is included here.
export type TaskStatus = "todo" | "progress" | "review" | "done" | "blocked" | "skipped";
export type TaskPriority = "High" | "Medium" | "Low";
export type TaskArea = "Work" | "Personal";
export type TaskAction = "complete" | "postpone" | "skip" | "blocked" | "note";

export type ActorSource = "pwa" | "pwa_chat" | "mcp" | "external_api" | "import" | "system";

export type AuditActor = {
  actorUserId?: string | null;
  actorAgentKey?: string | null;
  actorName?: string | null;
  actorRole?: string | null;
  actorSource?: ActorSource | string | null;
};

export type Task = {
  id: string;
  publicId: string;
  title: string;
  description?: string | null;
  area: TaskArea;
  stream: string;
  project: string;
  priority: TaskPriority;
  owner: string;
  /** Human-readable due label (e.g. "Today", "2 days overdue"). Derived from `dueAt`. */
  due: string;
  /** Planned time-of-day label (e.g. "09:30"). */
  time: string;
  /** Effort label (e.g. "45m"). */
  effort: string;
  effortMinutes?: number | null;
  status: TaskStatus;
  tag?: string;
  goal?: string;
  blocker?: string;
  events?: string[];

  // DB linkage (populated by the mapper from Supabase rows).
  dueAt?: string | null;
  streamId?: string | null;
  projectId?: string | null;
  goalId?: string | null;
  goalPublicId?: string | null;
  assigneeId?: string | null;
  reviewRequestedAction?: "complete" | "skip" | null;
  reviewNote?: string | null;
  reviewRequestedAt?: string | null;
  reviewedAt?: string | null;
  reviewedByUserId?: string | null;
  completedByPersonId?: string | null;
  completedByAgentKey?: string | null;
  contributesToGoal?: boolean;
};

export type Proposal = {
  id: string;
  title: string;
  reason: string;
  changes: ProposalChange[];
  status: "pending" | "approved" | "rejected";
};

export type CoachNotificationSeverity = "info" | "warning" | "urgent" | "success";
export type CoachNotificationStatus = "unread" | "read" | "dismissed";

export type CoachNotification = {
  id: string;
  kind: string;
  title: string;
  body: string | null;
  severity: CoachNotificationSeverity;
  status: CoachNotificationStatus;
  area: string | null;
  entityType: string | null;
  entityId: string | null;
  actionUrl: string | null;
  fingerprint: string;
  metadata: Record<string, unknown>;
  dueAt: string | null;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type WorkspaceProposalStatus =
  | "needs_review"
  | "discussing"
  | "approved"
  | "rejected"
  | "converted";

export type WorkspaceProposalItem = {
  id: string;
  proposalId: string;
  title: string;
  description: string | null;
  priority: TaskPriority;
  effortMinutes: number | null;
  suggestedAssigneeId: string | null;
  suggestedAgentKey: string | null;
  streamId: string | null;
  projectId: string | null;
  goalId: string | null;
  tags: string[];
  sortOrder: number;
  approvedAt: string | null;
  convertedTaskId: string | null;
  createdAt: string;
  updatedAt: string;
};

export type WorkspaceComment = {
  id: string;
  proposalId: string;
  authorUserId: string | null;
  authorAgentKey: string | null;
  authorName: string | null;
  authorRole: string | null;
  body: string;
  source: string;
  createdAt: string;
};

export type WorkspaceEvent = {
  id: string;
  proposalId: string;
  eventType: string;
  note: string | null;
  source: string;
  actorUserId?: string | null;
  actorAgentKey?: string | null;
  actorName?: string | null;
  actorRole?: string | null;
  actorSource?: string | null;
  createdAt: string;
};

export type WorkspaceProposal = {
  id: string;
  title: string;
  summary: string;
  status: WorkspaceProposalStatus;
  priority: TaskPriority;
  sourceAgentKey: string | null;
  sourceChannel: string;
  area: string;
  streamId: string | null;
  projectId: string | null;
  clientName: string | null;
  productName: string | null;
  impact: string | null;
  evidence: string[];
  risks: string[];
  planMd: string | null;
  expectedOutcome: string | null;
  metadata: Record<string, unknown>;
  approvedAt: string | null;
  rejectedAt: string | null;
  convertedAt: string | null;
  createdAt: string;
  updatedAt: string;
  items: WorkspaceProposalItem[];
  comments: WorkspaceComment[];
  events: WorkspaceEvent[];
};

export type StreamKnowledge = {
  id: string;
  streamId: string;
  title: string;
  summary: string;
  bodyMd: string;
  version: number;
  source: string;
  updatedByUserId: string | null;
  updatedByAgentKey: string | null;
  createdAt: string;
  updatedAt: string;
};

export type StreamKnowledgeUpdateStatus = "pending" | "approved" | "rejected";

export type StreamKnowledgeUpdateProposal = {
  id: string;
  streamId: string;
  knowledgeId: string | null;
  status: StreamKnowledgeUpdateStatus;
  patchMd: string;
  reason: string;
  source: string;
  sourceTaskId: string | null;
  sourceProposalId: string | null;
  authorUserId: string | null;
  authorAgentKey: string | null;
  authorName: string | null;
  authorRole: string | null;
  decidedByUserId: string | null;
  decidedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type StreamKnowledgeEvent = {
  id: string;
  streamId: string;
  knowledgeId: string | null;
  updateProposalId: string | null;
  eventType: string;
  note: string | null;
  patchMd: string | null;
  beforeVersion: number | null;
  afterVersion: number | null;
  source: string;
  sourceTaskId: string | null;
  sourceProposalId: string | null;
  authorUserId: string | null;
  authorAgentKey: string | null;
  authorName: string | null;
  authorRole: string | null;
  createdAt: string;
};

export type StreamKnowledgeBundle = {
  knowledge: StreamKnowledge | null;
  pendingUpdates: StreamKnowledgeUpdateProposal[];
  events: StreamKnowledgeEvent[];
};

export type ProposalChange =
  | string
  | {
      type: "task_patch";
      taskId: string;
      label: string;
      patch: {
        title?: string;
        description?: string | null;
        status?: TaskStatus;
        priority?: TaskPriority;
        dueAt?: string | null;
        due_at?: string | null;
        effortMinutes?: number | null;
        effort_minutes?: number | null;
        assigneeId?: string | null;
        assignee_id?: string | null;
        projectId?: string | null;
        project_id?: string | null;
        streamId?: string | null;
        stream_id?: string | null;
        goalId?: string | null;
        goal_id?: string | null;
        reviewRequestedAction?: "complete" | "skip" | null;
        review_requested_action?: "complete" | "skip" | null;
        reviewNote?: string | null;
        review_note?: string | null;
        tags?: string[];
      };
    };

export type ChatMessage = {
  id: number;
  role: "user" | "brain";
  text: string;
  suggestion?: string;
};

export type TaskEvent = {
  id: string;
  taskId: string;
  entityPublicId?: string | null;
  eventType: string;
  note: string | null;
  source: string;
  actorUserId?: string | null;
  actorAgentKey?: string | null;
  actorName?: string | null;
  actorRole?: string | null;
  actorSource?: string | null;
  createdAt: string;
};

export type Stream = {
  id: string;
  name: string;
  color: string | null;
  areaId: string | null;
  areaKind: "work" | "personal" | null;
};

export type Project = {
  id: string;
  name: string;
  objective: string | null;
  currentFocus: string | null;
  health: string | null;
  targetDate: string | null;
  streamId: string | null;
};

export type Goal = {
  id: string;
  publicId: string;
  title: string;
  area: TaskArea | string;
  metric: string | null;
  currentValue: number | null;
  targetValue: number | null;
  targetDate: string | null;
  tags: string[];
  /** 0–100 derived progress. */
  progress: number;
  status: "active" | "completed";
  progressMode: "metric" | "task";
  completedAt: string | null;
  completedByUserId: string | null;
  rollup: {
    included: number;
    completed: number;
    blocked: number;
    skipped: number;
    excluded: number;
    health: "completed" | "ready" | "blocked" | "empty" | "in_progress";
  };
  streamId: string | null;
  projectId: string | null;
};

export type GoalEvent = {
  id: string;
  goalId: string;
  entityPublicId: string | null;
  eventType: string;
  note: string | null;
  actorUserId: string | null;
  actorAgentKey: string | null;
  actorName: string | null;
  actorRole: string | null;
  actorSource: string | null;
  source: string;
  createdAt: string;
};

export type Habit = {
  id: string;
  title: string;
  category: string | null;
  targetFrequency: number;
  tags: string[];
};

export type Person = {
  id: string;
  name: string;
  role: string | null;
  notes: string | null;
  followUpAt: string | null;
  kind: "human" | "agent";
  agentKey: string | null;
  status: "idle" | "working" | "blocked" | "offline";
  capabilities: string[];
  lastSeenAt: string | null;
};

export type Note = {
  id: string;
  kind: string;
  title: string | null;
  content: string;
  tags: string[];
  projectId: string | null;
  createdAt: string;
};

export type Review = {
  id: string;
  kind: string; // 'daily' | 'weekly'
  periodStart: string;
  content: Record<string, unknown>;
  approvedAt: string | null;
  createdAt: string;
};

// --- gym / strength tracking (Phase 6B) --------------------------------------

export type Exercise = {
  id: string;
  name: string;
  muscleGroup: string | null;
};

/** One logged set: a weight × reps entry within a session, ordered by setIndex. */
export type WorkoutSet = {
  id: string;
  exerciseId: string;
  exerciseName: string;
  muscleGroup: string | null;
  setIndex: number;
  weightKg: number;
  reps: number;
  rpe: number | null;
};

export type WorkoutSession = {
  id: string;
  date: string; // 'YYYY-MM-DD'
  category: string | null;
  notes: string | null;
  sets: WorkoutSet[];
};

/** A single set's load, used for last-time display and the progression rule. */
export type SetLoad = { weightKg: number; reps: number };

export interface ProjectActivityItem {
  id: string;
  taskId: string;
  taskTitle: string;
  eventType: string;
  note: string | null;
  createdAt: string;
  actorUserId?: string | null;
  actorAgentKey?: string | null;
  actorName?: string | null;
  actorRole?: string | null;
  actorSource?: string | null;
}

// --- goal plans (GP feature) -------------------------------------------------

export interface GoalPlan {
  id: string;
  goalId: string;
  contentMd: string;
  createdAt: string;
  updatedAt: string;
}

export interface GoalPlanRevision {
  id: string;
  goalId: string;
  contentMd: string;
  note: string | null;
  source: string;
  actorUserId: string | null;
  actorAgentKey: string | null;
  actorName: string | null;
  actorRole: string | null;
  actorSource: string | null;
  createdAt: string;
}

/**
 * Per-exercise rollup powering the Gym tab: the most recent session's sets plus
 * a top-weight history for the sparkline. The suggestion is derived (never stored)
 * by `suggestNext` so it's always a hint, not a committed value.
 */
export type ExercisePerformance = {
  exerciseId: string;
  exerciseName: string;
  muscleGroup: string | null;
  lastDate: string | null; // 'YYYY-MM-DD'
  lastSets: SetLoad[];
  /** Top weight per session, oldest → newest. */
  history: number[];
};
