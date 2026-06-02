import { Layers } from "lucide-react";

import { useProjects } from "@/hooks/useProjects";
import { streamAccent } from "@/lib/tokens";
import { cn } from "@/lib/utils";
import type { Stream } from "@/types/domain";

export function StreamGrid({
  streams,
  onSelect,
}: {
  streams: Stream[];
  onSelect: (streamId: string) => void;
}) {
  // Fetch all projects once, then count per stream client-side — avoids a hook per card.
  const { data: projects } = useProjects();

  const countFor = (streamId: string) =>
    (projects ?? []).filter((p) => p.streamId === streamId).length;

  return (
    <div className="grid grid-cols-2 gap-3">
      {streams.map((stream) => {
        const count = countFor(stream.id);
        return (
          <button
            key={stream.id}
            type="button"
            onClick={() => onSelect(stream.id)}
            className="group flex flex-col gap-3 rounded-2xl border bg-card p-4 text-left shadow-card transition-colors hover:border-primary/30 hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span
              className={cn(
                "flex h-9 w-9 items-center justify-center rounded-xl bg-accent/60",
                streamAccent(stream.name),
              )}
              aria-hidden
            >
              <Layers className="h-5 w-5" />
            </span>
            <span className="min-w-0">
              <span
                className={cn(
                  "block truncate text-sm font-semibold tracking-tight",
                  streamAccent(stream.name),
                )}
              >
                {stream.name}
              </span>
              <span className="mt-0.5 block text-xs text-muted-foreground">
                {count} {count === 1 ? "project" : "projects"}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
