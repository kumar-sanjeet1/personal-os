import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  addWorkspaceComment,
  convertWorkspaceItemsToTasks,
  fetchWorkspaceProposal,
  fetchWorkspaceProposals,
  updateWorkspaceProposalStatus,
} from "@/data/workspace";
import type { AuditActor, WorkspaceProposalStatus } from "@/types/domain";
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
  const session = useWorkspaceOwnerId();
  return { user, ownerId: session.ownerId ?? user?.id ?? null, session };
}

function workspaceActor(session: ReturnType<typeof useWorkspaceOwnerId>, source: AuditActor["actorSource"] = "pwa"): AuditActor {
  return {
    actorUserId: session.currentUserId,
    actorName: session.displayName,
    actorRole: session.role,
    actorSource: source,
  };
}

export function useAddWorkspaceComment(proposalId: string) {
  const qc = useQueryClient();
  const { user, ownerId, session } = useWorkspaceOwner();
  return useMutation({
    mutationFn: (body: string) => {
      if (!user || !ownerId) throw new Error("You must be signed in.");
      return addWorkspaceComment(ownerId, proposalId, body, user.id, null, "pwa", workspaceActor(session));
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: workspaceKeys.all });
      qc.invalidateQueries({ queryKey: workspaceKeys.detail(proposalId) });
    },
  });
}

export function useUpdateWorkspaceStatus(proposalId: string) {
  const qc = useQueryClient();
  const { user, ownerId, session } = useWorkspaceOwner();
  return useMutation({
    mutationFn: ({ status, note }: { status: WorkspaceProposalStatus; note?: string }) => {
      if (!user || !ownerId) throw new Error("You must be signed in.");
      return updateWorkspaceProposalStatus(ownerId, proposalId, status, note, workspaceActor(session));
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: workspaceKeys.all });
      qc.invalidateQueries({ queryKey: workspaceKeys.detail(proposalId) });
    },
  });
}

export function useConvertWorkspaceItems(proposalId: string) {
  const qc = useQueryClient();
  const { user, ownerId, session } = useWorkspaceOwner();
  return useMutation({
    mutationFn: (itemIds: string[]) => {
      if (!user || !ownerId) throw new Error("You must be signed in.");
      return convertWorkspaceItemsToTasks(ownerId, proposalId, itemIds, workspaceActor(session));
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
