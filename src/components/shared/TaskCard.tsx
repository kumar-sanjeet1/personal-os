import { Check, ChevronRight, Target } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { cn } from "@/lib/utils";
import type { Task } from "@/types/domain";
import { Badge } from "@/components/ui/badge";
import { PRIORITY_STYLES, streamAccent } from "@/lib/tokens";
import { isOverdue } from "@/lib/dateUtils";
import { useUiStore } from "@/store/uiStore";

export function TaskCard({ task }: { task: Task }) {
  const openTask = useUiStore((s) => s.openTask);
  const navigate = useNavigate();
  const done = task.status === "done";
  const blocked = task.status === "blocked";
  const overdue = !done && isOverdue(task.dueAt);

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => openTask(task.id)}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          openTask(task.id);
        }
      }}
      className={cn(
        "group flex w-full items-center gap-3 rounded-2xl border bg-card px-3.5 py-3 text-left shadow-card transition-colors hover:border-primary/30 hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        overdue && "border-l-2 border-l-destructive",
      )}
    >
      <span
        className={cn(
          "flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2",
          done
            ? "border-orbit-done bg-orbit-done text-white"
            : blocked
              ? "border-orbit-urgent"
              : "border-slate-300",
        )}
        aria-hidden
      >
        {done && <Check className="h-3 w-3" />}
      </span>

      <div className="min-w-0 flex-1">
        <span className="mb-0.5 block font-mono text-[10px] font-semibold tracking-wide text-muted-foreground">
          {task.publicId}
        </span>
        <p
          className={cn(
            "truncate text-sm font-medium text-foreground",
            done && "text-muted-foreground line-through",
          )}
        >
          {task.title}
        </p>
        {task.description && (
          <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">{task.description}</p>
        )}
        <div className="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
          {task.stream && (
            <span className={cn("font-medium", streamAccent(task.stream))}>{task.stream}</span>
          )}
          {task.project && <span className="truncate">· {task.project}</span>}
          {task.due && (
            <span className={cn(overdue && "font-semibold text-orbit-urgent")}>· {task.due}</span>
          )}
          {task.effort && <span>· {task.effort}</span>}
          {task.owner && <span>· Worker: {task.owner}</span>}
        </div>
        {(task.goal || task.blocker) && (
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          {task.goal && (
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  if (task.goalId) navigate(`/goals/${task.goalId}`);
                }}
                className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                disabled={!task.goalId}
              >
                <Badge variant="neutral">
                <Target aria-hidden />
                {task.goal}
                </Badge>
              </button>
            )}
            {task.blocker && <Badge variant="destructive">Blocked: {task.blocker}</Badge>}
          </div>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <Badge className={cn("hidden sm:inline-flex", PRIORITY_STYLES[task.priority])}>
          {task.priority}
        </Badge>
        <ChevronRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
      </div>
    </div>
  );
}
