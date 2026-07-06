import { BrainCircuit, Check, CircleDot, X } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { useDecideProposal } from "@/hooks/useBrainProposals";
import type { Proposal, ProposalChange } from "@/types/domain";
import type { ProposalDecision } from "@/types/forms";

function changeLabel(change: ProposalChange): string {
  return typeof change === "string" ? change : change.label;
}

function hasPotentialTaskUpdate(proposal: Proposal): boolean {
  return proposal.changes.length > 0;
}

export function ProposalCard({ proposal }: { proposal: Proposal }) {
  const decide = useDecideProposal();
  const canApplyTaskUpdate = hasPotentialTaskUpdate(proposal);

  const onDecide = (decision: ProposalDecision) => {
    decide
      .mutateAsync({ id: proposal.id, decision })
      .then(() =>
        toast.success(
          decision === "approved"
            ? canApplyTaskUpdate
              ? "Suggestion approved and applied"
              : "Proposal approved"
            : "Proposal rejected",
        ),
      )
      .catch((err) => toast.error((err as Error).message));
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-start gap-2">
          <BrainCircuit className="mt-0.5 h-4 w-4 shrink-0 text-orbit-primary" aria-hidden />
          <CardTitle className="text-sm font-semibold">{proposal.title}</CardTitle>
        </div>
      </CardHeader>

      <CardContent className="space-y-3">
        <p className="text-sm text-muted-foreground">{proposal.reason}</p>

        {proposal.changes.length > 0 && (
          <ul className="space-y-1.5">
            {proposal.changes.map((change, i) => (
              <li
                key={`${i}-${changeLabel(change)}`}
                className="flex items-start gap-2 text-sm text-foreground"
              >
                <CircleDot
                  className="mt-1 h-2.5 w-2.5 shrink-0 text-orbit-primary"
                  aria-hidden
                />
                <span>{changeLabel(change)}</span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>

      <CardFooter className="gap-2">
        {proposal.status === "pending" && (
          <>
            <Button size="sm" onClick={() => onDecide("approved")} disabled={decide.isPending}>
              <Check className="h-4 w-4" aria-hidden />
              {canApplyTaskUpdate ? "Approve & apply" : "Approve"}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => onDecide("rejected")}
              disabled={decide.isPending}
            >
              <X className="h-4 w-4" aria-hidden />
              Reject
            </Button>
          </>
        )}

        {proposal.status === "approved" && (
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="success">
              <Check className="h-3 w-3" aria-hidden />
              Approved
            </Badge>
            {canApplyTaskUpdate && (
              <span className="text-xs text-muted-foreground">Task update applied</span>
            )}
            {canApplyTaskUpdate && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => onDecide("approved")}
                disabled={decide.isPending}
              >
                Apply task update
              </Button>
            )}
          </div>
        )}

        {proposal.status === "rejected" && (
          <Badge variant="neutral">
            <X className="h-3 w-3" aria-hidden />
            Rejected
          </Badge>
        )}
      </CardFooter>
    </Card>
  );
}
