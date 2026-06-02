import { supabase } from "@/lib/supabase";
import type { WorkoutSetRow } from "@/types/database";
import type { Exercise, ExercisePerformance, WorkoutSession } from "@/types/domain";
import type { WorkoutPayload } from "@/types/forms";
import {
  dbExerciseToUi,
  dbWorkoutSessionToUi,
  type WorkoutSessionRowJoined,
  type WorkoutSetRowJoined,
} from "@/data/mapper";
import {
  DEMO,
  demoFetchExercises,
  demoFetchRecentSessions,
  demoFetchExercisePerformances,
  demoLogWorkout,
} from "@/data/demo";

const SESSION_SELECT = `
  *,
  sets:workout_sets (
    *,
    exercise:exercises ( id, name, muscle_group )
  )
` as const;

/** A set row carrying its session date + exercise, for the per-exercise rollup. */
type SetWithContext = WorkoutSetRow & {
  session?: { id: string; session_date: string } | null;
  exercise?: { id: string; name: string; muscle_group: string | null } | null;
};

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

export async function fetchExercises(): Promise<Exercise[]> {
  if (DEMO) return demoFetchExercises();
  const { data, error } = await supabase.from("exercises").select("*").order("name");
  if (error) throw new Error(`Failed to load exercises: ${error.message}`);
  return data.map(dbExerciseToUi);
}

export async function fetchRecentSessions(limit = 8): Promise<WorkoutSession[]> {
  if (DEMO) return demoFetchRecentSessions(limit);
  const { data, error } = await supabase
    .from("workout_sessions")
    .select(SESSION_SELECT)
    .order("session_date", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`Failed to load workout sessions: ${error.message}`);
  return (data as WorkoutSessionRowJoined[]).map(dbWorkoutSessionToUi);
}

/**
 * Pure aggregation: collapse a flat list of context-bearing set rows into one
 * `ExercisePerformance` per exercise — latest-session sets + top-weight history.
 * Shared so the demo store can build the same shape from its in-memory seed.
 */
export function buildPerformances(rows: SetWithContext[]): ExercisePerformance[] {
  // exercise_id -> { meta, sessions: sessionId -> { date, sets } }
  const byExercise = new Map<
    string,
    {
      name: string;
      muscleGroup: string | null;
      sessions: Map<string, { date: string; sets: { setIndex: number; weightKg: number; reps: number }[] }>;
    }
  >();

  for (const row of rows) {
    const exId = row.exercise_id;
    const sessionId = row.session?.id ?? row.session_id;
    const date = row.session?.session_date ?? "";
    if (!exId || !sessionId) continue;

    let ex = byExercise.get(exId);
    if (!ex) {
      ex = { name: row.exercise?.name ?? "", muscleGroup: row.exercise?.muscle_group ?? null, sessions: new Map() };
      byExercise.set(exId, ex);
    }
    let session = ex.sessions.get(sessionId);
    if (!session) {
      session = { date, sets: [] };
      ex.sessions.set(sessionId, session);
    }
    session.sets.push({ setIndex: row.set_index, weightKg: Number(row.weight_kg), reps: row.reps });
  }

  const out: ExercisePerformance[] = [];
  for (const [exerciseId, ex] of byExercise) {
    const sessions = [...ex.sessions.values()].sort((a, b) => a.date.localeCompare(b.date));
    if (sessions.length === 0) continue;
    const last = sessions[sessions.length - 1];
    const lastSets = last.sets
      .slice()
      .sort((a, b) => a.setIndex - b.setIndex)
      .map((s) => ({ weightKg: s.weightKg, reps: s.reps }));
    const history = sessions.map((s) => Math.max(0, ...s.sets.map((x) => x.weightKg)));
    out.push({
      exerciseId,
      exerciseName: ex.name,
      muscleGroup: ex.muscleGroup,
      lastDate: last.date || null,
      lastSets,
      history,
    });
  }
  // Most recently trained first.
  return out.sort((a, b) => (b.lastDate ?? "").localeCompare(a.lastDate ?? ""));
}

export async function fetchExercisePerformances(): Promise<ExercisePerformance[]> {
  if (DEMO) return demoFetchExercisePerformances();
  const { data, error } = await supabase
    .from("workout_sets")
    .select("*, session:workout_sessions ( id, session_date ), exercise:exercises ( id, name, muscle_group )");
  if (error) throw new Error(`Failed to load exercise history: ${error.message}`);
  return buildPerformances((data ?? []) as SetWithContext[]);
}

/**
 * Log a workout: upsert exercises by name, insert one session, then its sets.
 * Every row carries `owner_id` so RLS accepts the writes. Returns the new session.
 */
export async function logWorkout(ownerId: string, payload: WorkoutPayload): Promise<WorkoutSession> {
  if (DEMO) return demoLogWorkout(payload);

  const entries = payload.entries.filter((e) => e.exerciseName.trim() && e.sets.length > 0);
  if (entries.length === 0) throw new Error("Add at least one exercise with sets.");

  // Unique exercises in this workout, keyed case-insensitively (first wins).
  const wanted = new Map<string, { name: string; muscleGroup: string | null }>();
  for (const e of entries) {
    const key = e.exerciseName.trim().toLowerCase();
    if (!wanted.has(key)) wanted.set(key, { name: e.exerciseName.trim(), muscleGroup: e.muscleGroup ?? null });
  }

  // Reuse existing exercises (case-insensitive) so "Bench Press" and "bench press"
  // don't create duplicate rows; insert only the genuinely new ones.
  const { data: existing, error: exFetchErr } = await supabase.from("exercises").select("id, name");
  if (exFetchErr) throw new Error(`Failed to load exercises: ${exFetchErr.message}`);
  const idByName = new Map<string, string>();
  for (const r of existing ?? []) idByName.set(r.name.toLowerCase(), r.id);

  const toInsert = [...wanted].filter(([key]) => !idByName.has(key));
  if (toInsert.length > 0) {
    const { data: inserted, error: exErr } = await supabase
      .from("exercises")
      .insert(toInsert.map(([, e]) => ({ owner_id: ownerId, name: e.name, muscle_group: e.muscleGroup })))
      .select("id, name");
    if (exErr) throw new Error(`Failed to save exercises: ${exErr.message}`);
    for (const r of inserted ?? []) idByName.set(r.name.toLowerCase(), r.id);
  }

  const { data: sessionRow, error: sErr } = await supabase
    .from("workout_sessions")
    .insert({
      owner_id: ownerId,
      session_date: payload.date ?? today(),
      category: payload.category ?? null,
      notes: payload.notes ?? null,
    })
    .select("*")
    .single();
  if (sErr) throw new Error(`Failed to save session: ${sErr.message}`);

  const setRows = entries.flatMap((entry) => {
    const exId = idByName.get(entry.exerciseName.trim().toLowerCase());
    if (!exId) return [];
    return entry.sets.map((s, i) => ({
      owner_id: ownerId,
      session_id: sessionRow.id,
      exercise_id: exId,
      set_index: i + 1,
      weight_kg: s.weightKg,
      reps: s.reps,
      rpe: s.rpe ?? null,
    }));
  });

  let insertedSets: WorkoutSetRowJoined[] = [];
  if (setRows.length > 0) {
    const { data, error: setErr } = await supabase
      .from("workout_sets")
      .insert(setRows)
      .select("*, exercise:exercises ( id, name, muscle_group )");
    if (setErr) throw new Error(`Failed to save sets: ${setErr.message}`);
    insertedSets = (data ?? []) as WorkoutSetRowJoined[];
  }

  // Return the persisted session with real row ids (not synthetic ones).
  return dbWorkoutSessionToUi({ ...sessionRow, sets: insertedSets } as WorkoutSessionRowJoined);
}
