import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  decideStreamKnowledgeUpdate,
  fetchStreamKnowledgeBundle,
  initializeStreamKnowledge,
  proposeStreamKnowledgeUpdate,
  saveStreamKnowledge,
} from "@/data/streamKnowledge";
import type { AuditActor, Stream } from "@/types/domain";
import { useAuth } from "@/hooks/useAuth";
import { useOrbitSession, useWorkspaceOwnerId } from "@/hooks/useOrbitSession";

export const streamKnowledgeKeys = {
  all: ["stream_knowledge"] as const,
  detail: (streamId?: string) => ["stream_knowledge", streamId ?? "missing"] as const,
};

export function useStreamKnowledge(streamId?: string) {
  return useQuery({
    queryKey: streamKnowledgeKeys.detail(streamId),
    queryFn: () => fetchStreamKnowledgeBundle(streamId!),
    enabled: Boolean(streamId),
  });
}

function useKnowledgeActor() {
  const { user } = useAuth();
  const orbit = useOrbitSession();
  const { ownerId, isLoading } = useWorkspaceOwnerId();
  const role = orbit.data?.role ?? "owner";
  const canAdminKnowledge = Boolean(orbit.data?.isWorkspaceOwner || role === "owner" || role === "admin");
  const actor: AuditActor = {
    actorUserId: user?.id ?? null,
    actorName: orbit.data?.displayName ?? user?.email ?? "TripzOS user",
    actorRole: role,
    actorSource: "pwa",
  };
  return { user, ownerId: ownerId ?? user?.id ?? null, canAdminKnowledge, isLoading, actor };
}

export function useInitializeStreamKnowledge(stream: Stream) {
  const qc = useQueryClient();
  const { user, ownerId, canAdminKnowledge, actor } = useKnowledgeActor();
  return useMutation({
    mutationFn: () => {
      if (!user || !ownerId) throw new Error("You must be signed in.");
      if (!canAdminKnowledge) throw new Error("Only workspace admins can initialize stream knowledge.");
      return initializeStreamKnowledge(ownerId, stream, user.id, actor);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: streamKnowledgeKeys.all });
      qc.invalidateQueries({ queryKey: streamKnowledgeKeys.detail(stream.id) });
    },
  });
}

export function useSaveStreamKnowledge(stream: Stream) {
  const qc = useQueryClient();
  const { user, ownerId, canAdminKnowledge, actor } = useKnowledgeActor();
  return useMutation({
    mutationFn: ({ bodyMd, summary }: { bodyMd: string; summary?: string }) => {
      if (!user || !ownerId) throw new Error("You must be signed in.");
      if (!canAdminKnowledge) throw new Error("Only workspace admins can edit stream knowledge.");
      return saveStreamKnowledge(ownerId, stream, bodyMd, summary, user.id, actor);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: streamKnowledgeKeys.all });
      qc.invalidateQueries({ queryKey: streamKnowledgeKeys.detail(stream.id) });
    },
  });
}

export function useProposeStreamKnowledgeUpdate(streamId: string) {
  const qc = useQueryClient();
  const { user, ownerId, canAdminKnowledge, actor } = useKnowledgeActor();
  return useMutation({
    mutationFn: ({ patchMd, reason }: { patchMd: string; reason: string }) => {
      if (!user || !ownerId) throw new Error("You must be signed in.");
      if (!canAdminKnowledge) throw new Error("Only workspace admins can suggest stream knowledge updates from the app.");
      return proposeStreamKnowledgeUpdate(ownerId, streamId, patchMd, reason, user.id, "pwa", actor);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: streamKnowledgeKeys.all });
      qc.invalidateQueries({ queryKey: streamKnowledgeKeys.detail(streamId) });
    },
  });
}

export function useDecideStreamKnowledgeUpdate(streamId: string) {
  const qc = useQueryClient();
  const { user, ownerId, canAdminKnowledge, actor } = useKnowledgeActor();
  return useMutation({
    mutationFn: ({ updateId, decision }: { updateId: string; decision: "approved" | "rejected" }) => {
      if (!user || !ownerId) throw new Error("You must be signed in.");
      if (!canAdminKnowledge) throw new Error("Only workspace admins can approve stream knowledge updates.");
      return decideStreamKnowledgeUpdate(ownerId, updateId, decision, user.id, actor);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: streamKnowledgeKeys.all });
      qc.invalidateQueries({ queryKey: streamKnowledgeKeys.detail(streamId) });
    },
  });
}
