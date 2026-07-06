import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Check, Target, X } from "lucide-react";
import { toast } from "sonner";

import type { GoalDraft } from "@/types/assistant";
import type { GoalCapturePayload } from "@/types/forms";
import { useCreateGoal, useGoals } from "@/hooks/useGoals";
import { useUiStore } from "@/store/uiStore";
import { Badge } from "@/components/ui/badge";
import { Markdown } from "@/components/shared/Markdown";
import { formatDue } from "@/lib/dateUtils";
import { DraftCard, ResolvedCard } from "@/features/assistant/DraftCard";

function normalizeGoalTitle(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\b(goal|target|plan|for|the|a|an|to|of)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function GoalDraftCard({ draft }: { draft: GoalDraft }) {
  const create = useCreateGoal();
  const goals = useGoals();
  const navigate = useNavigate();
  const closeAssistant = useUiStore((s) => s.closeAssistant);
  const [state, setState] = useState<"draft" | "committed" | "dismissed">("draft");
  const [createdId, setCreatedId] = useState<string | null>(null);

  const title = draft.title.trim();
  const hasTarget = draft.targetValue != null && draft.metric;
  const existingGoal = (goals.data ?? []).find((goal) => {
    const current = normalizeGoalTitle(goal.title);
    const next = normalizeGoalTitle(title);
    return current.length > 3 && next.length > 3 && (current === next || current.includes(next) || next.includes(current));
  });

  async function confirm() {
    if (!title) {
      toast.error("This goal draft has no title.");
      return;
    }
    if (existingGoal) {
      setCreatedId(existingGoal.id);
      setState("committed");
      toast.info("That goal already exists. I opened the existing goal instead of creating a duplicate.");
      return;
    }
    const payload: GoalCapturePayload = {
      title,
      area: draft.area,
      metric: draft.metric?.trim() || null,
      currentValue: draft.currentValue ?? 0,
      targetValue: draft.targetValue ?? null,
      targetDate: draft.targetDate ?? null,
      streamId: draft.streamId ?? null,
      projectId: draft.projectId ?? null,
      tags: draft.tags ?? [],
      planMd: draft.planMd?.trim() || null,
    };
    try {
      const goal = await create.mutateAsync(payload);
      setCreatedId(goal.id);
      setState("committed");
      toast.success(payload.planMd ? "Goal and plan added." : "Goal added.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't add the goal.");
    }
  }

  function open() {
    if (!createdId) return;
    closeAssistant();
    navigate(`/goals/${createdId}`);
  }

  if (state === "committed") {
    return (
      <ResolvedCard
        icon={Check}
        tone="done"
        accent="green"
        label={`${existingGoal ? "Existing goal" : "Goal added"}: ${title}`}
        onOpen={open}
        openLabel="Open goal"
      />
    );
  }
  if (state === "dismissed") {
    return <ResolvedCard icon={X} tone="muted" label="Goal draft discarded" />;
  }

  return (
    <DraftCard
      accent="green"
      icon={Target}
      label="New goal"
      onDiscard={() => setState("dismissed")}
      onConfirm={confirm}
      confirmLabel={draft.planMd ? "Confirm goal & plan" : "Confirm goal"}
      pending={create.isPending}
      disabled={!title}
    >
      <div className="space-y-1.5">
        <div className="text-sm font-semibold text-foreground">{title}</div>
        {hasTarget && (
          <p className="text-xs text-muted-foreground">
            Target: {draft.currentValue ?? 0} → {draft.targetValue} {draft.metric}
          </p>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5">
        <Badge variant="neutral">{draft.area}</Badge>
        {draft.targetDate && <Badge variant="neutral">{formatDue(draft.targetDate)}</Badge>}
        {draft.streamId && <Badge variant="neutral">Stream linked</Badge>}
        {draft.projectId && <Badge variant="neutral">Project linked</Badge>}
        {draft.planMd && <Badge variant="primary">Plan included</Badge>}
        {existingGoal && <Badge variant="warning">Already exists</Badge>}
        {(draft.tags ?? []).slice(0, 3).map((tag) => (
          <Badge key={tag} variant="neutral">
            {tag}
          </Badge>
        ))}
      </div>

      {draft.planMd && (
        <div className="rounded-xl border bg-muted/30 px-3 py-2">
          <div className="mb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            Plan preview
          </div>
          <Markdown content={draft.planMd} className="text-xs" />
        </div>
      )}
    </DraftCard>
  );
}
