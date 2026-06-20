import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { fetchProposals, createProposal, decideProposal } from "@/data/brain-proposals";
import type { ProposalChange } from "@/types/domain";
import type { ProposalDecision } from "@/types/forms";
import { useAuth } from "@/hooks/useAuth";
import { useWorkspaceOwnerId } from "@/hooks/useOrbitSession";

export const proposalKeys = {
  all: ["brain_proposals"] as const,
  list: (status?: string) => ["brain_proposals", status ?? "all"] as const,
};

export function useBrainProposals(
  opts: { status?: "pending" | "approved" | "rejected"; limit?: number } = {},
) {
  return useQuery({
    queryKey: proposalKeys.list(opts.status),
    queryFn: () => fetchProposals(opts),
  });
}

export function useCreateProposal() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: (input: { title: string; reason: string; changes?: ProposalChange[] }) => {
      if (!user) throw new Error("You must be signed in.");
      return createProposal(user.id, input);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: proposalKeys.all }),
  });
}

export function useDecideProposal() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const { ownerId: workspaceOwnerId } = useWorkspaceOwnerId();
  return useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: ProposalDecision }) => {
      if (!user) throw new Error("You must be signed in.");
      return decideProposal(id, decision, user.id, workspaceOwnerId ?? user.id);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: proposalKeys.all });
      qc.invalidateQueries({ queryKey: ["tasks"] });
      qc.invalidateQueries({ queryKey: ["task_events"] });
      qc.invalidateQueries({ queryKey: ["home"] });
      qc.invalidateQueries({ queryKey: ["projects"] });
      qc.invalidateQueries({ queryKey: ["goals"] });
    },
  });
}
