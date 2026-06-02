import { supabase } from "@/lib/supabase";
import type { Stream } from "@/types/domain";
import { dbStreamToUi } from "@/data/mapper";
import { DEMO, demoFetchStreams } from "@/data/demo";

export async function fetchStreams(): Promise<Stream[]> {
  if (DEMO) return demoFetchStreams();
  const { data, error } = await supabase.from("streams").select("*").order("name");
  if (error) throw new Error(`Failed to load streams: ${error.message}`);
  return data.map(dbStreamToUi);
}
