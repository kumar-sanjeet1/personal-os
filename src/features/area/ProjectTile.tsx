import { Link } from "react-router-dom";

import { ProgressRing } from "@/components/shared/ProgressRing";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { Project } from "@/types/domain";

export function ProjectTile({
  project,
  activeCount,
  progress,
  to,
}: {
  project: Project;
  activeCount: number;
  progress: number;
  to: string;
}) {
  const healthVariant = project.health === "on_track" ? "success" : "warning";

  return (
    <Link
      to={to}
      className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-2xl"
    >
      <Card className="transition-colors hover:border-primary/30 hover:bg-accent/40">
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
  );
}
