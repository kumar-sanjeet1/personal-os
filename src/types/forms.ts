import type { TaskAction, TaskArea, TaskPriority } from "@/types/domain";
import type { AuditActor } from "@/types/domain";
import type { SourceChannel } from "@/types/database";

/** Payload for appending a task_events row alongside a task mutation. */
export type TaskEventPayload = {
  eventType: string;
  note?: string | null;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  /** Defaults to 'pwa' when omitted. */
  source?: SourceChannel;
  actor?: AuditActor | null;
};

/** What the in-sheet action form submits. */
export type TaskActionPayload = {
  action: TaskAction;
  note?: string;
};

/** Task capture input. Produced by the AI assistant (or the manual fallback). */
export type CapturePayload = {
  title: string;
  description?: string | null;
  area: TaskArea;
  due: "today" | "tomorrow" | "backlog";
  /** Explicit ISO timestamp (AI-set). Overrides `due` when present. */
  dueAt?: string | null;
  streamId?: string | null;
  projectId?: string | null;
  goalId?: string | null;
  /** Existing people.id to assign the task to, or null for owner/unassigned work. */
  assigneeId?: string | null;
  priority?: TaskPriority;
  effortMinutes?: number | null;
  tags?: string[];
};

export type ProposalDecision = "approved" | "rejected";

/** Goal capture input. Produced by the AI assistant or future manual goal forms. */
export type GoalCapturePayload = {
  title: string;
  area: TaskArea;
  metric?: string | null;
  currentValue?: number | null;
  targetValue?: number | null;
  targetDate?: string | null;
  streamId?: string | null;
  projectId?: string | null;
  tags?: string[];
  /** Optional markdown plan to save immediately after the goal is created. */
  planMd?: string | null;
};

// --- gym logging (Phase 6B / 6D) ---------------------------------------------

/** One set within a logged exercise. */
export type SetInput = {
  weightKg: number;
  reps: number;
  rpe?: number | null;
};

/** One exercise's sets within a session. Exercises are matched/created by name. */
export type ExerciseLogInput = {
  exerciseName: string;
  muscleGroup?: string | null;
  sets: SetInput[];
};

/**
 * Workout logging payload. Produced by the manual "log workout" form or by the AI
 * assistant (6D). `logWorkout` upserts exercises by name, inserts one session, then
 * its sets — all under the owner's session so RLS + audit stay intact.
 */
export type WorkoutPayload = {
  /** ISO date 'YYYY-MM-DD'. Defaults to today when omitted. */
  date?: string;
  category?: string | null;
  notes?: string | null;
  entries: ExerciseLogInput[];
};
