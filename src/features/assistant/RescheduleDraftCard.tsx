import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { CalendarClock, Check, X } from "lucide-react";
import { toast } from "sonner";

import type { RescheduleDraft } from "@/types/assistant";
import type { ProposalChange } from "@/types/domain";
import { useCreateProposal } from "@/hooks/useBrainProposals";
import { useUiStore } from "@/store/uiStore";
import { DraftCard, ResolvedCard } from "@/features/assistant/DraftCard";

export function RescheduleDraftCard({ draft }: { draft: RescheduleDraft }) {
  const createProposal = useCreateProposal();
  const navigate = useNavigate();
  const closeAssistant = useUiStore((s) => s.closeAssistant);
  const [state, setState] = useState<"draft" | "committed" | "dismissed">("draft");

  function proposalChanges(): ProposalChange[] {
    const taskId = draft.taskPatch?.taskId;
    if ((draft.taskPatch || draft.dueAt) && taskId) {
      const changes: ProposalChange[] = [
        {
          type: "task_patch",
          taskId,
          label: draft.changes[0] ?? "Apply Brain schedule suggestion",
          patch: {
            title: draft.taskPatch?.title,
            description: draft.taskPatch?.description,
            status: draft.taskPatch?.status,
            priority: draft.taskPatch?.priority,
            dueAt: draft.taskPatch?.dueAt ?? draft.dueAt ?? null,
            tags: draft.taskPatch?.tags,
          },
        },
        ...draft.changes.slice(1),
      ];
      return changes;
    }
    return draft.changes;
  }

  async function confirm() {
    try {
      await createProposal.mutateAsync({
        title: draft.title,
        reason: draft.reason,
        changes: proposalChanges(),
      });
      setState("committed");
      toast.success("Proposal sent to Brain Inbox.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't create the proposal.");
    }
  }

  function open() {
    closeAssistant();
    navigate("/brain");
  }

  if (state === "committed") {
    return (
      <ResolvedCard
        icon={Check}
        tone="done"
        accent="amber"
        label="Proposal sent to Brain Inbox"
        onOpen={open}
        openLabel="Open Inbox"
      />
    );
  }
  if (state === "dismissed") {
    return <ResolvedCard icon={X} tone="muted" label="Reschedule draft discarded" />;
  }

  return (
    <DraftCard
      accent="amber"
      icon={CalendarClock}
      label="Reschedule plan"
      onDiscard={() => setState("dismissed")}
      onConfirm={confirm}
      confirmLabel="Confirm proposal"
      pending={createProposal.isPending}
    >
      <div className="space-y-1">
        <div className="text-sm font-semibold text-foreground">{draft.title}</div>
        <p className="text-xs text-muted-foreground">{draft.reason}</p>
      </div>
      {draft.changes.length > 0 && (
        <ul className="space-y-1">
          {draft.changes.map((c, i) => (
            <li key={i} className="flex gap-2 text-sm text-foreground">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" aria-hidden />
              {c}
            </li>
          ))}
        </ul>
      )}
    </DraftCard>
  );
}
