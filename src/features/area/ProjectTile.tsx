import { Link } from "react-router-dom";

import { ProgressRing } from "@/components/shared/ProgressRing";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ContextBrainButton } from "@/features/assistant/ContextBrainButton";
import type { Project } from "@/types/domain";

export function ProjectTile({
  project,
  activeCount,
  progress,
  to,
  area,
}: {
  project: Project;
  activeCount: number;
  progress: number;
  to: string;
  area?: "work" | "personal";
}) {
  const healthVariant = project.health === "on_track" ? "success" : "warning";

  return (
    <div className="relative">
      <Link
        to={to}
        className="block rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Card className="pr-9 transition-colors hover:border-primary/30 hover:bg-accent/40">
          <CardHeader className="pb-2">
            <div className="flex items-start justify-between gap-2">
              <CardTitle className="text-sm leading-snug">{project.name}</CardTitle>
              <ProgressRing value={progress} size={24} />
            </div>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between gap-2">
              <Badge variant={healthVariant}>
                {project.health ?? "unknown"}
              </Badge>
              <span className="text-xs text-muted-foreground">{activeCount} active</span>
            </div>
          </CardContent>
        </Card>
      </Link>
      <ContextBrainButton
        compact
        reference={{
          kind: "project",
          id: project.id,
          name: project.name,
          area,
          streamId: project.streamId,
          projectId: project.id,
        }}
        className="absolute right-3 top-3"
      />
    </div>
  );
}
