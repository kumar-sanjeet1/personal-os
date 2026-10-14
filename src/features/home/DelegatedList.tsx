import { useTasks } from "@/hooks/useTasks";
import { TaskCard } from "@/components/shared/TaskCard";
import { SectionHeader } from "@/components/shared/SectionHeader";
import type { TaskStatus } from "@/types/domain";

const ACTIVE: TaskStatus[] = ["todo", "progress", "review", "blocked"];

export function DelegatedList() {
  const { data, isLoading } = useTasks({ assignedToOthers: true, status: ACTIVE });
  if (isLoading || !data || data.length === 0) return null;

  return (
    <section>
      <SectionHeader eyebrow="Delegated" title="Waiting on others" />
      <div className="space-y-2">
        {data.map((t) => (
          <TaskCard key={t.id} task={t} />
        ))}
      </div>
    </section>
  );
}
