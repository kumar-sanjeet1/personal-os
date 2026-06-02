import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";

import { supabase } from "@/lib/supabase";
import { taskKeys } from "@/hooks/useTasks";
import { DEMO } from "@/data/demo";

/**
 * Subscribe to Supabase Realtime on the tasks table and invalidate task queries on
 * any change. Replaces the old 10-second polling loop. Mount once (in AppShell).
 * Requires Realtime enabled for `tasks` in the Supabase dashboard.
 */
export function useTasksRealtime() {
  const qc = useQueryClient();
  useEffect(() => {
    if (DEMO) return;
    const channel = supabase
      .channel("tasks-realtime")
      .on("postgres_changes", { event: "*", schema: "public", table: "tasks" }, () => {
        qc.invalidateQueries({ queryKey: taskKeys.all });
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [qc]);
}
