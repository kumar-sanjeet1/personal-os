import { supabase } from "@/lib/supabase";
import type { Goal } from "@/types/domain";
import { dbGoalToUi, type GoalRowJoined } from "@/data/mapper";
import { DEMO, demoFetchGoals } from "@/data/demo";

const GOAL_SELECT = `*, area:areas ( id, name, kind )` as const;

export async function fetchGoals(): Promise<Goal[]> {
  if (DEMO) return demoFetchGoals();
  const { data, error } = await supabase
    .from("goals")
    .select(GOAL_SELECT)
    .order("target_date", { ascending: true, nullsFirst: false });
  if (error) throw new Error(`Failed to load goals: ${error.message}`);
  return (data as GoalRowJoined[]).map(dbGoalToUi);
}
