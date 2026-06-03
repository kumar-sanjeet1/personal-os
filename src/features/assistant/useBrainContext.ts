import { useMemo } from "react";

import type { BrainContext } from "@/types/assistant";
import { useStreams } from "@/hooks/useStreams";
import { useProjects } from "@/hooks/useProjects";
import { useGoals } from "@/hooks/useGoals";
import { usePeople } from "@/hooks/usePeople";
import { useTasks } from "@/hooks/useTasks";
import { useExercises, useExercisePerformances } from "@/hooks/useWorkouts";

/**
 * Assemble the context the Brain server needs to map names → real ids and reason
 * about the owner's current state. All sources are already cached by other screens,
 * so this adds no meaningful cost. Sent with every assistant request.
 */
export function useBrainContext(): BrainContext {
  const streams = useStreams();
  const projects = useProjects();
  const goals = useGoals();
  const people = usePeople();
  const tasks = useTasks();
  const exercises = useExercises();
  const performances = useExercisePerformances();

  return useMemo<BrainContext>(
    () => ({
      today: new Date().toISOString().slice(0, 10),
      streams: (streams.data ?? []).map((s) => ({ id: s.id, name: s.name })),
      projects: (projects.data ?? []).map((p) => ({ id: p.id, name: p.name, streamId: p.streamId })),
      goals: (goals.data ?? []).map((g) => ({ id: g.id, title: g.title, area: String(g.area) })),
      people: (people.data ?? []).map((p) => ({ id: p.id, name: p.name })),
      exercises: (exercises.data ?? []).map((e) => ({ name: e.name, muscleGroup: e.muscleGroup })),
	      recentWorkouts: (performances.data ?? [])
	        .slice(0, 12)
	        .map((p) => ({ exercise: p.exerciseName, muscleGroup: p.muscleGroup, lastDate: p.lastDate })),
	      recentTasks: (tasks.data ?? [])
	        .slice(0, 30)
	        .map((t) => ({
	          id: t.id,
	          title: t.title,
	          status: t.status,
	          area: t.area,
	          streamId: t.streamId ?? null,
	          projectId: t.projectId ?? null,
	          goalId: t.goalId ?? null,
	          priority: t.priority,
	          dueAt: t.dueAt ?? null,
	        })),
	    }),
    [streams.data, projects.data, goals.data, people.data, tasks.data, exercises.data, performances.data],
  );
}
