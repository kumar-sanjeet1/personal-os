import { useState } from "react";
import { Check, ClipboardList, X } from "lucide-react";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";

import type { GoalPlanDraft } from "@/types/assistant";
import { useUpsertGoalPlan } from "@/hooks/useGoalPlan";
import { useUiStore } from "@/store/uiStore";
import { Markdown } from "@/components/shared/Markdown";
import { DraftCard, ResolvedCard } from "@/features/assistant/DraftCard";

export function GoalPlanDraftCard({ draft }: { draft: GoalPlanDraft }) {
  const upsert = useUpsertGoalPlan(draft.goalId);
  const navigate = useNavigate();
  const closeAssistant = useUiStore((s) => s.closeAssistant);
  const [state, setState] = useState<"draft" | "committed" | "dismissed">("draft");

  async function confirm() {
    if (!draft.goalId || !draft.contentMd.trim()) {
      toast.error("This plan draft is missing a goal or plan content.");
      return;
    }
    try {
      await upsert.mutateAsync({
        contentMd: draft.contentMd.trim(),
        note: draft.note ?? draft.rationale ?? "Updated from Orbit Brain draft",
      });
      setState("committed");
      toast.success("Goal plan updated.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't update the plan.");
    }
  }

  function open() {
    closeAssistant();
    navigate(`/goals/${draft.goalId}`);
  }

  if (state === "committed") {
    return <ResolvedCard icon={Check} tone="done" accent="violet" label={`Plan updated: ${draft.goalTitle}`} onOpen={open} />;
  }
  if (state === "dismissed") return <ResolvedCard icon={X} tone="muted" label="Plan update discarded" />;

  return (
    <DraftCard
      accent="violet"
      icon={ClipboardList}
      label="Goal plan update"
      onDiscard={() => setState("dismissed")}
      onConfirm={confirm}
      confirmLabel="Confirm plan"
      pending={upsert.isPending}
      disabled={!draft.contentMd.trim()}
    >
      <div className="space-y-2">
        <div className="text-sm font-semibold text-foreground">{draft.goalTitle}</div>
        {draft.rationale && <p className="rounded-lg bg-muted/60 px-2.5 py-1.5 text-xs text-foreground">{draft.rationale}</p>}
        <div className="max-h-60 overflow-auto rounded-xl border bg-card px-3 py-2 text-sm">
          <Markdown content={draft.contentMd} />
        </div>
      </div>
    </DraftCard>
  );
}
