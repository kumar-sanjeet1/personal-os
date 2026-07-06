import { Activity } from "lucide-react";

import { EmptyState } from "@/components/shared/EmptyState";
import { attributionLabel } from "@/lib/actor";
import { formatDue } from "@/lib/dateUtils";
import type { ProjectActivityItem } from "@/types/domain";

export function ActivityTimeline({ items }: { items: ProjectActivityItem[] }) {
  if (items.length === 0) {
    return (
      <EmptyState
        icon={Activity}
        title="No activity yet"
        hint="Task events will appear here as work progresses."
      />
    );
  }

  return (
    <ul className="flex flex-col gap-2">
      {items.map((item) => (
        <li key={item.id} className="flex flex-col gap-0.5">
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span className="shrink-0">{formatDue(item.createdAt)}</span>
            <span aria-hidden className="opacity-40">·</span>
            <span className="truncate font-medium text-foreground">{item.taskTitle}</span>
            <span aria-hidden className="opacity-40">→</span>
            <span className="shrink-0">{item.eventType}</span>
            <span aria-hidden className="opacity-40">·</span>
            <span className="shrink-0">{attributionLabel(item, item.actorSource)}</span>
          </div>
          {item.note && (
            <p className="pl-4 text-xs text-muted-foreground">{item.note}</p>
          )}
        </li>
      ))}
    </ul>
  );
}
