import { makeAssistantToolUI } from "@assistant-ui/react";
import { CalendarClock, ClipboardList, Dumbbell, FilePenLine, ListPlus, Target, Trash2, type LucideIcon } from "lucide-react";

import type {
  RescheduleDraft,
  GoalDraft,
  GoalPlanDraft,
  GoalUpdateDraft,
  GoalDeleteDraft,
  TaskDraft,
  TaskUpdateDraft,
  WorkoutDraft,
} from "@/types/assistant";
import { cn } from "@/lib/utils";
import { DRAFT_ACCENTS, type DraftAccent } from "@/features/assistant/DraftCard";
import { TaskDraftCard } from "@/features/assistant/TaskDraftCard";
import { TaskUpdateDraftCard } from "@/features/assistant/TaskUpdateDraftCard";
import { WorkoutDraftCard } from "@/features/assistant/WorkoutDraftCard";
import { RescheduleDraftCard } from "@/features/assistant/RescheduleDraftCard";
import { GoalDraftCard } from "@/features/assistant/GoalDraftCard";
import { GoalUpdateDraftCard } from "@/features/assistant/GoalUpdateDraftCard";
import { GoalPlanDraftCard } from "@/features/assistant/GoalPlanDraftCard";
import { GoalDeleteDraftCard } from "@/features/assistant/GoalDeleteDraftCard";

/**
 * Draft cards are rendered as assistant-ui generative UI: the Brain streams a
 * tool call per draft, and these components map each tool to its existing card.
 * Card confirm logic (useCreateTask / useLogWorkout / useCreateProposal /
 * task-action hooks) is unchanged — only the draft source is the streamed args.
 *
 * Render the real card only once the tool input is fully streamed (the server's
 * tool `execute` echoes the validated args back as `result`), so the card's state
 * never initializes from partial, mid-stream args. Until then show a themed
 * skeleton matching the action's accent so the action type reads immediately.
 */
function DraftSkeleton({ accent, icon: Icon, label }: { accent: DraftAccent; icon: LucideIcon; label: string }) {
  const theme = DRAFT_ACCENTS[accent];
  return (
    <div className={cn("animate-slide-up overflow-hidden rounded-2xl border border-l-2 bg-card shadow-card", theme.edge)}>
      <div className={cn("flex items-center gap-2 px-3 py-2", theme.band)}>
        <span className={cn("flex h-6 w-6 items-center justify-center rounded-lg", theme.iconChip)}>
          <Icon className="h-3.5 w-3.5 animate-pulse" aria-hidden />
        </span>
        <span className="text-[11px] font-semibold uppercase tracking-[0.14em]">{label}</span>
      </div>
      <div className="space-y-2 p-3">
        <div className="h-3.5 w-2/3 animate-pulse rounded bg-muted" />
        <div className="h-3 w-full animate-pulse rounded bg-muted/70" />
        <div className="h-3 w-1/3 animate-pulse rounded bg-muted/70" />
      </div>
    </div>
  );
}

function isReady(result: unknown, status?: { type?: string }) {
  return result != null || status?.type === "complete";
}

export const CreateTaskDraftToolUI = makeAssistantToolUI<TaskDraft, TaskDraft>({
  toolName: "create_task_draft",
  render: ({ args, result, status }) =>
    isReady(result, status) ? (
      <TaskDraftCard draft={(result ?? args) as TaskDraft} />
    ) : (
      <DraftSkeleton accent="blue" icon={ListPlus} label="New task" />
    ),
});

export const UpdateTaskDraftToolUI = makeAssistantToolUI<TaskUpdateDraft, TaskUpdateDraft>({
  toolName: "update_task_draft",
  render: ({ args, result, status }) =>
    isReady(result, status) ? (
      <TaskUpdateDraftCard draft={(result ?? args) as TaskUpdateDraft} />
    ) : (
      <DraftSkeleton accent="blue" icon={FilePenLine} label="Task update" />
    ),
});

export const LogWorkoutDraftToolUI = makeAssistantToolUI<WorkoutDraft, WorkoutDraft>({
  toolName: "log_workout_draft",
  render: ({ args, result, status }) =>
    isReady(result, status) ? (
      <WorkoutDraftCard draft={(result ?? args) as WorkoutDraft} />
    ) : (
      <DraftSkeleton accent="teal" icon={Dumbbell} label="Workout" />
    ),
});

export const CreateGoalDraftToolUI = makeAssistantToolUI<GoalDraft, GoalDraft>({
  toolName: "create_goal_draft",
  render: ({ args, result, status }) =>
    isReady(result, status) ? (
      <GoalDraftCard draft={(result ?? args) as GoalDraft} />
    ) : (
      <DraftSkeleton accent="green" icon={Target} label="New goal" />
    ),
});

export const UpdateGoalDraftToolUI = makeAssistantToolUI<GoalUpdateDraft, GoalUpdateDraft>({
  toolName: "update_goal_draft",
  render: ({ args, result, status }) =>
    isReady(result, status) ? (
      <GoalUpdateDraftCard draft={(result ?? args) as GoalUpdateDraft} />
    ) : (
      <DraftSkeleton accent="green" icon={Target} label="Goal update" />
    ),
});

export const UpdateGoalPlanDraftToolUI = makeAssistantToolUI<GoalPlanDraft, GoalPlanDraft>({
  toolName: "update_goal_plan_draft",
  render: ({ args, result, status }) =>
    isReady(result, status) ? (
      <GoalPlanDraftCard draft={(result ?? args) as GoalPlanDraft} />
    ) : (
      <DraftSkeleton accent="violet" icon={ClipboardList} label="Goal plan" />
    ),
});

export const DeleteGoalDraftToolUI = makeAssistantToolUI<GoalDeleteDraft, GoalDeleteDraft>({
  toolName: "delete_goal_draft",
  render: ({ args, result, status }) =>
    isReady(result, status) ? (
      <GoalDeleteDraftCard draft={(result ?? args) as GoalDeleteDraft} />
    ) : (
      <DraftSkeleton accent="red" icon={Trash2} label="Delete goal" />
    ),
});

export const ProposeRescheduleToolUI = makeAssistantToolUI<RescheduleDraft, RescheduleDraft>({
  toolName: "propose_reschedule",
  render: ({ args, result, status }) =>
    isReady(result, status) ? (
      <RescheduleDraftCard draft={(result ?? args) as RescheduleDraft} />
    ) : (
      <DraftSkeleton accent="amber" icon={CalendarClock} label="Reschedule plan" />
    ),
});

/** Mount once inside AssistantRuntimeProvider to register all draft tool UIs. */
export function BrainToolUIs() {
  return (
    <>
      <CreateTaskDraftToolUI />
      <UpdateTaskDraftToolUI />
      <LogWorkoutDraftToolUI />
      <CreateGoalDraftToolUI />
      <UpdateGoalDraftToolUI />
      <UpdateGoalPlanDraftToolUI />
      <DeleteGoalDraftToolUI />
      <ProposeRescheduleToolUI />
    </>
  );
}
