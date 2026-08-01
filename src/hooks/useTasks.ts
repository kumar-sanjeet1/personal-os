import { useMutation, useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";

import {
  fetchTasks,
  fetchTaskById,
  fetchTaskByReference,
  fetchTaskEvents,
  completeTask,
  blockTask,
  skipTask,
  startTask,
  requestTaskReview,
  approveTaskReview,
  sendBackTask,
  rescheduleTask,
  updateTaskFields,
  addTaskNote,
  createTask,
  type TaskFilters,
} from "@/data/tasks";
import type { CapturePayload } from "@/types/forms";
import type { AuditActor, Task, TaskStatus } from "@/types/domain";
import { useWorkspaceOwnerId } from "@/hooks/useOrbitSession";

export const taskKeys = {
  all: ["tasks"] as const,
  list: (filters?: TaskFilters) => ["tasks", "list", filters ?? {}] as const,
  detail: (id: string) => ["tasks", "detail", id] as const,
  events: (id: string) => ["tasks", "events", id] as const,
};

export function useTasks(filters: TaskFilters = {}) {
  const actor = useWorkspaceOwnerId();
  return useQuery({
    queryKey: [...taskKeys.list(filters), actor.ownerId, actor.currentUserId] as const,
    queryFn: () => fetchTasks(filters),
    enabled: !actor.isLoading && !!actor.ownerId,
  });
}

export function useTask(id: string | null | undefined) {
  const actor = useWorkspaceOwnerId();
  return useQuery({
    queryKey: [...taskKeys.detail(id ?? ""), actor.ownerId, actor.currentUserId] as const,
    queryFn: () => fetchTaskById(id as string),
    enabled: !!id && !actor.isLoading && !!actor.ownerId,
  });
}

export function useTaskByReference(reference: string | null | undefined) {
  const actor = useWorkspaceOwnerId();
  return useQuery({
    queryKey: [...taskKeys.detail(reference ?? ""), "reference", actor.ownerId, actor.currentUserId] as const,
    queryFn: () => fetchTaskByReference(reference as string, actor.ownerId),
    enabled: !!reference && !actor.isLoading && !!actor.ownerId,
  });
}

export function useTaskEvents(id: string | null | undefined) {
  return useQuery({
    queryKey: taskKeys.events(id ?? ""),
    queryFn: () => fetchTaskEvents(id as string),
    enabled: !!id,
  });
}

type ActionVars = { id: string; note?: string };
type StatusContext = { previous: Array<[QueryKey, Task[] | undefined]> };

function workspaceActor(session: ReturnType<typeof useWorkspaceOwnerId>, source: AuditActor["actorSource"] = "pwa"): AuditActor {
  return {
    actorUserId: session.currentUserId,
    actorName: session.displayName,
    actorRole: session.role,
    actorSource: source,
  };
}

/**
 * Status mutation with optimistic update: patch the task's status across every cached
 * task list (and its detail) immediately, roll back on error, then refetch on settle.
 */
function useTaskStatusMutation(
  fn: (id: string, note?: string, actor?: AuditActor) => Promise<unknown>,
  optimisticStatus: TaskStatus,
) {
  const qc = useQueryClient();
  const session = useWorkspaceOwnerId();
  return useMutation<unknown, Error, ActionVars, StatusContext>({
    mutationFn: ({ id, note }) => fn(id, note, workspaceActor(session)),
    onMutate: async ({ id }) => {
      await qc.cancelQueries({ queryKey: taskKeys.all });
      const previous = qc.getQueriesData<Task[]>({ queryKey: ["tasks", "list"] });
      qc.setQueriesData<Task[]>({ queryKey: ["tasks", "list"] }, (old) =>
        old?.map((t) => (t.id === id ? { ...t, status: optimisticStatus } : t)),
      );
      qc.setQueriesData<Task | null>({ queryKey: taskKeys.detail(id) }, (old) =>
        old ? { ...old, status: optimisticStatus } : old,
      );
      return { previous };
    },
    onError: (_err, _vars, ctx) => {
      ctx?.previous.forEach(([key, data]) => qc.setQueryData(key, data));
    },
    onSettled: (_data, _err, { id }) => {
      qc.invalidateQueries({ queryKey: taskKeys.all });
      qc.invalidateQueries({ queryKey: taskKeys.events(id) });
      // Status changes feed derived goal/project progress.
      qc.invalidateQueries({ queryKey: ["goals"] });
      qc.invalidateQueries({ queryKey: ["projects"] });
    },
  });
}

export const useCompleteTask = () => useTaskStatusMutation(completeTask, "done");
export const useBlockTask = () => useTaskStatusMutation(blockTask, "blocked");
export const useSkipTask = () => useTaskStatusMutation(skipTask, "skipped");
export const useStartTask = () => useTaskStatusMutation(startTask, "progress");

export function useRequestTaskReview() {
  const qc = useQueryClient();
  const session = useWorkspaceOwnerId();
  return useMutation({
    mutationFn: ({ id, action, note }: { id: string; action: "complete" | "skip"; note?: string }) =>
      requestTaskReview(id, action, note, workspaceActor(session)),
    onSuccess: (_data, { id }) => {
      qc.invalidateQueries({ queryKey: taskKeys.all });
      qc.invalidateQueries({ queryKey: taskKeys.events(id) });
    },
  });
}

export function useApproveTaskReview() {
  const qc = useQueryClient();
  const session = useWorkspaceOwnerId();
  return useMutation({
    mutationFn: ({ task, note }: { task: Pick<Task, "id" | "reviewRequestedAction" | "assigneeId" | "completedByAgentKey">; note?: string }) =>
      approveTaskReview(task, note, workspaceActor(session)),
    onSuccess: (_data, { task }) => {
      qc.invalidateQueries({ queryKey: taskKeys.all });
      qc.invalidateQueries({ queryKey: taskKeys.events(task.id) });
      qc.invalidateQueries({ queryKey: ["goals"] });
      qc.invalidateQueries({ queryKey: ["projects"] });
    },
  });
}

export function useSendBackTask() {
  const qc = useQueryClient();
  const session = useWorkspaceOwnerId();
  return useMutation({
    mutationFn: ({ id, note }: { id: string; note?: string }) => sendBackTask(id, note, workspaceActor(session)),
    onSuccess: (_data, { id }) => {
      qc.invalidateQueries({ queryKey: taskKeys.all });
      qc.invalidateQueries({ queryKey: taskKeys.events(id) });
    },
  });
}

export function useRescheduleTask() {
  const qc = useQueryClient();
  const session = useWorkspaceOwnerId();
  return useMutation({
    mutationFn: ({ id, dueAt, note }: { id: string; dueAt: string; note?: string }) =>
      rescheduleTask(id, dueAt, note, workspaceActor(session, "pwa_chat")),
    onSuccess: (_data, { id }) => {
      qc.invalidateQueries({ queryKey: taskKeys.all });
      qc.invalidateQueries({ queryKey: taskKeys.events(id) });
    },
  });
}

export function useUpdateTaskFields() {
  const qc = useQueryClient();
  const session = useWorkspaceOwnerId();
  return useMutation({
    mutationFn: ({
      id,
      changes,
      note,
    }: {
      id: string;
      changes: Parameters<typeof updateTaskFields>[1];
      note?: string;
    }) => updateTaskFields(id, changes, note, workspaceActor(session, "pwa_chat")),
    onSuccess: (_data, { id }) => {
      qc.invalidateQueries({ queryKey: taskKeys.all });
      qc.invalidateQueries({ queryKey: taskKeys.events(id) });
      qc.invalidateQueries({ queryKey: ["goals"] });
      qc.invalidateQueries({ queryKey: ["projects"] });
    },
  });
}

export function useAddTaskNote() {
  const qc = useQueryClient();
  const session = useWorkspaceOwnerId();
  return useMutation({
    mutationFn: ({ id, note }: { id: string; note: string }) => {
      const { ownerId } = session;
      if (!ownerId) throw new Error("You must be signed in to add a note.");
      return addTaskNote(id, ownerId, note, workspaceActor(session));
    },
    onSuccess: (_data, { id }) => qc.invalidateQueries({ queryKey: taskKeys.events(id) }),
  });
}

export function useCreateTask() {
  const qc = useQueryClient();
  const session = useWorkspaceOwnerId();
  return useMutation({
    mutationFn: (payload: CapturePayload) => {
      const { ownerId, canWrite } = session;
      if (!ownerId) throw new Error("You must be signed in to create a task.");
      if (!canWrite) throw new Error("You only have viewer access to this Orbit workspace.");
      return createTask(ownerId, payload, workspaceActor(session, "pwa_chat"));
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: taskKeys.all });
      qc.invalidateQueries({ queryKey: ["goals"] });
      qc.invalidateQueries({ queryKey: ["projects"] });
    },
  });
}
