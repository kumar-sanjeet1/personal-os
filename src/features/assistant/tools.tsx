import { makeAssistantToolUI } from "@assistant-ui/react";
import { Sparkles } from "lucide-react";

import type {
  RescheduleDraft,
  TaskDraft,
  TaskUpdateDraft,
  WorkoutDraft,
} from "@/types/assistant";
import { TaskDraftCard } from "@/features/assistant/TaskDraftCard";
import { TaskUpdateDraftCard } from "@/features/assistant/TaskUpdateDraftCard";
import { WorkoutDraftCard } from "@/features/assistant/WorkoutDraftCard";
import { RescheduleDraftCard } from "@/features/assistant/RescheduleDraftCard";

/**
 * Draft cards are rendered as assistant-ui generative UI: the Brain streams a
 * tool call per draft, and these components map each tool to its existing card.
 * The card's confirm logic (useCreateTask / useLogWorkout / useCreateProposal /
 * task-action hooks) is unchanged — only the draft source moved from a
 * `data-drafts` message part to the tool's streamed args.
 *
 * Render the card only once the tool input is fully streamed: the server's tool
 * `execute` echoes the validated args back as `result`, so a present result (or
 * a "complete" status) is our readiness signal. This avoids the card's form
 * state initializing from partial, mid-stream args.
 */
function DraftPending({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-2 rounded-2xl border border-dashed bg-card/60 px-3.5 py-3 text-xs text-muted-foreground">
      <Sparkles className="h-3.5 w-3.5 animate-pulse text-orbit-primary" aria-hidden />
      {label}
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
      <DraftPending label="Preparing task draft…" />
    ),
});

export const UpdateTaskDraftToolUI = makeAssistantToolUI<TaskUpdateDraft, TaskUpdateDraft>({
  toolName: "update_task_draft",
  render: ({ args, result, status }) =>
    isReady(result, status) ? (
      <TaskUpdateDraftCard draft={(result ?? args) as TaskUpdateDraft} />
    ) : (
      <DraftPending label="Preparing task update…" />
    ),
});

export const LogWorkoutDraftToolUI = makeAssistantToolUI<WorkoutDraft, WorkoutDraft>({
  toolName: "log_workout_draft",
  render: ({ args, result, status }) =>
    isReady(result, status) ? (
      <WorkoutDraftCard draft={(result ?? args) as WorkoutDraft} />
    ) : (
      <DraftPending label="Parsing your workout…" />
    ),
});

export const ProposeRescheduleToolUI = makeAssistantToolUI<RescheduleDraft, RescheduleDraft>({
  toolName: "propose_reschedule",
  render: ({ args, result, status }) =>
    isReady(result, status) ? (
      <RescheduleDraftCard draft={(result ?? args) as RescheduleDraft} />
    ) : (
      <DraftPending label="Drafting a reschedule…" />
    ),
});

/** Mount once inside AssistantRuntimeProvider to register all draft tool UIs. */
export function BrainToolUIs() {
  return (
    <>
      <CreateTaskDraftToolUI />
      <UpdateTaskDraftToolUI />
      <LogWorkoutDraftToolUI />
      <ProposeRescheduleToolUI />
    </>
  );
}
