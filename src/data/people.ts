import { supabase } from "@/lib/supabase";
import type { Person } from "@/types/domain";
import { dbPersonToUi } from "@/data/mapper";
import { DEMO, demoFetchPeople } from "@/data/demo";

export async function fetchPeople(): Promise<Person[]> {
  if (DEMO) return demoFetchPeople();
  const { data, error } = await supabase.from("people").select("*").order("name");
  if (error) throw new Error(`Failed to load people: ${error.message}`);
  return data.map(dbPersonToUi);
}
