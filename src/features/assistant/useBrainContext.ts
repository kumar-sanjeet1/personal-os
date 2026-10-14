import { useMemo } from "react";

import type { BrainContext } from "@/types/assistant";
import { useStreams } from "@/hooks/useStreams";
import { useProjects } from "@/hooks/useProjects";
import { useGoals } from "@/hooks/useGoals";
import { useGoalPlan } from "@/hooks/useGoalPlan";
import { usePeople } from "@/hooks/usePeople";
import { useTasks } from "@/hooks/useTasks";
import { useExercises, useExercisePerformances } from "@/hooks/useWorkouts";
import { isOverdue, isToday, isTomorrow, localIsoDate } from "@/lib/dateUtils";
import type { Task } from "@/types/domain";
import { useUiStore } from "@/store/uiStore";
import { useWorkspaceOwnerId } from "@/hooks/useOrbitSession";
import { visibleTasksForActor } from "@/lib/team";

/**
 * Assemble the context the Brain server needs to map names → real ids and reason
 * about the owner's current state. All sources are already cached by other screens,
 * so this adds no meaningful cost. Sent with every assistant request.
 */
export function useBrainContext(): BrainContext {
  const focusedReference = useUiStore((s) => s.assistantReference);
  const actor = useWorkspaceOwnerId();
  const focusedGoalId = focusedReference?.kind === "goal" ? focusedReference.id : "";
  const streams = useStreams();
  const projects = useProjects();
  const goals = useGoals();
  const people = usePeople();
  const tasks = useTasks();
  const exercises = useExercises();
  const performances = useExercisePerformances();
  const focusedGoalPlan = useGoalPlan(focusedGoalId);

  return useMemo<BrainContext>(
    () => {
      const allTasks = tasks.data ?? [];
      const openTasks = allTasks.filter((task) => !["done", "skipped"].includes(task.status));
      const actorTasks = visibleTasksForActor(openTasks, {
        displayName: actor.displayName,
        role: actor.role,
        isWorkspaceOwner: actor.ownerId === actor.currentUserId,
        taskScope: actor.taskScope,
      });
      const focusedTasks = focusedReference
        ? allTasks.filter((task) => {
            if (focusedReference.kind === "stream") return task.streamId === focusedReference.id;
            if (focusedReference.kind === "project") return task.projectId === focusedReference.id;
            if (focusedReference.kind === "task") return task.id === focusedReference.id;
            if (focusedReference.kind === "goal") return task.goalId === focusedReference.id;
            if (focusedReference.kind === "person") return task.assigneeId === focusedReference.id;
            return false;
          })
        : [];
      const focusedGoals = focusedReference
        ? (goals.data ?? []).filter((goal) => {
            if (focusedReference.kind === "stream") return goal.streamId === focusedReference.id;
            if (focusedReference.kind === "project") return goal.projectId === focusedReference.id;
            if (focusedReference.kind === "goal") return goal.id === focusedReference.id;
            return false;
          })
        : [];
      const toTaskContext = (task: Task) => ({
        id: task.id,
        publicId: task.publicId,
        url: `${window.location.origin}/tasks/${task.publicId}`,
        title: task.title,
        description: task.description ?? null,
        status: task.status,
        area: task.area,
        streamId: task.streamId ?? null,
        projectId: task.projectId ?? null,
        goalId: task.goalId ?? null,
        priority: task.priority,
        dueAt: task.dueAt ?? null,
        isToday: isToday(task.dueAt),
        isTomorrow: isTomorrow(task.dueAt),
        isOverdue: isOverdue(task.dueAt),
        due: task.due,
        time: task.time,
        effort: task.effort,
        owner: task.owner,
        assigneeId: task.assigneeId ?? null,
        stream: task.stream,
        project: task.project,
        goal: task.goal ?? null,
        blocker: task.blocker ?? null,
      });

      return {
        today: localIsoDate(),
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        timezoneOffsetMinutes: new Date().getTimezoneOffset(),
        actor: {
          userId: actor.currentUserId,
          displayName: actor.displayName,
          role: actor.role,
          workspaceOwnerId: actor.ownerId,
          canWrite: actor.canWrite,
          isWorkspaceOwner: actor.ownerId === actor.currentUserId,
          taskScope: actor.taskScope,
          canFinalizeTasks: actor.canFinalizeTasks,
        },
        focusedReference,
        sourceStatus: {
          tasksLoaded: tasks.isSuccess,
          streamsLoaded: streams.isSuccess,
          projectsLoaded: projects.isSuccess,
          goalsLoaded: goals.isSuccess,
          peopleLoaded: people.isSuccess,
        },
        taskSummary: {
          total: allTasks.length,
          open: openTasks.length,
          dueToday: openTasks.filter((task) => isToday(task.dueAt)).length,
          overdue: openTasks.filter((task) => isOverdue(task.dueAt)).length,
          blocked: openTasks.filter((task) => task.status === "blocked").length,
          completed: allTasks.filter((task) => task.status === "done").length,
        },
        streams: (streams.data ?? []).map((s) => ({ id: s.id, name: s.name, areaKind: s.areaKind })),
        projects: (projects.data ?? []).map((p) => ({ id: p.id, name: p.name, streamId: p.streamId })),
        goals: (goals.data ?? []).map((g) => ({
          id: g.id,
          publicId: g.publicId,
          url: `${window.location.origin}/goals/${g.publicId}`,
          title: g.title,
          area: String(g.area),
          streamId: g.streamId,
          projectId: g.projectId,
          metric: g.metric,
          targetValue: g.targetValue,
          targetDate: g.targetDate,
          currentValue: g.currentValue,
          progress: g.progress,
          status: g.status,
          progressMode: g.progressMode,
          rollup: g.rollup,
        })),
        people: (people.data ?? []).map((p) => ({
          id: p.id,
          name: p.name,
          kind: p.kind,
          agentKey: p.agentKey,
          status: p.status,
          capabilities: p.capabilities,
        })),
        exercises: (exercises.data ?? []).map((e) => ({ name: e.name, muscleGroup: e.muscleGroup })),
        recentWorkouts: (performances.data ?? [])
          .slice(0, 12)
          .map((p) => ({ exercise: p.exerciseName, muscleGroup: p.muscleGroup, lastDate: p.lastDate })),
        recentTasks: allTasks.slice(0, 50).map(toTaskContext),
        todayTasks: openTasks.filter((task) => isToday(task.dueAt)).slice(0, 30).map(toTaskContext),
        tomorrowTasks: openTasks.filter((task) => isTomorrow(task.dueAt)).slice(0, 30).map(toTaskContext),
        openTasks: openTasks.slice(0, 60).map(toTaskContext),
        myTasks: actorTasks.slice(0, 60).map(toTaskContext),
        focusedTasks: focusedTasks.slice(0, 60).map(toTaskContext),
        focusedGoals: focusedGoals.slice(0, 30).map((g) => ({
          id: g.id,
          publicId: g.publicId,
          url: `${window.location.origin}/goals/${g.publicId}`,
          title: g.title,
          area: String(g.area),
          streamId: g.streamId,
          projectId: g.projectId,
          metric: g.metric,
          targetValue: g.targetValue,
          targetDate: g.targetDate,
          currentValue: g.currentValue,
          progress: g.progress,
          status: g.status,
          progressMode: g.progressMode,
          rollup: g.rollup,
        })),
        focusedGoalPlan: focusedGoalPlan.data
          ? { goalId: focusedGoalPlan.data.goalId, contentMd: focusedGoalPlan.data.contentMd }
          : null,
      };
    },
    [
      focusedReference,
      actor.currentUserId,
      actor.displayName,
      actor.role,
      actor.ownerId,
      actor.canWrite,
      actor.taskScope,
      actor.canFinalizeTasks,
      streams.data,
      streams.isSuccess,
      projects.data,
      projects.isSuccess,
      goals.data,
      goals.isSuccess,
      people.data,
      people.isSuccess,
      tasks.data,
      tasks.isSuccess,
      exercises.data,
      performances.data,
      focusedGoalPlan.data,
    ],
  );
}
