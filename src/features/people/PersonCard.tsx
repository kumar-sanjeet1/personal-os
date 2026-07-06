import { Bot, BrainCircuit, CheckCircle2, Clock3, RadioTower, ShieldAlert } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import type { Person, Task } from "@/types/domain";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TaskCard } from "@/components/shared/TaskCard";
import { formatDue } from "@/lib/dateUtils";
import { cn } from "@/lib/utils";
import { useUiStore } from "@/store/uiStore";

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
  const openChat = useUiStore((s) => s.openChat);
  const isAgent = person.kind === "agent";
  const activeTasks = tasks.filter((task) => !["done", "skipped"].includes(task.status));
  const blockedTasks = tasks.filter((task) => task.status === "blocked");
  const completedTasks = tasks.filter((task) => task.status === "done");

  function askFollowUp() {
    openChat({
      kind: "person",
      id: person.id,
      name: person.name,
      agentKey: person.agentKey,
      area: "work",
    });
  }

  return (
    <div className={cn("rounded-2xl border bg-card p-4 shadow-card", isAgent && "border-blue-200 bg-blue-50/30")}>
      <div className="flex items-start gap-3">
        <Avatar>
          <AvatarFallback>{isAgent ? <Bot className="h-4 w-4" aria-hidden /> : initials(person.name) || "?"}</AvatarFallback>
        </Avatar>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="truncate text-sm font-semibold text-foreground">{person.name}</p>
            {isAgent && <Badge variant="primary">Agent</Badge>}
            {isAgent && (
              <Badge variant={person.status === "blocked" ? "destructive" : person.status === "working" ? "warning" : "neutral"}>
                <RadioTower aria-hidden />
                {person.status}
              </Badge>
            )}
            {person.followUpAt && (
              <Badge variant="warning">
                <Clock3 aria-hidden />
                Follow up {formatDue(person.followUpAt)}
              </Badge>
            )}
          </div>
          {person.role && <p className="text-xs text-muted-foreground">{person.role}</p>}
          {isAgent && person.agentKey && (
            <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">{person.agentKey}</p>
          )}
        </div>
      </div>

      {person.notes && (
        <p className="mt-3 line-clamp-2 text-xs text-muted-foreground">{person.notes}</p>
      )}

      {isAgent && person.capabilities.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {person.capabilities.map((capability) => (
            <Badge key={capability} variant="neutral">{capability}</Badge>
          ))}
        </div>
      )}

      <div className="mt-3 grid grid-cols-3 gap-2">
        <MiniStat icon={BrainCircuit} label="Active" value={activeTasks.length} />
        <MiniStat icon={ShieldAlert} label="Blocked" value={blockedTasks.length} />
        <MiniStat icon={CheckCircle2} label="Done" value={completedTasks.length} />
      </div>

      {isAgent && (
        <div className="mt-3 flex gap-2">
          <Button type="button" size="sm" className="flex-1" onClick={askFollowUp}>
            Ask follow-up
          </Button>
          <Button type="button" size="sm" variant="outline" className="flex-1" onClick={askFollowUp}>
            Assign work
          </Button>
        </div>
      )}

      <div className="mt-2 space-y-2">
        {activeTasks.length === 0 ? (
          <p className="text-xs text-muted-foreground">{isAgent ? "No active agent tasks" : "No open delegated tasks"}</p>
        ) : (
          activeTasks.map((task) => <TaskCard key={task.id} task={task} />)
        )}
      </div>
    </div>
  );
}

function MiniStat({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: number }) {
  return (
    <div className="rounded-xl border bg-card/80 px-2.5 py-2">
      <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
        <Icon className="h-3 w-3" aria-hidden />
        {label}
      </div>
      <div className="mt-0.5 text-sm font-semibold text-foreground">{value}</div>
    </div>
  );
}
