import { supabase } from "@/lib/supabase";
import type { Goal } from "@/types/domain";
import { dbGoalToUi, type GoalRowJoined } from "@/data/mapper";
import { DEMO, demoFetchGoals } from "@/data/demo";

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
