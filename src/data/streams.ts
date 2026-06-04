import { supabase } from "@/lib/supabase";
import type { Stream } from "@/types/domain";
import { dbStreamToUi, type StreamRowJoined } from "@/data/mapper";
import { DEMO, demoFetchStreams } from "@/data/demo";

const STREAM_SELECT = `*, area:areas ( id, name, kind )` as const;

export async function fetchStreams(filter?: { areaKind?: "work" | "personal" }): Promise<Stream[]> {
  if (DEMO) {
    const all = await demoFetchStreams();
    if (!filter?.areaKind) return all;
    return all.filter((s) => s.areaKind === filter.areaKind);
  }
  const { data, error } = await supabase.from("streams").select(STREAM_SELECT).order("name");
  if (error) throw new Error(`Failed to load streams: ${error.message}`);
  const streams = (data as StreamRowJoined[]).map(dbStreamToUi);
  if (!filter?.areaKind) return streams;
  return streams.filter((s) => s.areaKind === filter.areaKind);
}
