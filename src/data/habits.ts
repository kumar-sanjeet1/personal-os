import { supabase } from "@/lib/supabase";
import type { Habit } from "@/types/domain";
import type { HabitLogRow } from "@/types/database";
import { dbHabitToUi } from "@/data/mapper";
import { DEMO, demoFetchHabits, demoFetchHabitLogs, demoLogHabit } from "@/data/demo";

export type HabitLogStatus = "done" | "skipped" | "missed";

export async function fetchHabits(): Promise<Habit[]> {
  if (DEMO) return demoFetchHabits();
  const { data, error } = await supabase.from("habits").select("*").order("title");
  if (error) throw new Error(`Failed to load habits: ${error.message}`);
  return data.map(dbHabitToUi);
}

export async function fetchHabitLogs(habitId: string): Promise<HabitLogRow[]> {
  if (DEMO) return demoFetchHabitLogs(habitId);
  const { data, error } = await supabase
    .from("habit_logs")
    .select("*")
    .eq("habit_id", habitId)
    .order("log_date", { ascending: false });
  if (error) throw new Error(`Failed to load habit logs: ${error.message}`);
  return data;
}

/** Log (or re-log) today's habit. Upserts on the (habit_id, log_date) unique key. */
export async function logHabit(
  ownerId: string,
  habitId: string,
  status: HabitLogStatus,
  note?: string,
): Promise<void> {
  if (DEMO) return demoLogHabit(habitId, status, note);
  const logDate = new Date().toISOString().slice(0, 10);
  const { error } = await supabase.from("habit_logs").upsert(
    { owner_id: ownerId, habit_id: habitId, log_date: logDate, status, notes: note ?? null },
    { onConflict: "habit_id,log_date" },
  );
  if (error) throw new Error(`Failed to log habit: ${error.message}`);
}
