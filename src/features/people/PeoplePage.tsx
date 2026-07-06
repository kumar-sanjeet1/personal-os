import { Bot, UsersRound } from "lucide-react";

import { usePeople } from "@/hooks/usePeople";
import { useTasks } from "@/hooks/useTasks";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { EmptyState, ErrorState } from "@/components/shared/EmptyState";
import { TaskListSkeleton } from "@/components/shared/TaskCardSkeleton";
import { PersonCard } from "@/features/people/PersonCard";

export function PeoplePage() {
  const { data: people, isLoading, error } = usePeople();
  const { data: delegated } = useTasks({ assignedToOthers: true });
  const agents = (people ?? []).filter((person) => person.kind === "agent");
  const humans = (people ?? []).filter((person) => person.kind !== "agent");

  return (
    <div className="space-y-6 animate-fade-in">
      <SectionHeader eyebrow="Delegation" title="People & agents" />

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
        <div className="space-y-6">
          <PeopleSection
            eyebrow="AI workforce"
            title="Agents"
            icon={Bot}
            people={agents}
            tasks={delegated ?? []}
            empty="No agents yet. Add OpenClaw agents to assign autonomous work."
          />
          <PeopleSection
            eyebrow="Team"
            title="Humans"
            icon={UsersRound}
            people={humans}
            tasks={delegated ?? []}
            empty="No human teammates yet."
          />
        </div>
      )}
    </div>
  );
}

function PeopleSection({
  eyebrow,
  title,
  icon: Icon,
  people,
  tasks,
  empty,
}: {
  eyebrow: string;
  title: string;
  icon: typeof Bot;
  people: NonNullable<ReturnType<typeof usePeople>["data"]>;
  tasks: NonNullable<ReturnType<typeof useTasks>["data"]>;
  empty: string;
}) {
  return (
    <section className="space-y-3">
      <div className="flex items-center gap-2">
        <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-secondary text-muted-foreground">
          <Icon className="h-4 w-4" aria-hidden />
        </div>
        <div>
          <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">{eyebrow}</div>
          <h2 className="text-base font-semibold text-foreground">{title}</h2>
        </div>
      </div>
      {people.length === 0 ? (
        <p className="rounded-2xl border border-dashed px-4 py-5 text-sm text-muted-foreground">{empty}</p>
      ) : (
        <div className="space-y-4">
          {people.map((person) => (
            <PersonCard
              key={person.id}
              person={person}
              tasks={tasks.filter((task) => task.assigneeId === person.id)}
            />
          ))}
        </div>
      )}
    </section>
  );
}
