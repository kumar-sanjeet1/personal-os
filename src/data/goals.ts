import { supabase } from "@/lib/supabase";
import type { Goal, GoalEvent } from "@/types/domain";
import { dbGoalToUi, type GoalRowJoined } from "@/data/mapper";
import { DEMO, demoFetchGoals } from "@/data/demo";
import type { GoalCapturePayload } from "@/types/forms";
import type { Database } from "@/types/database";

const GOAL_SELECT = `*, area:areas ( id, name, kind )` as const;

export async function fetchGoals(filter?: { streamId?: string; projectId?: string; ownerId?: string | null }): Promise<Goal[]> {
  if (DEMO) return demoFetchGoals();
  // The rollup view is additive. Fall back to legacy rows until the migration is deployed.
  let q = (supabase as any).from("goals_with_rollup").select(GOAL_SELECT).order("target_date", { ascending: true, nullsFirst: false });
  if (filter?.streamId) q = q.eq("stream_id", filter.streamId);
  if (filter?.projectId) q = q.eq("project_id", filter.projectId);
  if (filter?.ownerId) q = q.eq("owner_id", filter.ownerId);
  const rollupResult = await q;
  if (!rollupResult.error) return (rollupResult.data as GoalRowJoined[]).map(dbGoalToUi);

  let legacy = supabase.from("goals").select(GOAL_SELECT).order("target_date", { ascending: true, nullsFirst: false });
  if (filter?.streamId) legacy = legacy.eq("stream_id", filter.streamId);
  if (filter?.projectId) legacy = legacy.eq("project_id", filter.projectId);
  if (filter?.ownerId) legacy = legacy.eq("owner_id", filter.ownerId);
  const { data, error } = await legacy;
  if (error) throw new Error(`Failed to load goals: ${error.message}`);
  return (data as GoalRowJoined[]).map(dbGoalToUi);
}

export async function fetchGoalEvents(goalId: string): Promise<GoalEvent[]> {
  if (DEMO) return [];
  const { data, error } = await supabase
    .from("goal_events")
    .select("*")
    .eq("goal_id", goalId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Failed to load goal timeline: ${error.message}`);
  return data.map((event) => ({
    id: event.id,
    goalId: event.goal_id,
    entityPublicId: event.entity_public_id,
    eventType: event.event_type,
    note: event.note,
    actorUserId: event.actor_user_id,
    actorAgentKey: event.actor_agent_key,
    actorName: event.actor_name,
    actorRole: event.actor_role,
    actorSource: event.actor_source,
    source: event.source,
    createdAt: event.created_at,
  }));
}

async function resolveGoalAreaId(ownerId: string, payload: GoalCapturePayload): Promise<string> {
  if (payload.streamId) {
    const { data, error } = await supabase
      .from("streams")
      .select("area_id")
      .eq("id", payload.streamId)
      .eq("owner_id", ownerId)
      .maybeSingle();
    if (error) throw new Error(`Failed to resolve goal stream: ${error.message}`);
    if (data?.area_id) return data.area_id;
  }

  const kind = payload.area === "Work" ? "work" : "personal";
  const { data, error } = await supabase
    .from("areas")
    .select("id")
    .eq("owner_id", ownerId)
    .eq("kind", kind)
    .maybeSingle();
  if (error) throw new Error(`Failed to resolve goal area: ${error.message}`);
  if (data?.id) return data.id;

  const { data: created, error: createError } = await supabase
    .from("areas")
    .insert({ owner_id: ownerId, name: payload.area, kind })
    .select("id")
    .single();
  if (createError) throw new Error(`Failed to create goal area: ${createError.message}`);
  return created.id;
}

export async function createGoal(ownerId: string, payload: GoalCapturePayload): Promise<Goal> {
  if (DEMO) {
    const goal: Goal = {
      id: `demo-goal-${Date.now()}`,
      publicId: `GL-${Date.now()}`,
      title: payload.title.trim(),
      area: payload.area,
      metric: payload.metric ?? null,
      currentValue: payload.currentValue ?? 0,
      targetValue: payload.targetValue ?? null,
      targetDate: payload.targetDate ?? null,
      tags: payload.tags ?? [],
      progress: 0,
      status: "active",
      progressMode: payload.targetValue == null ? "task" : "metric",
      completedAt: null,
      completedByUserId: null,
      rollup: { included: 0, completed: 0, blocked: 0, skipped: 0, excluded: 0, health: "empty" },
      streamId: payload.streamId ?? null,
      projectId: payload.projectId ?? null,
    };
    return goal;
  }

  const areaId = await resolveGoalAreaId(ownerId, payload);
  const { data, error } = await supabase
    .from("goals")
    .insert({
      owner_id: ownerId,
      area_id: areaId,
      title: payload.title.trim(),
      metric: payload.metric ?? null,
      current_value: payload.currentValue ?? 0,
      target_value: payload.targetValue ?? null,
      target_date: payload.targetDate ?? null,
      tags: payload.tags ?? [],
      stream_id: payload.streamId ?? null,
      project_id: payload.projectId ?? null,
      progress_mode: payload.targetValue == null ? "task" : "metric",
    })
    .select(GOAL_SELECT)
    .single();
  if (error) throw new Error(`Failed to create goal: ${error.message}`);
  return dbGoalToUi(data as GoalRowJoined);
}

export type GoalUpdatePayload = {
  title?: string | null;
  metric?: string | null;
  currentValue?: number | null;
  targetValue?: number | null;
  targetDate?: string | null;
  tags?: string[];
  progressMode?: "metric" | "task";
};

export async function updateGoal(goalId: string, payload: GoalUpdatePayload): Promise<Goal> {
  if (DEMO) {
    const [goal] = await demoFetchGoals();
    if (!goal) throw new Error("Failed to update goal: goal not found.");
    return { ...goal, ...payload, title: payload.title ?? goal.title };
  }

  const patch: Database["public"]["Tables"]["goals"]["Update"] = {
    updated_at: new Date().toISOString(),
  };
  if (payload.title !== undefined && payload.title !== null) patch.title = payload.title.trim();
  if (payload.metric !== undefined) patch.metric = payload.metric;
  if (payload.currentValue !== undefined && payload.currentValue !== null) patch.current_value = payload.currentValue;
  if (payload.targetValue !== undefined) patch.target_value = payload.targetValue;
  if (payload.targetDate !== undefined) patch.target_date = payload.targetDate;
  if (payload.tags !== undefined) patch.tags = payload.tags;
  if (payload.progressMode !== undefined) patch.progress_mode = payload.progressMode;

  const { data, error } = await supabase
    .from("goals")
    .update(patch)
    .eq("id", goalId)
    .select(GOAL_SELECT)
    .maybeSingle();
  if (error) throw new Error(`Failed to update goal: ${error.message}`);
  if (!data) throw new Error("Failed to update goal: goal not found or no longer accessible.");
  return dbGoalToUi(data as GoalRowJoined);
}

export async function setGoalLifecycle(
  ownerId: string,
  actor: { userId: string; name: string; role: string },
  goalId: string,
  status: "active" | "completed",
): Promise<Goal> {
  if (DEMO) {
    const [goal] = await demoFetchGoals();
    if (!goal) throw new Error("Goal not found.");
    return { ...goal, status, completedAt: status === "completed" ? new Date().toISOString() : null };
  }
  const completedAt = status === "completed" ? new Date().toISOString() : null;
  const { data, error } = await supabase
    .from("goals")
    .update({
      status,
      completed_at: completedAt,
      completed_by_user_id: status === "completed" ? actor.userId : null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", goalId)
    .eq("owner_id", ownerId)
    .select(GOAL_SELECT)
    .single();
  if (error) throw new Error(`Failed to ${status === "completed" ? "complete" : "reopen"} goal: ${error.message}`);

  const eventResult = await (supabase as any).from("goal_events").insert({
    owner_id: ownerId,
    goal_id: goalId,
    event_type: status === "completed" ? "completed" : "reopened",
    after_value: { status },
    actor_user_id: actor.userId,
    actor_name: actor.name,
    actor_role: actor.role,
    source: "pwa",
  });
  if (eventResult.error) throw new Error(`Goal changed, but history failed to save: ${eventResult.error.message}`);
  return dbGoalToUi(data as GoalRowJoined);
}

export async function deleteGoal(goalId: string): Promise<{ id: string }> {
  if (DEMO) return { id: goalId };

  const now = new Date().toISOString();
  const [{ error: taskError }, { error: milestoneError }] = await Promise.all([
    supabase.from("tasks").update({ goal_id: null, updated_at: now }).eq("goal_id", goalId),
    supabase.from("milestones").update({ goal_id: null, updated_at: now }).eq("goal_id", goalId),
  ]);
  if (taskError) throw new Error(`Failed to unlink goal tasks: ${taskError.message}`);
  if (milestoneError) throw new Error(`Failed to unlink goal milestones: ${milestoneError.message}`);

  const { error } = await supabase.from("goals").delete().eq("id", goalId);
  if (error) throw new Error(`Failed to delete goal: ${error.message}`);
  return { id: goalId };
}
