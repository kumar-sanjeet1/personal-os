import { useTasks } from "@/hooks/useTasks";
import { TaskCard } from "@/components/shared/TaskCard";
import { TaskListSkeleton } from "@/components/shared/TaskCardSkeleton";
import { ErrorState } from "@/components/shared/EmptyState";
import { Badge } from "@/components/ui/badge";
import {
  AccordionItem,
  AccordionTrigger,
  AccordionContent,
} from "@/components/ui/accordion";
import type { Project } from "@/types/domain";

type HealthVariant = "success" | "warning" | "neutral";

/** Map a free-form project.health string to a Badge variant + label. */
function healthBadge(health: string | null): { variant: HealthVariant; label: string } {
  const h = (health ?? "").toLowerCase();
  if (h.includes("on_track") || h.includes("on track")) {
    return { variant: "success", label: "On track" };
  }
  if (h.includes("at_risk") || h.includes("attention") || h.includes("risk")) {
    return { variant: "warning", label: "Needs attention" };
  }
  return { variant: "neutral", label: health ? health : "Unknown" };
}

export function ProjectNode({ project }: { project: Project }) {
  const { data, isLoading, error } = useTasks({ projectId: project.id });
  const { variant, label } = healthBadge(project.health);

  return (
    <AccordionItem value={project.id}>
      <AccordionTrigger>
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="flex flex-wrap items-center gap-2">
            <span className="truncate font-medium text-foreground">{project.name}</span>
            <Badge variant={variant}>{label}</Badge>
          </span>
          {project.objective && (
            <span className="truncate text-xs font-normal text-muted-foreground">
              {project.objective}
            </span>
          )}
        </span>
      </AccordionTrigger>
      <AccordionContent>
        {isLoading ? (
          <TaskListSkeleton count={2} />
        ) : error ? (
          <ErrorState message={(error as Error).message} />
        ) : !data || data.length === 0 ? (
          <p className="py-1 text-sm text-muted-foreground">No tasks yet</p>
        ) : (
          <div className="space-y-2">
            {data.map((t) => (
              <TaskCard key={t.id} task={t} />
            ))}
          </div>
        )}
      </AccordionContent>
    </AccordionItem>
  );
}
