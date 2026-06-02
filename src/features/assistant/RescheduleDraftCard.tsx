import { useState } from "react";
import { CalendarClock, Check, X } from "lucide-react";
import { toast } from "sonner";

import type { RescheduleDraft } from "@/types/assistant";
import { useCreateProposal } from "@/hooks/useBrainProposals";
import { Button } from "@/components/ui/button";
import { DraftShell, ResolvedState } from "@/features/assistant/DraftShell";

export function RescheduleDraftCard({ draft }: { draft: RescheduleDraft }) {
  const createProposal = useCreateProposal();
  const [state, setState] = useState<"draft" | "committed" | "dismissed">("draft");

  async function confirm() {
    try {
      await createProposal.mutateAsync({
        title: draft.title,
        reason: draft.reason,
        changes: draft.changes,
      });
      setState("committed");
      toast.success("Proposal sent to Brain Inbox.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't create the proposal.");
    }
  }

  if (state === "committed")
    return <ResolvedState icon={Check} tone="done" label="Proposal sent to Brain Inbox" />;
  if (state === "dismissed")
    return <ResolvedState icon={X} tone="muted" label="Reschedule draft discarded" />;

  return (
    <DraftShell icon={CalendarClock} eyebrow="Reschedule proposal">
      <div className="text-sm font-medium text-foreground">{draft.title}</div>
      <p className="text-xs text-muted-foreground">{draft.reason}</p>
      {draft.changes.length > 0 && (
        <ul className="space-y-1">
          {draft.changes.map((c, i) => (
            <li key={i} className="flex gap-2 text-sm text-foreground">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" aria-hidden />
              {c}
            </li>
          ))}
        </ul>
      )}

      <div className="flex gap-2 pt-1">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setState("dismissed")}
          disabled={createProposal.isPending}
        >
          Discard
        </Button>
        <Button size="sm" className="flex-1" onClick={confirm} disabled={createProposal.isPending}>
          {createProposal.isPending ? "Sending…" : "Confirm proposal"}
        </Button>
      </div>
    </DraftShell>
  );
}
