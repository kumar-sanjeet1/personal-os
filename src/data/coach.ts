import { supabase } from "@/lib/supabase";
import { DEMO } from "@/data/demo";
import { createTask, fetchTasks } from "@/data/tasks";
import { fetchGoals } from "@/data/goals";
import { fetchPeople } from "@/data/people";
import { fetchProposals } from "@/data/brain-proposals";
import { fetchProjects } from "@/data/projects";
import { dbCoachNotificationToUi } from "@/data/mapper";
import type { CoachNotification } from "@/types/domain";
import type { CoachNotificationInsert, Json } from "@/types/database";

export type CoachRunResult = {
  createdNotifications: number;
  createdTasks: number;
  skippedDuplicates: number;
};

type CoachDraft = Omit<CoachNotificationInsert, "owner_id">;

const ACTIVE_TASK_STATUSES = new Set(["todo", "progress", "review", "blocked"]);
const HOUR_MS = 60 * 60 * 1000;

function startOfToday(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

function endOfToday(): Date {
  const d = startOfToday();
  d.setDate(d.getDate() + 1);
  return d;
}

function nextWeeklyReviewDueAt(): string {
  const d = new Date();
  const day = d.getDay();
  const daysUntilSunday = (7 - day) % 7;
  d.setDate(d.getDate() + daysUntilSunday);
  d.setHours(18, 0, 0, 0);
  return d.toISOString();
}

function weekKey(date = new Date()): string {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((d.getTime() - yearStart.getTime()) / (24 * HOUR_MS) + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

function isActiveStatus(status: string): boolean {
  return ACTIVE_TASK_STATUSES.has(status);
}

function jsonMeta(meta: Record<string, unknown>): Json {
  return meta as Json;
}

function daysUntil(date: string | null): number | null {
  if (!date) return null;
  const target = new Date(date).getTime();
  if (Number.isNaN(target)) return null;
  return Math.ceil((target - Date.now()) / (24 * HOUR_MS));
}

async function existingFingerprints(ownerId: string, fingerprints: string[]): Promise<Set<string>> {
  if (fingerprints.length === 0) return new Set();
  const { data, error } = await supabase
    .from("coach_notifications")
    .select("fingerprint,status")
    .eq("owner_id", ownerId)
    .in("fingerprint", fingerprints);
  if (error) throw new Error(`Failed to load coach fingerprints: ${error.message}`);
  return new Set((data ?? []).map((row) => row.fingerprint));
}

async function insertNewNotifications(ownerId: string, drafts: CoachDraft[]): Promise<{ created: number; skipped: number }> {
  if (DEMO || drafts.length === 0) return { created: 0, skipped: drafts.length };
  const seen = new Set<string>();
  const unique = drafts.filter((draft) => {
    if (seen.has(draft.fingerprint)) return false;
    seen.add(draft.fingerprint);
    return true;
  });
  const existing = await existingFingerprints(ownerId, unique.map((draft) => draft.fingerprint));
  const missing = unique.filter((draft) => !existing.has(draft.fingerprint));
  if (missing.length === 0) return { created: 0, skipped: unique.length };

  const { error } = await supabase.from("coach_notifications").insert(
    missing.map((draft) => ({
      ...draft,
      owner_id: ownerId,
      metadata: draft.metadata ?? {},
      status: draft.status ?? "unread",
    })),
  );
  if (error) throw new Error(`Failed to create coach notifications: ${error.message}`);
  return { created: missing.length, skipped: unique.length - missing.length };
}

export async function fetchCoachNotifications(
  opts: { status?: "unread" | "read" | "dismissed" | "active"; limit?: number } = {},
): Promise<CoachNotification[]> {
  if (DEMO) return [];
  let q = supabase
    .from("coach_notifications")
    .select("*")
    .order("created_at", { ascending: false });

  if (opts.status === "active" || !opts.status) q = q.neq("status", "dismissed");
  else q = q.eq("status", opts.status);
  if (opts.limit) q = q.limit(opts.limit);

  const { data, error } = await q;
  if (error) throw new Error(`Failed to load coach notifications: ${error.message}`);
  return (data ?? []).map(dbCoachNotificationToUi);
}

export async function updateCoachNotificationStatus(
  id: string,
  status: "read" | "dismissed",
): Promise<void> {
  if (DEMO) return;
  const { error } = await supabase
    .from("coach_notifications")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw new Error(`Failed to update coach notification: ${error.message}`);
}

export async function runOrbitCoach(ownerId: string, workspaceOwnerId = ownerId): Promise<CoachRunResult> {
  if (DEMO) return { createdNotifications: 0, createdTasks: 0, skippedDuplicates: 0 };

  const [tasks, goals, people, proposals, projects] = await Promise.all([
    fetchTasks(),
    fetchGoals(),
    fetchPeople(),
    fetchProposals({ status: "pending", limit: 20 }),
    fetchProjects(),
  ]);

  const now = new Date();
  const todayEnd = endOfToday();
  const drafts: CoachDraft[] = [];
  let createdTasks = 0;

  const activeTasksByProject = new Map<string, number>();
  for (const task of tasks) {
    if (task.projectId && isActiveStatus(task.status)) {
      activeTasksByProject.set(task.projectId, (activeTasksByProject.get(task.projectId) ?? 0) + 1);
    }
  }

  const { data: recentEvents, error: eventError } = await supabase
    .from("task_events")
    .select("task_id,event_type,created_at,task:tasks!inner ( id, title, project_id, stream_id, owner_id )")
    .eq("task.owner_id", workspaceOwnerId)
    .order("created_at", { ascending: false })
    .limit(300);
  if (eventError) throw new Error(`Failed to load Coach activity: ${eventError.message}`);

  const lastProjectEvent = new Map<string, string>();
  const rescheduleCounts = new Map<string, number>();
  for (const event of recentEvents ?? []) {
    const row = event as any;
    const task = row.task;
    if (task?.project_id && !lastProjectEvent.has(task.project_id)) {
      lastProjectEvent.set(task.project_id, row.created_at);
    }
    if (row.event_type === "rescheduled" || row.event_type === "proposal_applied") {
      const taskId = row.task_id;
      rescheduleCounts.set(taskId, (rescheduleCounts.get(taskId) ?? 0) + 1);
    }
  }

  for (const task of tasks) {
    if (!isActiveStatus(task.status) || !task.dueAt) continue;
    const due = new Date(task.dueAt);
    if (Number.isNaN(due.getTime())) continue;
    const minutesUntil = Math.round((due.getTime() - now.getTime()) / 60_000);
    if (minutesUntil >= 0 && minutesUntil <= 120) {
      drafts.push({
        kind: "task_due_soon",
        title: `${task.title} is due soon`,
        body: minutesUntil <= 15 ? "This needs attention in the next few minutes." : `Due in about ${minutesUntil} minutes.`,
        severity: minutesUntil <= 15 || task.priority === "High" ? "urgent" : "warning",
        area: task.area.toLowerCase(),
        entity_type: "task",
        entity_id: task.id,
        action_url: task.area === "Work" && task.streamId ? `/work/${task.streamId}` : task.area === "Personal" ? "/personal" : "/",
        fingerprint: `task-due-soon:${task.id}:${task.dueAt}`,
        due_at: task.dueAt,
        metadata: jsonMeta({ taskId: task.id, priority: task.priority }),
      });
    }
    if (due.getTime() < startOfToday().getTime()) {
      drafts.push({
        kind: "task_overdue",
        title: `${task.title} is overdue`,
        body: task.priority === "High" ? "High-priority overdue work should be rescheduled, reduced, or cleared." : "Decide whether to reschedule, shrink, or skip this.",
        severity: task.priority === "High" ? "urgent" : "warning",
        area: task.area.toLowerCase(),
        entity_type: "task",
        entity_id: task.id,
        action_url: task.area === "Personal" ? "/personal" : task.streamId ? `/work/${task.streamId}` : "/",
        fingerprint: `task-overdue:${task.id}:${task.dueAt}`,
        due_at: task.dueAt,
        metadata: jsonMeta({ taskId: task.id, priority: task.priority }),
      });
    }
  }

  for (const project of projects) {
    if (!project.streamId || (activeTasksByProject.get(project.id) ?? 0) === 0) continue;
    const lastEvent = lastProjectEvent.get(project.id);
    const ageDays = lastEvent ? Math.floor((Date.now() - new Date(lastEvent).getTime()) / (24 * HOUR_MS)) : 999;
    if (ageDays >= 7) {
      drafts.push({
        kind: "project_stale",
        title: `${project.name} has no recent progress`,
        body: ageDays === 999 ? "There are active tasks, but no recorded task activity." : `No task activity for ${ageDays} days.`,
        severity: project.health === "blocked" || project.health === "at_risk" ? "urgent" : "warning",
        area: "work",
        entity_type: "project",
        entity_id: project.id,
        action_url: `/work/${project.streamId}/${project.id}`,
        fingerprint: `project-stale:${project.id}:${weekKey()}`,
        metadata: jsonMeta({ projectId: project.id, ageDays }),
      });
    }
  }

  for (const task of tasks) {
    const reschedules = rescheduleCounts.get(task.id) ?? 0;
    if (reschedules < 2 || !isActiveStatus(task.status)) continue;
    drafts.push({
      kind: "task_repeated_reschedule",
      title: `${task.title} keeps moving`,
      body: "This task has been rescheduled multiple times. Shrink it, clarify the blocker, or move it out of the active plan.",
      severity: task.priority === "High" ? "urgent" : "warning",
      area: task.area.toLowerCase(),
      entity_type: "task",
      entity_id: task.id,
      action_url: task.area === "Work" && task.streamId ? `/work/${task.streamId}` : "/personal",
      fingerprint: `task-repeated-reschedule:${task.id}:${weekKey()}`,
      metadata: jsonMeta({ taskId: task.id, reschedules }),
    });
  }

  for (const person of people) {
    if (!person.followUpAt) continue;
    const followUp = new Date(person.followUpAt);
    if (Number.isNaN(followUp.getTime()) || followUp.getTime() > todayEnd.getTime()) continue;
    drafts.push({
      kind: "person_follow_up",
      title: `Follow up with ${person.name}`,
      body: person.role ? `${person.role} follow-up is due.` : "Delegated or relationship follow-up is due.",
      severity: followUp.getTime() < startOfToday().getTime() ? "warning" : "info",
      area: "work",
      entity_type: "person",
      entity_id: person.id,
      action_url: "/people",
      fingerprint: `person-follow-up:${person.id}:${person.followUpAt}`,
      due_at: person.followUpAt,
      metadata: jsonMeta({ personId: person.id }),
    });
  }

  if (proposals.length > 0) {
    drafts.push({
      kind: "proposal_waiting",
      title: `${proposals.length} Brain proposal${proposals.length === 1 ? "" : "s"} waiting`,
      body: "Review pending suggestions so planning changes do not sit half-finished.",
      severity: "info",
      area: "brain",
      entity_type: "brain_proposals",
      action_url: "/brain",
      fingerprint: `pending-proposals:${weekKey()}:${proposals.map((p) => p.id).sort().join(",")}`,
      metadata: jsonMeta({ proposalIds: proposals.map((p) => p.id) }),
    });
  }

  const activeTasksByGoal = new Map<string, number>();
  for (const task of tasks) {
    if (task.goalId && isActiveStatus(task.status)) {
      activeTasksByGoal.set(task.goalId, (activeTasksByGoal.get(task.goalId) ?? 0) + 1);
    }
  }

  for (const goal of goals) {
    const remainingDays = daysUntil(goal.targetDate);
    if (remainingDays != null && remainingDays >= 0 && remainingDays <= 14 && goal.progress < 50) {
      drafts.push({
        kind: "goal_drift",
        title: `${goal.title} is drifting`,
        body: `Target is in ${remainingDays} day${remainingDays === 1 ? "" : "s"}, but progress is only ${goal.progress}%.`,
        severity: remainingDays <= 7 ? "urgent" : "warning",
        area: String(goal.area).toLowerCase(),
        entity_type: "goal",
        entity_id: goal.id,
        action_url: `/goals/${goal.id}`,
        fingerprint: `goal-drift:${goal.id}:${weekKey()}`,
        metadata: jsonMeta({ goalId: goal.id, progress: goal.progress, remainingDays }),
      });
    }

    if (goal.progress >= 100) continue;
    const hasActiveTask = (activeTasksByGoal.get(goal.id) ?? 0) > 0;
    if (!hasActiveTask) {
      drafts.push({
        kind: "goal_needs_next_action",
        title: `${goal.title} needs a next action`,
        body: "Orbit Coach can keep goals alive by creating one concrete weekly check-in task.",
        severity: "warning",
        area: String(goal.area).toLowerCase(),
        entity_type: "goal",
        entity_id: goal.id,
        action_url: `/goals/${goal.id}`,
        fingerprint: `goal-needs-task:${goal.id}:${weekKey()}`,
        metadata: jsonMeta({ goalId: goal.id, progress: goal.progress }),
      });

      const checkInTag = `coach:goal-checkin:${goal.id}:${weekKey()}`;
      const alreadyHasCheckIn = tasks.some((task) => task.goalId === goal.id && task.tag === checkInTag);
      if (!alreadyHasCheckIn) {
        await createTask(workspaceOwnerId, {
          title: `Log progress for ${goal.title}`,
          description: "Auto-created by Orbit Coach so this goal has one concrete weekly progress checkpoint.",
          area: String(goal.area) === "Work" ? "Work" : "Personal",
          streamId: goal.streamId,
          projectId: goal.projectId,
          goalId: goal.id,
          priority: "Low",
          due: "today",
          dueAt: nextWeeklyReviewDueAt(),
          effortMinutes: 15,
          tags: [checkInTag, "coach"],
        });
        createdTasks += 1;
      }
    }
  }

  const inserted = await insertNewNotifications(ownerId, drafts);
  return {
    createdNotifications: inserted.created,
    createdTasks,
    skippedDuplicates: inserted.skipped,
  };
}
