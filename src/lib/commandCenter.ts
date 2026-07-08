import { isOverdue, isToday } from "@/lib/dateUtils";
import type { Goal, Project, Proposal, Task } from "@/types/domain";

export type TaskFilter = "active" | "due" | "blocked" | "done" | "all";

export type StreamStats = {
  active: number;
  dueToday: number;
  overdue: number;
  blocked: number;
  completedThisWeek: number;
};

export type ProjectTaskGroup = {
  project: Project;
  active: Task[];
  previous: Task[];
  activeCount: number;
  overdueCount: number;
  progress: number;
};

const ACTIVE_STATUSES = new Set(["todo", "progress", "review", "blocked"]);
const PREVIOUS_STATUSES = new Set(["done", "skipped"]);
const PRIORITY_WEIGHT: Record<Task["priority"], number> = { High: 35, Medium: 18, Low: 8 };
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export function isActiveTask(task: Task): boolean {
  return ACTIVE_STATUSES.has(task.status);
}

export function isPreviousTask(task: Task): boolean {
  return PREVIOUS_STATUSES.has(task.status);
}

function dueSoonScore(task: Task, now = new Date()): number {
  if (!task.dueAt) return 0;
  const due = new Date(task.dueAt);
  if (Number.isNaN(due.getTime())) return 0;
  const hours = (due.getTime() - now.getTime()) / 36e5;
  if (hours < 0) return 0;
  if (hours <= 2) return 25;
  if (hours <= 24) return 14;
  return 0;
}

export function taskUrgencyScore(task: Task, now = new Date()): number {
  if (!isActiveTask(task)) return -100;
  return (
    (task.status === "blocked" ? 80 : 0) +
    (isOverdue(task.dueAt) ? 70 : 0) +
    PRIORITY_WEIGHT[task.priority] +
    dueSoonScore(task, now)
  );
}

export function sortByUrgency(tasks: Task[]): Task[] {
  return [...tasks].sort((a, b) => {
    const score = taskUrgencyScore(b) - taskUrgencyScore(a);
    if (score !== 0) return score;
    const aDue = a.dueAt ? new Date(a.dueAt).getTime() : Number.MAX_SAFE_INTEGER;
    const bDue = b.dueAt ? new Date(b.dueAt).getTime() : Number.MAX_SAFE_INTEGER;
    return aDue - bDue;
  });
}

export function filterTasks(tasks: Task[], filter: TaskFilter): Task[] {
  if (filter === "active") return tasks.filter(isActiveTask);
  if (filter === "due") return tasks.filter((task) => isActiveTask(task) && (isToday(task.dueAt) || isOverdue(task.dueAt)));
  if (filter === "blocked") return tasks.filter((task) => task.status === "blocked");
  if (filter === "done") return tasks.filter(isPreviousTask);
  return tasks;
}

export function streamStats(tasks: Task[]): StreamStats {
  const weekStart = Date.now() - WEEK_MS;
  return {
    active: tasks.filter(isActiveTask).length,
    dueToday: tasks.filter((task) => isActiveTask(task) && isToday(task.dueAt)).length,
    overdue: tasks.filter((task) => isActiveTask(task) && isOverdue(task.dueAt)).length,
    blocked: tasks.filter((task) => task.status === "blocked").length,
    completedThisWeek: tasks.filter((task) => {
      if (task.status !== "done" || !task.dueAt) return false;
      const ts = new Date(task.dueAt).getTime();
      return !Number.isNaN(ts) && ts >= weekStart;
    }).length,
  };
}

export function projectProgress(projectId: string, goals: Goal[]): number {
  const projectGoals = goals.filter((goal) => goal.projectId === projectId);
  if (projectGoals.length === 0) return 0;
  return Math.round(projectGoals.reduce((sum, goal) => sum + goal.progress, 0) / projectGoals.length);
}

export function groupProjectTasks(tasks: Task[], projects: Project[], goals: Goal[], filter: TaskFilter): ProjectTaskGroup[] {
  return projects
    .map((project) => {
      const projectTasks = filterTasks(tasks.filter((task) => task.projectId === project.id), filter);
      const active = sortByUrgency(projectTasks.filter(isActiveTask));
      const previous = projectTasks.filter(isPreviousTask);
      return {
        project,
        active,
        previous,
        activeCount: active.length,
        overdueCount: active.filter((task) => isOverdue(task.dueAt)).length,
        progress: projectProgress(project.id, goals),
      };
    })
    .filter((group) => group.active.length > 0 || group.previous.length > 0);
}

export function nextFocusTask(tasks: Task[]): Task | null {
  return sortByUrgency(tasks.filter(isActiveTask))[0] ?? null;
}

export function commandQueue(tasks: Task[], limit = 3): Task[] {
  return sortByUrgency(tasks.filter(isActiveTask)).slice(0, limit);
}

export function goalsWithoutActiveTasks(goals: Goal[], tasks: Task[]): Goal[] {
  const activeGoalIds = new Set(tasks.filter(isActiveTask).map((task) => task.goalId).filter(Boolean));
  return goals.filter((goal) => goal.progress < 100 && !activeGoalIds.has(goal.id));
}

export function needsDecisionItems({
  tasks,
  goals,
  proposals,
}: {
  tasks: Task[];
  goals: Goal[];
  proposals: Proposal[];
}) {
  return [
    ...proposals.map((proposal) => ({
      id: `proposal:${proposal.id}`,
      title: proposal.title,
      detail: "Brain proposal waiting for approval",
      to: "/brain",
      severity: "info" as const,
    })),
    ...tasks
      .filter((task) => task.status === "skipped")
      .slice(0, 5)
      .map((task) => ({
        id: `skipped:${task.id}`,
        title: task.title,
        detail: "Skipped task needs a decision",
        to: task.area === "Work" && task.streamId ? `/work/${task.streamId}` : "/personal",
        severity: "warning" as const,
      })),
    ...goalsWithoutActiveTasks(goals, tasks)
      .slice(0, 5)
      .map((goal) => ({
        id: `goal:${goal.id}`,
        title: goal.title,
        detail: "Goal has no active next task",
        to: `/goals/${goal.id}`,
        severity: "warning" as const,
      })),
  ];
}
