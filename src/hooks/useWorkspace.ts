import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  addWorkspaceComment,
  convertWorkspaceItemsToTasks,
  fetchWorkspaceProposal,
  fetchWorkspaceProposals,
  updateWorkspaceProposalStatus,
} from "@/data/workspace";
import type { WorkspaceProposalStatus } from "@/types/domain";
import { useAuth } from "@/hooks/useAuth";
import { useWorkspaceOwnerId } from "@/hooks/useOrbitSession";

export const workspaceKeys = {
  all: ["workspace_proposals"] as const,
  detail: (id?: string) => ["workspace_proposals", id ?? "missing"] as const,
};

export function useWorkspaceProposals() {
  return useQuery({
    queryKey: workspaceKeys.all,
    queryFn: fetchWorkspaceProposals,
  });
}

export function useWorkspaceProposal(id?: string) {
  return useQuery({
    queryKey: workspaceKeys.detail(id),
    queryFn: () => fetchWorkspaceProposal(id!),
    enabled: !!id,
  });
}

function useWorkspaceOwner() {
  const { user } = useAuth();
  const { ownerId } = useWorkspaceOwnerId();
  return { user, ownerId: ownerId ?? user?.id ?? null };
}

export function useAddWorkspaceComment(proposalId: string) {
  const qc = useQueryClient();
  const { user, ownerId } = useWorkspaceOwner();
  return useMutation({
    mutationFn: (body: string) => {
      if (!user || !ownerId) throw new Error("You must be signed in.");
      return addWorkspaceComment(ownerId, proposalId, body, user.id);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: workspaceKeys.all });
      qc.invalidateQueries({ queryKey: workspaceKeys.detail(proposalId) });
    },
  });
}

export function useUpdateWorkspaceStatus(proposalId: string) {
  const qc = useQueryClient();
  const { user, ownerId } = useWorkspaceOwner();
  return useMutation({
    mutationFn: ({ status, note }: { status: WorkspaceProposalStatus; note?: string }) => {
      if (!user || !ownerId) throw new Error("You must be signed in.");
      return updateWorkspaceProposalStatus(ownerId, proposalId, status, note);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: workspaceKeys.all });
      qc.invalidateQueries({ queryKey: workspaceKeys.detail(proposalId) });
    },
  });
}

export function useConvertWorkspaceItems(proposalId: string) {
  const qc = useQueryClient();
  const { user, ownerId } = useWorkspaceOwner();
  return useMutation({
    mutationFn: (itemIds: string[]) => {
      if (!user || !ownerId) throw new Error("You must be signed in.");
      return convertWorkspaceItemsToTasks(ownerId, proposalId, itemIds);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: workspaceKeys.all });
      qc.invalidateQueries({ queryKey: workspaceKeys.detail(proposalId) });
      qc.invalidateQueries({ queryKey: ["tasks"] });
      qc.invalidateQueries({ queryKey: ["projects"] });
      qc.invalidateQueries({ queryKey: ["people"] });
      qc.invalidateQueries({ queryKey: ["goals"] });
    },
  });
}
