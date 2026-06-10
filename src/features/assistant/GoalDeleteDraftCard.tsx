import { useState } from "react";
import { Check, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";

import type { GoalDeleteDraft } from "@/types/assistant";
import { useDeleteGoal } from "@/hooks/useGoals";
import { useUiStore } from "@/store/uiStore";
import { Badge } from "@/components/ui/badge";
import { DraftCard, ResolvedCard } from "@/features/assistant/DraftCard";

export function GoalDeleteDraftCard({ draft }: { draft: GoalDeleteDraft }) {
  const deleteGoal = useDeleteGoal();
  const navigate = useNavigate();
  const closeAssistant = useUiStore((s) => s.closeAssistant);
  const [state, setState] = useState<"draft" | "committed" | "dismissed">("draft");

  async function confirm() {
    if (!draft.goalId) {
      toast.error("This delete draft has no goal id.");
      return;
    }
    try {
      await deleteGoal.mutateAsync({ goalId: draft.goalId });
      setState("committed");
      toast.success("Goal deleted. Linked tasks were preserved.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't delete the goal.");
    }
  }

  function openGoals() {
    closeAssistant();
    navigate("/goals");
  }

  if (state === "committed") {
    return <ResolvedCard icon={Check} tone="done" accent="red" label={`Goal deleted: ${draft.goalTitle}`} onOpen={openGoals} openLabel="Open goals" />;
  }
  if (state === "dismissed") return <ResolvedCard icon={X} tone="muted" label="Goal delete discarded" />;

  return (
    <DraftCard
      accent="red"
      icon={Trash2}
      label="Delete goal"
      onDiscard={() => setState("dismissed")}
      onConfirm={confirm}
      confirmLabel="Delete goal"
      pending={deleteGoal.isPending}
    >
      <div className="space-y-2">
        <div className="text-sm font-semibold text-foreground">{draft.goalTitle}</div>
        <p className="rounded-lg bg-red-50 px-2.5 py-1.5 text-xs text-orbit-urgent">{draft.reason}</p>
        <Badge variant="warning">Linked tasks stay in Orbit, but will be unlinked from this goal.</Badge>
      </div>
    </DraftCard>
  );
}
