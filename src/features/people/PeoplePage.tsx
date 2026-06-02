import { UsersRound } from "lucide-react";

import { usePeople } from "@/hooks/usePeople";
import { useTasks } from "@/hooks/useTasks";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { EmptyState, ErrorState } from "@/components/shared/EmptyState";
import { TaskListSkeleton } from "@/components/shared/TaskCardSkeleton";
import { PersonCard } from "@/features/people/PersonCard";

export function PeoplePage() {
  const { data: people, isLoading, error } = usePeople();
  const { data: delegated } = useTasks({ assignedToOthers: true });

  return (
    <div className="space-y-6 animate-fade-in">
      <SectionHeader eyebrow="Delegation" title="People" />

      {isLoading ? (
        <TaskListSkeleton count={4} />
      ) : error ? (
        <ErrorState message={(error as Error).message} />
      ) : !people || people.length === 0 ? (
        <EmptyState
          icon={UsersRound}
          title="No people yet"
          hint="Add teammates and collaborators to track what you've delegated."
        />
      ) : (
        <div className="space-y-4">
          {people.map((person) => (
            <PersonCard
              key={person.id}
              person={person}
              tasks={(delegated ?? []).filter((t) => t.assigneeId === person.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
