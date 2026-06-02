import { supabase } from "@/lib/supabase";
import type { Note } from "@/types/domain";
import { dbNoteToUi } from "@/data/mapper";
import { DEMO, demoFetchNotes } from "@/data/demo";

export async function fetchNotes(projectId?: string): Promise<Note[]> {
  if (DEMO) return demoFetchNotes(projectId);
  let q = supabase.from("notes").select("*").order("created_at", { ascending: false });
  if (projectId) q = q.eq("project_id", projectId);
  const { data, error } = await q;
  if (error) throw new Error(`Failed to load notes: ${error.message}`);
  return data.map(dbNoteToUi);
}
