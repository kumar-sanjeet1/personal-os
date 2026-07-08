import { useTasks } from "@/hooks/useTasks";

/** Backlog = tasks with no due date that are not completed/skipped. */
export function useBacklog() {
  return useTasks({ backlog: true });
}
