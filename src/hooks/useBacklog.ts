import { useTasks } from "@/hooks/useTasks";

/** Backlog = tasks with no due date that aren't done. */
export function useBacklog() {
  return useTasks({ backlog: true });
}
