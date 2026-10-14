import { useEffect, useRef } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";

import { EmptyState } from "@/components/shared/EmptyState";
import { TaskListSkeleton } from "@/components/shared/TaskCardSkeleton";
import { useTaskByReference } from "@/hooks/useTasks";
import { useUiStore } from "@/store/uiStore";

export function TaskDeepLink() {
  const { taskRef } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const observedOpen = useRef(false);
  const selectedTaskId = useUiStore((state) => state.selectedTaskId);
  const openTask = useUiStore((state) => state.openTask);
  const closeSheet = useUiStore((state) => state.closeSheet);
  const { data: task, isLoading, error } = useTaskByReference(taskRef);
  const returnTo = typeof location.state?.returnTo === "string" ? location.state.returnTo : "/work";

  useEffect(() => {
    observedOpen.current = false;
  }, [taskRef]);

  useEffect(() => {
    if (!task) return;
    if (taskRef !== task.publicId) {
      navigate(`/tasks/${task.publicId}`, { replace: true, state: location.state });
      return;
    }
    openTask(task.id);
  }, [location.state, navigate, openTask, task, taskRef]);

  useEffect(() => {
    if (task && selectedTaskId === task.id) {
      observedOpen.current = true;
      return;
    }
    if (observedOpen.current && !selectedTaskId) navigate(returnTo, { replace: true });
  }, [navigate, returnTo, selectedTaskId, task]);

  useEffect(() => () => closeSheet(), [closeSheet]);

  if (isLoading) return <TaskListSkeleton count={3} />;
  if (error || !task) {
    return <EmptyState title="Task not found" hint="This task doesn't exist or you don't have workspace access." />;
  }
  return <div className="min-h-[40svh]" aria-hidden />;
}
