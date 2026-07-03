import { supabase } from "@/lib/supabase";
import type { AuditActor, GoalPlan, GoalPlanRevision } from "@/types/domain";
import { dbGoalPlanToUi, dbGoalPlanRevisionToUi } from "@/data/mapper";
import type { GoalPlanRow, GoalPlanRevisionRow, SourceChannel } from "@/types/database";
import { DEMO } from "@/data/demo";
import { eventActorInsert } from "@/lib/actor";

export async function fetchGoalPlan(goalId: string): Promise<GoalPlan | null> {
  if (DEMO) return null;
  const { data, error } = await supabase
    .from("goal_plans")
    .select("*")
    .eq("goal_id", goalId)
    .maybeSingle();
  if (error) throw new Error(`Failed to load goal plan: ${error.message}`);
  return data ? dbGoalPlanToUi(data as GoalPlanRow) : null;
}

export async function fetchGoalPlanRevisions(goalId: string): Promise<GoalPlanRevision[]> {
  if (DEMO) return [];
  const { data, error } = await supabase
    .from("goal_plan_revisions")
    .select("*")
    .eq("goal_id", goalId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Failed to load goal plan revisions: ${error.message}`);
  return (data as GoalPlanRevisionRow[]).map(dbGoalPlanRevisionToUi);
}

export async function upsertGoalPlan(
  ownerId: string,
  goalId: string,
  contentMd: string,
  note?: string | null,
  source: SourceChannel = "pwa",
  actor?: AuditActor | null,
): Promise<GoalPlan> {
  if (DEMO) {
    const now = new Date().toISOString();
    return {
      id: `demo-gp-${goalId}`,
      goalId,
      contentMd,
      createdAt: now,
      updatedAt: now,
    };
  }

  const { data, error } = await supabase
    .from("goal_plans")
    .upsert(
      {
        owner_id: ownerId,
        goal_id: goalId,
        content_md: contentMd,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "goal_id" },
    )
    .select()
    .single();
  if (error) throw new Error(`Failed to upsert goal plan: ${error.message}`);

  const plan = dbGoalPlanToUi(data as GoalPlanRow);

  // Insert revision row — best-effort (non-fatal, like task_events).
  try {
    const { error: revErr } = await supabase.from("goal_plan_revisions").insert({
      owner_id: ownerId,
      goal_plan_id: plan.id,
      goal_id: goalId,
      content_md: contentMd,
      note: note ?? null,
      source,
      ...eventActorInsert(actor, source),
    });
    if (revErr) throw new Error(revErr.message);
  } catch (err) {
    console.error("goal_plan_revisions append failed (non-fatal):", err);
  }

  return plan;
}
