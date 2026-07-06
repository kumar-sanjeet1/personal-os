import { useState } from "react";
import { Check, Target, X } from "lucide-react";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";

import type { GoalUpdateDraft } from "@/types/assistant";
import { useUpdateGoal } from "@/hooks/useGoals";
import { useUiStore } from "@/store/uiStore";
import { Badge } from "@/components/ui/badge";
import { formatDue } from "@/lib/dateUtils";
import { DraftCard, ResolvedCard } from "@/features/assistant/DraftCard";

export function GoalUpdateDraftCard({ draft }: { draft: GoalUpdateDraft }) {
  const updateGoal = useUpdateGoal();
  const navigate = useNavigate();
  const closeAssistant = useUiStore((s) => s.closeAssistant);
  const [state, setState] = useState<"draft" | "committed" | "dismissed">("draft");

  const changes = [
    draft.title && `Title: ${draft.title}`,
    draft.metric && `Metric: ${draft.metric}`,
    draft.currentValue != null && `Current: ${draft.currentValue}`,
    draft.targetValue != null && `Target: ${draft.targetValue}`,
    draft.targetDate && `Date: ${formatDue(draft.targetDate)}`,
    draft.tags?.length ? `Tags: ${draft.tags.join(", ")}` : null,
  ].filter((change): change is string => typeof change === "string");

  async function confirm() {
    if (!draft.goalId) {
      toast.error("This goal update has no goal id.");
      return;
    }
    try {
      await updateGoal.mutateAsync({
        goalId: draft.goalId,
        payload: {
          title: draft.title,
          metric: draft.metric,
          currentValue: draft.currentValue,
          targetValue: draft.targetValue,
          targetDate: draft.targetDate,
          tags: draft.tags,
        },
      });
      setState("committed");
      toast.success("Goal updated.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't update the goal.");
    }
  }

  function open() {
    closeAssistant();
    navigate(`/goals/${draft.goalId}`);
  }

  if (state === "committed") {
    return <ResolvedCard icon={Check} tone="done" accent="green" label={`Goal updated: ${draft.goalTitle}`} onOpen={open} />;
  }
  if (state === "dismissed") return <ResolvedCard icon={X} tone="muted" label="Goal update discarded" />;

  return (
    <DraftCard
      accent="green"
      icon={Target}
      label="Goal update"
      onDiscard={() => setState("dismissed")}
      onConfirm={confirm}
      confirmLabel="Confirm goal update"
      pending={updateGoal.isPending}
      disabled={changes.length === 0}
    >
      <div className="space-y-2">
        <div className="text-sm font-semibold text-foreground">{draft.goalTitle}</div>
        <div className="flex flex-wrap gap-1.5">
          {changes.length > 0 ? changes.map((change) => <Badge key={change} variant="neutral">{change}</Badge>) : (
            <Badge variant="warning">No concrete changes</Badge>
          )}
        </div>
        {draft.rationale && <p className="rounded-lg bg-muted/60 px-2.5 py-1.5 text-xs text-foreground">{draft.rationale}</p>}
      </div>
    </DraftCard>
  );
}
