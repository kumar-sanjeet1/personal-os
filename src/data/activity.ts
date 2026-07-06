import { supabase } from "@/lib/supabase";
import type { ProjectActivityItem } from "@/types/domain";
import { DEMO } from "@/data/demo";

export async function fetchProjectActivity(projectId: string, limit = 20): Promise<ProjectActivityItem[]> {
  if (DEMO) return [];
  const { data, error } = await supabase
    .from("task_events")
    .select("id, task_id, event_type, note, created_at, actor_user_id, actor_agent_key, actor_name, actor_role, actor_source, source, task:tasks!inner ( title, project_id )")
    .eq("task.project_id", projectId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`Failed to load activity: ${error.message}`);
  return (data ?? []).map((r: any) => ({
    id: r.id,
    taskId: r.task_id,
    taskTitle: r.task?.title ?? "",
    eventType: r.event_type,
    note: r.note,
    createdAt: r.created_at,
    actorUserId: r.actor_user_id,
    actorAgentKey: r.actor_agent_key,
    actorName: r.actor_name,
    actorRole: r.actor_role,
    actorSource: r.actor_source ?? r.source,
  }));
}

export async function fetchStreamActivity(streamId: string, limit = 12): Promise<ProjectActivityItem[]> {
  if (DEMO) return [];
  const { data, error } = await supabase
    .from("task_events")
    .select("id, task_id, event_type, note, created_at, actor_user_id, actor_agent_key, actor_name, actor_role, actor_source, source, task:tasks!inner ( title, stream_id )")
    .eq("task.stream_id", streamId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`Failed to load stream activity: ${error.message}`);
  return (data ?? []).map((r: any) => ({
    id: r.id,
    taskId: r.task_id,
    taskTitle: r.task?.title ?? "",
    eventType: r.event_type,
    note: r.note,
    createdAt: r.created_at,
    actorUserId: r.actor_user_id,
    actorAgentKey: r.actor_agent_key,
    actorName: r.actor_name,
    actorRole: r.actor_role,
    actorSource: r.actor_source ?? r.source,
  }));
}
