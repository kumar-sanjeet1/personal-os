import { useState } from "react";
import { Briefcase } from "lucide-react";

import { useStreams } from "@/hooks/useStreams";
import { TaskListSkeleton } from "@/components/shared/TaskCardSkeleton";
import { EmptyState, ErrorState } from "@/components/shared/EmptyState";
import { SectionHeader } from "@/components/shared/SectionHeader";

import { StreamGrid } from "./StreamGrid";
import { StreamWorkspace } from "./StreamWorkspace";

export function WorkPage() {
  const [selectedStreamId, setSelectedStreamId] = useState<string | null>(null);
  const { data, isLoading, error } = useStreams();

  if (selectedStreamId) {
    return (
      <StreamWorkspace
        streamId={selectedStreamId}
        onBack={() => setSelectedStreamId(null)}
      />
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <SectionHeader eyebrow="Company" title="Work streams" />
      {isLoading ? (
        <TaskListSkeleton count={4} />
      ) : error ? (
        <ErrorState message={(error as Error).message} />
      ) : !data || data.length === 0 ? (
        <EmptyState
          icon={Briefcase}
          title="No streams yet"
          hint="Company streams will appear here once they're set up."
        />
      ) : (
        <StreamGrid streams={data} onSelect={setSelectedStreamId} />
      )}
    </div>
  );
}
