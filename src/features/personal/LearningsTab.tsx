import { Lightbulb } from "lucide-react";

import { useNotes } from "@/hooks/useNotes";
import { formatDue } from "@/lib/dateUtils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { TaskListSkeleton } from "@/components/shared/TaskCardSkeleton";
import { EmptyState, ErrorState } from "@/components/shared/EmptyState";

export function LearningsTab() {
  const { data, isLoading, error } = useNotes();

  if (isLoading) return <TaskListSkeleton count={3} />;
  if (error) return <ErrorState message={(error as Error).message} />;
  if (!data || data.length === 0)
    return (
      <EmptyState
        icon={Lightbulb}
        title="No learnings captured"
        hint="Notes and learnings you capture will show up here."
      />
    );

  return (
    <div className="space-y-3">
      {data.map((note) => (
        <Card key={note.id}>
          <CardHeader className="flex-row items-start justify-between gap-3 space-y-0 pb-2">
            <CardTitle className="text-sm font-semibold tracking-tight">
              {note.title || "Note"}
            </CardTitle>
            <span className="shrink-0 text-xs text-muted-foreground">
              {formatDue(note.createdAt)}
            </span>
          </CardHeader>
          <CardContent className="space-y-2">
            <p className="line-clamp-3 text-sm text-muted-foreground">{note.content}</p>
            {note.tags.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {note.tags.map((tag) => (
                  <Badge key={tag} variant="neutral">
                    {tag}
                  </Badge>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
