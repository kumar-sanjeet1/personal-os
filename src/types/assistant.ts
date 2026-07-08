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
};

export type OrbitChatMessage = UIMessage<unknown, { drafts: AssistantDrafts }>;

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
    title: string;
    area: string;
    streamId?: string | null;
    projectId?: string | null;
    metric?: string | null;
    targetValue?: number | null;
    targetDate?: string | null;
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
