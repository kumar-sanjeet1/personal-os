import { useState } from "react";
import {
  Ban,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock3,
  Flag,
  MessageSquarePlus,
  PencilLine,
  UserRound,
  SkipForward,
  Timer,
  X,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";

import type { TaskUpdateDraft } from "@/types/assistant";
import { useAddTaskNote, useBlockTask, useCompleteTask, useRescheduleTask, useSkipTask, useUpdateTaskFields } from "@/hooks/useTasks";
import { useUiStore } from "@/store/uiStore";
import { Badge } from "@/components/ui/badge";
import { formatDue, formatTime } from "@/lib/dateUtils";
import { DraftCard, ResolvedCard, type DraftAccent } from "@/features/assistant/DraftCard";

type Action = TaskUpdateDraft["action"];

const ACTION_THEME: Record<
  Action,
  { accent: DraftAccent; icon: LucideIcon; label: string; confirmLabel: string; pastTense: string }
> = {
  complete: { accent: "green", icon: CheckCircle2, label: "Mark complete", confirmLabel: "Confirm complete", pastTense: "Completed" },
  block: { accent: "red", icon: Ban, label: "Mark blocked", confirmLabel: "Confirm block", pastTense: "Blocked" },
  skip: { accent: "slate", icon: SkipForward, label: "Skip task", confirmLabel: "Confirm skip", pastTense: "Skipped" },
  reschedule: { accent: "violet", icon: CalendarClock, label: "Reschedule", confirmLabel: "Confirm new time", pastTense: "Rescheduled" },
  add_note: { accent: "blue", icon: MessageSquarePlus, label: "Add note", confirmLabel: "Add note", pastTense: "Noted" },
  update_fields: { accent: "violet", icon: PencilLine, label: "Update task fields", confirmLabel: "Confirm updates", pastTense: "Updated" },
};

export function TaskUpdateDraftCard({ draft }: { draft: TaskUpdateDraft }) {
  const addNote = useAddTaskNote();
  const complete = useCompleteTask();
  const block = useBlockTask();
  const skip = useSkipTask();
  const reschedule = useRescheduleTask();
  const updateFields = useUpdateTaskFields();
  const openTask = useUiStore((s) => s.openTask);
  const closeAssistant = useUiStore((s) => s.closeAssistant);
  const [state, setState] = useState<"draft" | "committed" | "dismissed">("draft");

  const theme = ACTION_THEME[draft.action];
  const note = draft.note?.trim() ?? "";
  const pending =
    addNote.isPending || complete.isPending || block.isPending || skip.isPending || reschedule.isPending || updateFields.isPending;
  const missingNote = draft.action === "add_note" && !note;
  const missingTime = draft.action === "reschedule" && !draft.dueAt;
  const fieldChanges = [
    draft.priority && { icon: Flag, label: `Priority: ${draft.priority}` },
    draft.dueAt && { icon: Clock3, label: `${formatDue(draft.dueAt)} · ${formatTime(draft.dueAt)}` },
    draft.effortMinutes != null && { icon: Timer, label: `Effort: ${draft.effortMinutes}m` },
    draft.assigneeId !== undefined && {
      icon: UserRound,
      label: draft.assigneeId ? `Worker: ${draft.assigneeName ?? "Selected person"}` : "Worker: Sanjeet",
    },
    draft.title && { icon: PencilLine, label: `Title: ${draft.title}` },
    draft.description && { icon: MessageSquarePlus, label: "Description update" },
  ].filter(Boolean) as { icon: LucideIcon; label: string }[];
  const missingFieldPatch = draft.action === "update_fields" && fieldChanges.length === 0;

  async function confirm() {
    if (missingNote) return;
    if (missingTime) {
      toast.error("I need a target time before rescheduling.");
      return;
    }
    try {
      if (draft.action === "add_note") await addNote.mutateAsync({ id: draft.taskId, note });
      if (draft.action === "complete") await complete.mutateAsync({ id: draft.taskId, note: note || undefined });
      if (draft.action === "block") await block.mutateAsync({ id: draft.taskId, note: note || undefined });
      if (draft.action === "skip") await skip.mutateAsync({ id: draft.taskId, note: note || undefined });
      if (draft.action === "reschedule") {
        await reschedule.mutateAsync({ id: draft.taskId, dueAt: draft.dueAt as string, note: note || undefined });
      }
      if (draft.action === "update_fields") {
        await updateFields.mutateAsync({
          id: draft.taskId,
          changes: {
            title: draft.title,
            description: draft.description,
            priority: draft.priority,
            dueAt: draft.dueAt,
            effortMinutes: draft.effortMinutes,
            assigneeId: draft.assigneeId,
          },
          note: note || draft.rationale || undefined,
        });
      }
      setState("committed");
      toast.success("Task updated.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't update the task.");
    }
  }

  function open() {
    closeAssistant();
    openTask(draft.taskId);
  }

  if (state === "committed") {
    return (
      <ResolvedCard
        icon={Check}
        tone="done"
        accent={theme.accent}
        label={`${theme.pastTense}: ${draft.taskTitle}`}
        onOpen={open}
      />
    );
  }
  if (state === "dismissed") {
    return <ResolvedCard icon={X} tone="muted" label="Task update discarded" />;
  }

  return (
    <DraftCard
      accent={theme.accent}
      icon={theme.icon}
      label={theme.label}
      onDiscard={() => setState("dismissed")}
      onConfirm={confirm}
      confirmLabel={theme.confirmLabel}
      pending={pending}
      disabled={missingNote || missingFieldPatch}
    >
      <div className="space-y-2">
        <div className="text-sm font-semibold text-foreground">{draft.taskTitle}</div>

        {draft.action === "reschedule" && draft.dueAt && (
          <div className="flex items-center gap-1.5 text-xs font-medium text-violet-700">
            <CalendarClock className="h-3.5 w-3.5" aria-hidden />
            {formatDue(draft.dueAt)} · {formatTime(draft.dueAt)}
          </div>
        )}

        {draft.action === "update_fields" && (
          <div className="flex flex-wrap gap-1.5">
            {fieldChanges.length > 0 ? fieldChanges.map(({ icon: Icon, label }) => (
              <Badge key={label} variant="neutral">
                <Icon className="h-3 w-3" aria-hidden />
                {label}
              </Badge>
            )) : (
              <Badge variant="warning">No concrete field changes</Badge>
            )}
          </div>
        )}

        {note ? (
          <p className="rounded-lg bg-muted/60 px-2.5 py-1.5 text-xs text-foreground">{note}</p>
        ) : missingNote ? (
          <p className="text-xs italic text-muted-foreground">No note provided — discard or ask me to add one.</p>
        ) : null}

        {draft.rationale && <Badge variant="warning">{draft.rationale}</Badge>}
      </div>
    </DraftCard>
  );
}
