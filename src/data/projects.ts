import { supabase } from "@/lib/supabase";
import type { Project } from "@/types/domain";
import { dbProjectToUi } from "@/data/mapper";
import { DEMO, demoFetchProjects } from "@/data/demo";

export async function fetchProjects(streamId?: string): Promise<Project[]> {
  if (DEMO) return demoFetchProjects(streamId);
  let q = supabase.from("projects").select("*").order("name");
  if (streamId) q = q.eq("stream_id", streamId);
  const { data, error } = await q;
  if (error) throw new Error(`Failed to load projects: ${error.message}`);
  return data.map(dbProjectToUi);
}
