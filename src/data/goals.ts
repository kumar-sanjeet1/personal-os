import { supabase } from "@/lib/supabase";
import type { Goal } from "@/types/domain";
import { dbGoalToUi, type GoalRowJoined } from "@/data/mapper";
import { DEMO, demoFetchGoals } from "@/data/demo";
import type { GoalCapturePayload } from "@/types/forms";

const GOAL_SELECT = `*, area:areas ( id, name, kind )` as const;

export async function fetchGoals(filter?: { streamId?: string; projectId?: string }): Promise<Goal[]> {
  if (DEMO) return demoFetchGoals();
  let q = supabase.from("goals").select(GOAL_SELECT).order("target_date", { ascending: true, nullsFirst: false });
  if (filter?.streamId) q = q.eq("stream_id", filter.streamId);
  if (filter?.projectId) q = q.eq("project_id", filter.projectId);
  const { data, error } = await q;
  if (error) throw new Error(`Failed to load goals: ${error.message}`);
  return (data as GoalRowJoined[]).map(dbGoalToUi);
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
      title: payload.title.trim(),
      area: payload.area,
      metric: payload.metric ?? null,
      currentValue: payload.currentValue ?? 0,
      targetValue: payload.targetValue ?? null,
      targetDate: payload.targetDate ?? null,
      tags: payload.tags ?? [],
      progress: 0,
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
    })
    .select(GOAL_SELECT)
    .single();
  if (error) throw new Error(`Failed to create goal: ${error.message}`);
  return dbGoalToUi(data as GoalRowJoined);
}
