import { useState } from "react";
import { Check, FilePenLine, X } from "lucide-react";
import { toast } from "sonner";

import type { TaskUpdateDraft } from "@/types/assistant";
import { useAddTaskNote, useBlockTask, useCompleteTask, useRescheduleTask, useSkipTask } from "@/hooks/useTasks";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { DraftShell, ResolvedState } from "@/features/assistant/DraftShell";

const ACTION_LABEL: Record<TaskUpdateDraft["action"], string> = {
  add_note: "Add note",
  complete: "Mark complete",
  block: "Mark blocked",
  skip: "Skip task",
  reschedule: "Change time",
};

export function TaskUpdateDraftCard({ draft }: { draft: TaskUpdateDraft }) {
  const addNote = useAddTaskNote();
  const complete = useCompleteTask();
  const block = useBlockTask();
  const skip = useSkipTask();
  const reschedule = useRescheduleTask();
  const [state, setState] = useState<"draft" | "committed" | "dismissed">("draft");
  const [note, setNote] = useState(draft.note ?? "");

  const pending = addNote.isPending || complete.isPending || block.isPending || skip.isPending || reschedule.isPending;

  async function confirm() {
    const cleanNote = note.trim();
    if (draft.action === "add_note" && !cleanNote) {
      toast.error("Add a note before confirming.");
      return;
    }
    if (draft.action === "reschedule" && !draft.dueAt) {
      toast.error("I need a target time before rescheduling.");
      return;
    }

    try {
      if (draft.action === "add_note") await addNote.mutateAsync({ id: draft.taskId, note: cleanNote });
      if (draft.action === "complete") await complete.mutateAsync({ id: draft.taskId, note: cleanNote || undefined });
      if (draft.action === "block") await block.mutateAsync({ id: draft.taskId, note: cleanNote || undefined });
      if (draft.action === "skip") await skip.mutateAsync({ id: draft.taskId, note: cleanNote || undefined });
      if (draft.action === "reschedule") {
        await reschedule.mutateAsync({ id: draft.taskId, dueAt: draft.dueAt as string, note: cleanNote || undefined });
      }
      setState("committed");
      toast.success("Task updated.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't update the task.");
    }
  }

  if (state === "committed") return <ResolvedState icon={Check} tone="done" label={`Updated "${draft.taskTitle}"`} />;
  if (state === "dismissed") return <ResolvedState icon={X} tone="muted" label="Task update discarded" />;

  return (
    <DraftShell icon={FilePenLine} eyebrow="Task update draft">
      <div className="space-y-1">
        <div className="text-sm font-medium text-foreground">{draft.taskTitle}</div>
        <div className="flex flex-wrap gap-1.5">
          <Badge variant="neutral">{ACTION_LABEL[draft.action]}</Badge>
          {draft.dueAt && <Badge variant="success">{formatDateTime(draft.dueAt)}</Badge>}
          {draft.rationale && <Badge variant="warning">{draft.rationale}</Badge>}
        </div>
      </div>

      <Textarea
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="Reason, note, or progress update..."
        className="min-h-[64px] text-sm"
      />

      <div className="flex gap-2 pt-1">
        <Button variant="ghost" size="sm" onClick={() => setState("dismissed")} disabled={pending}>
          Discard
        </Button>
        <Button size="sm" className="flex-1" onClick={confirm} disabled={pending}>
          {pending ? "Updating..." : "Confirm update"}
        </Button>
      </div>
    </DraftShell>
  );
}

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "New time set";
  return date.toLocaleString(undefined, {
    weekday: "short",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}
