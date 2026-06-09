import { Layers } from "lucide-react";
import { Link } from "react-router-dom";

import { ProgressRing } from "@/components/shared/ProgressRing";
import { ContextBrainButton } from "@/features/assistant/ContextBrainButton";
import { streamAccent } from "@/lib/tokens";
import { cn } from "@/lib/utils";
import type { Stream } from "@/types/domain";

export function StreamTile({
  stream,
  activeCount,
  progress,
  to,
}: {
  stream: Stream;
  activeCount: number;
  progress: number;
  to: string;
}) {
  return (
    <div className="relative">
      <Link
        to={to}
        className="group flex flex-col gap-3 rounded-2xl border bg-card p-4 pr-12 shadow-card transition-colors hover:border-primary/30 hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
        <div className="flex min-w-0 items-end justify-between gap-2">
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
              {activeCount} active
            </span>
          </span>
          <ProgressRing value={progress} size={28} />
        </div>
      </Link>
      <ContextBrainButton
        compact
        reference={{
          kind: "stream",
          id: stream.id,
          name: stream.name,
          area: stream.areaKind ?? undefined,
          streamId: stream.id,
        }}
        className="absolute right-3 top-3"
      />
    </div>
  );
}
