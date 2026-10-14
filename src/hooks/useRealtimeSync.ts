import { useEffect } from "react";
import { useQueryClient, type QueryKey } from "@tanstack/react-query";

import { supabase } from "@/lib/supabase";
import { DEMO } from "@/data/demo";

/**
 * Map each Supabase table to the React Query roots that must be invalidated when
 * it changes. Generalizes the old tasks-only subscription so the cache stays
 * fresh when the Brain server, MCP/OpenClaw agents, or another device mutate the
 * database. Cross-entity edges (a task affecting goal/project progress) are
 * included so derived views don't go stale.
 *
 * Requires Realtime enabled for these tables in the Supabase dashboard.
 */
const TABLE_KEYS: Record<string, QueryKey[]> = {
  tasks: [["tasks"], ["goals"], ["projects"]],
  task_events: [["tasks"]],
  goals: [["goals"]],
  goal_events: [["goals"], ["goal_events"]],
  team_members: [["orbit_session"], ["tasks"]],
  workspace_vocabulary: [["brain_context"]],
  projects: [["projects"]],
  milestones: [["projects"], ["goals"]],
  streams: [["streams"]],
  people: [["people"]],
  habits: [["habits"]],
  habit_logs: [["habits"], ["habit_logs"]],
  notes: [["notes"]],
  reviews: [["reviews"]],
  brain_proposals: [["brain_proposals"]],
  workspace_proposals: [["workspace_proposals"]],
  workspace_proposal_items: [["workspace_proposals"], ["tasks"]],
  workspace_comments: [["workspace_proposals"]],
  workspace_events: [["workspace_proposals"]],
  stream_knowledge: [["stream_knowledge"]],
  stream_knowledge_update_proposals: [["stream_knowledge"]],
  stream_knowledge_events: [["stream_knowledge"]],
  coach_notifications: [["coach_notifications"]],
};

/** Subscribe once (in AppShell) to push-sync every entity from Supabase. */
export function useRealtimeSync() {
  const qc = useQueryClient();
  useEffect(() => {
    if (DEMO) return;
    let channel = supabase.channel("orbit-realtime");
    for (const [table, keys] of Object.entries(TABLE_KEYS)) {
      channel = channel.on("postgres_changes", { event: "*", schema: "public", table }, () => {
        for (const queryKey of keys) qc.invalidateQueries({ queryKey });
      });
    }
    channel.subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [qc]);
}
