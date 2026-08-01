import type { Task } from "@/types/domain";

export function normalizeName(value: string | null | undefined): string {
  return (value ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

export function isOwnerLike(role: string | null | undefined, isWorkspaceOwner?: boolean): boolean {
  const normalized = normalizeName(role);
  return Boolean(isWorkspaceOwner) || normalized === "owner" || normalized === "admin" || normalized === "manager";
}

export function isTaskAssignedToName(task: Task, displayName: string): boolean {
  const owner = normalizeName(task.owner);
  const actor = normalizeName(displayName);
  if (!owner || !actor) return false;
  return owner === actor || owner.includes(actor) || actor.includes(owner);
}

export function visibleTasksForActor<T extends Task>(
  tasks: T[],
  actor: { displayName: string; role?: string | null; isWorkspaceOwner?: boolean; taskScope?: "assigned" | "all" },
): T[] {
  if (actor.taskScope === "all" || isOwnerLike(actor.role, actor.isWorkspaceOwner)) return tasks;
  return tasks.filter((task) => isTaskAssignedToName(task, actor.displayName));
}
