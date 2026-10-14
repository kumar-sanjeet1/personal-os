/**
 * Assistant wire types — the shapes exchanged with the Brain AI server (Phase 6C/6D).
 * The server returns drafts; the PWA renders them as cards and commits on confirm
 * through the existing authenticated hooks (createTask / logWorkout / createProposal).
 */
import type { TaskArea, TaskPriority } from "@/types/domain";
import type { UIMessage } from "ai";
import type { AssistantReference } from "@/store/uiStore";

export type AssistantRole = "user" | "assistant";

export type AssistantMessage = {
  id: string;
  role: AssistantRole;
  text: string;
  /** Drafts attached to an assistant turn (omitted for user turns). */
  drafts?: AssistantDrafts;
  /** True while this assistant turn is still streaming/pending. */
  pending?: boolean;
};

/** A task the assistant proposes. Structurally a superset of CapturePayload. */
export type TaskDraft = {
  title: string;
  description?: string | null;
  area: TaskArea;
  streamId?: string | null;
  projectId?: string | null;
  goalId?: string | null;
  assigneeId?: string | null;
  assigneeName?: string | null;
  priority?: TaskPriority;
  due?: "today" | "tomorrow" | "backlog";
  dueAt?: string | null;
  effortMinutes?: number | null;
  tags?: string[];
};

export type WorkoutDraftSet = { weightKg: number; reps: number; rpe?: number | null };
export type WorkoutDraftEntry = {
  exerciseName: string;
  muscleGroup?: string | null;
  sets: WorkoutDraftSet[];
};
export type WorkoutDraft = {
  date?: string | null;
  category?: string | null;
  notes?: string | null;
  entries: WorkoutDraftEntry[];
};

export type GoalDraft = {
  title: string;
  area: TaskArea;
  metric?: string | null;
  currentValue?: number | null;
  targetValue?: number | null;
  targetDate?: string | null;
  streamId?: string | null;
  projectId?: string | null;
  tags?: string[];
  planMd?: string | null;
};

export type RescheduleDraft = {
  title: string;
  reason: string;
  changes: string[];
  dueAt?: string | null;
  taskPatch?: {
    taskId?: string;
    title?: string;
    description?: string | null;
    status?: "todo" | "progress" | "review" | "done" | "blocked" | "skipped";
    priority?: TaskPriority;
    dueAt?: string | null;
    effortMinutes?: number | null;
    assigneeId?: string | null;
    assigneeName?: string | null;
    tags?: string[];
  } | null;
};

export type TaskUpdateDraft = {
  taskId: string;
  taskTitle: string;
  action: "add_note" | "complete" | "block" | "skip" | "reschedule" | "update_fields";
  dueAt?: string | null;
  priority?: TaskPriority | null;
  effortMinutes?: number | null;
  assigneeId?: string | null;
  assigneeName?: string | null;
  title?: string | null;
  description?: string | null;
  note?: string | null;
  rationale?: string | null;
};

export type GoalUpdateDraft = {
  goalId: string;
  goalTitle: string;
  title?: string | null;
  metric?: string | null;
  currentValue?: number | null;
  targetValue?: number | null;
  targetDate?: string | null;
  tags?: string[];
  rationale?: string | null;
};

export type GoalPlanDraft = {
  goalId: string;
  goalTitle: string;
  contentMd: string;
  note?: string | null;
  rationale?: string | null;
};

export type GoalDeleteDraft = {
  goalId: string;
  goalTitle: string;
  reason: string;
};

export type AssistantDrafts = {
  tasks: TaskDraft[];
  taskUpdates: TaskUpdateDraft[];
  workouts: WorkoutDraft[];
  goals: GoalDraft[];
  goalUpdates: GoalUpdateDraft[];
  goalPlans: GoalPlanDraft[];
  goalDeletes: GoalDeleteDraft[];
  reschedules: RescheduleDraft[];
};

export type AssistantReply = {
  reply: string;
  drafts: AssistantDrafts;
  contextMeta?: {
    requestId: string;
    contextVersion: number;
    snapshotAt: string;
    surface: string;
    source: string;
    warnings: string[];
  };
};

export type BrainResponsePhase = {
  phase: "connecting" | "loading_conversation" | "syncing_context" | "resolving_references" | "thinking" | "validating_actions" | "saving_conversation" | "complete";
  label: string;
  at?: string;
};

export type BrainConversationMeta = {
  persisted: boolean;
  conversationId: string | null;
  warning?: string | null;
};

export type BrainContextMeta = NonNullable<AssistantReply["contextMeta"]>;

export type OrbitChatData = {
  drafts: AssistantDrafts;
  "brain-status": BrainResponsePhase;
  "context-meta": BrainContextMeta;
  "conversation-meta": BrainConversationMeta;
};

export type OrbitChatMessage = UIMessage<unknown, OrbitChatData>;

export type BrainConversationLoad = {
  storage: "supabase" | "device";
  persisted: boolean;
  conversation: {
    id: string;
    title: string | null;
    summary: string | null;
    updatedAt: string;
    scopeKey: string;
  } | null;
  messages: OrbitChatMessage[];
  warning: string | null;
};

/** Context the PWA assembles and sends so the model maps names → real ids. */
export type BrainContext = {
  today: string;
  timeZone?: string;
  timezoneOffsetMinutes?: number;
  actor?: {
    userId: string | null;
    displayName: string;
    role: string;
    workspaceOwnerId: string | null;
    canWrite: boolean;
    isWorkspaceOwner: boolean;
    taskScope?: "assigned" | "all";
    canFinalizeTasks?: boolean;
  };
  focusedReference?: AssistantReference | null;
  sourceStatus?: {
    tasksLoaded: boolean;
    streamsLoaded: boolean;
    projectsLoaded: boolean;
    goalsLoaded: boolean;
    peopleLoaded: boolean;
  };
  taskSummary?: {
    total: number;
    open: number;
    dueToday: number;
    overdue: number;
    blocked: number;
    completed: number;
  };
  streams: { id: string; name: string; areaKind?: "work" | "personal" | null }[];
  projects: { id: string; name: string; streamId: string | null }[];
  goals: {
    id: string;
    publicId: string;
    url?: string;
    title: string;
    area: string;
    streamId?: string | null;
    projectId?: string | null;
    metric?: string | null;
    targetValue?: number | null;
    targetDate?: string | null;
    currentValue?: number | null;
    progress?: number;
    status?: "active" | "completed";
    progressMode?: "metric" | "task";
    rollup?: {
      included: number;
      completed: number;
      blocked: number;
      skipped: number;
      excluded: number;
      health: string;
    };
  }[];
  people: {
    id: string;
    name: string;
    kind?: "human" | "agent";
    agentKey?: string | null;
    status?: string | null;
    capabilities?: string[];
  }[];
  exercises: { name: string; muscleGroup: string | null }[];
  recentWorkouts: { exercise: string; muscleGroup: string | null; lastDate: string | null }[];
  recentTasks: {
    id: string;
    publicId: string;
    url?: string;
    title: string;
    description?: string | null;
    status: string;
    area: string;
    streamId: string | null;
    projectId: string | null;
    goalId: string | null;
    priority: string;
    dueAt: string | null;
    isToday?: boolean;
    isTomorrow?: boolean;
    isOverdue?: boolean;
    due?: string;
    time?: string;
    effort?: string;
    owner?: string;
    assigneeId?: string | null;
    stream?: string;
    project?: string;
    goal?: string | null;
    blocker?: string | null;
  }[];
  todayTasks?: BrainContext["recentTasks"];
  tomorrowTasks?: BrainContext["recentTasks"];
  openTasks?: BrainContext["recentTasks"];
  myTasks?: BrainContext["recentTasks"];
  focusedTasks?: BrainContext["recentTasks"];
  focusedGoals?: BrainContext["goals"];
  focusedGoalPlan?: { goalId: string; contentMd: string } | null;
};
