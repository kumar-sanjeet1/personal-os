import { Clock3 } from "lucide-react";

import type { Person, Task } from "@/types/domain";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { TaskCard } from "@/components/shared/TaskCard";
import { formatDue } from "@/lib/dateUtils";

/** First letters of up to two name words, uppercased. */
function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.charAt(0))
    .join("")
    .toUpperCase();
}

export function PersonCard({ person, tasks }: { person: Person; tasks: Task[] }) {
  return (
    <div className="rounded-2xl border bg-card p-4 shadow-card">
      <div className="flex items-start gap-3">
        <Avatar>
          <AvatarFallback>{initials(person.name) || "?"}</AvatarFallback>
        </Avatar>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="truncate text-sm font-semibold text-foreground">{person.name}</p>
            {person.followUpAt && (
              <Badge variant="warning">
                <Clock3 aria-hidden />
                Follow up {formatDue(person.followUpAt)}
              </Badge>
            )}
          </div>
          {person.role && <p className="text-xs text-muted-foreground">{person.role}</p>}
        </div>
      </div>

      {person.notes && (
        <p className="mt-3 line-clamp-2 text-xs text-muted-foreground">{person.notes}</p>
      )}

      <p className="mt-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
        {tasks.length} delegated
      </p>

      <div className="mt-2 space-y-2">
        {tasks.length === 0 ? (
          <p className="text-xs text-muted-foreground">No open delegated tasks</p>
        ) : (
          tasks.map((task) => <TaskCard key={task.id} task={task} />)
        )}
      </div>
    </div>
  );
}
