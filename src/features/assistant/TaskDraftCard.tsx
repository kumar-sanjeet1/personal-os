import { useState } from "react";
import { CalendarClock, Check, ListPlus, X } from "lucide-react";
import { toast } from "sonner";

import type { TaskDraft } from "@/types/assistant";
import type { CapturePayload } from "@/types/forms";
import { useCreateTask } from "@/hooks/useTasks";
import { useUiStore } from "@/store/uiStore";
import { Badge } from "@/components/ui/badge";
import { PRIORITY_STYLES } from "@/lib/tokens";
import { formatDue, formatEffort, formatTime } from "@/lib/dateUtils";
import { cn } from "@/lib/utils";
import { DraftCard, ResolvedCard } from "@/features/assistant/DraftCard";

const MEETING_RE =
  /\b(meeting|meet|sync|call|1:1|one[- ]?on[- ]?one|stand-?up|huddle|interview|appointment|catch[- ]?up|demo|review)\b/i;

/** Meetings are stored as tasks; we just give them a calendar-flavored card. */
function isMeetingDraft(draft: TaskDraft): boolean {
  const hay = `${draft.title} ${draft.description ?? ""} ${(draft.tags ?? []).join(" ")}`;
  return MEETING_RE.test(hay);
}

function timeRange(dueAt: string, effortMinutes?: number | null): string {
  const start = formatTime(dueAt);
  if (!start) return "";
  if (!effortMinutes || effortMinutes <= 0) return start;
  const end = formatTime(new Date(new Date(dueAt).getTime() + effortMinutes * 60_000).toISOString());
  return end ? `${start} – ${end}` : start;
}

export function TaskDraftCard({ draft }: { draft: TaskDraft }) {
  const create = useCreateTask();
  const openTask = useUiStore((s) => s.openTask);
  const closeAssistant = useUiStore((s) => s.closeAssistant);
  const [state, setState] = useState<"draft" | "committed" | "dismissed">("draft");
  const [createdId, setCreatedId] = useState<string | null>(null);

  const meeting = isMeetingDraft(draft);
  const title = draft.title.trim();

  async function confirm() {
    if (!title) {
      toast.error("This draft has no title.");
      return;
    }
    const payload: CapturePayload = {
      title,
      description: draft.description?.trim() || null,
      area: draft.area,
      due: draft.due ?? (draft.dueAt ? "today" : "backlog"),
      dueAt: draft.dueAt ?? null,
      streamId: draft.streamId ?? null,
      projectId: draft.projectId ?? null,
      goalId: draft.goalId ?? null,
      assigneeId: draft.assigneeId ?? null,
      priority: draft.priority ?? "Medium",
      effortMinutes: draft.effortMinutes ?? null,
      tags: draft.tags ?? [],
    };
    try {
      const created = await create.mutateAsync(payload);
      setCreatedId(created.id);
      setState("committed");
      toast.success(meeting ? "Meeting added." : "Task added.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't add the task.");
    }
  }

  function open() {
    if (!createdId) return;
    closeAssistant();
    openTask(createdId);
  }

  if (state === "committed") {
    const when = draft.dueAt ? ` · ${formatDue(draft.dueAt)} ${formatTime(draft.dueAt)}`.trimEnd() : "";
    return (
      <ResolvedCard
        icon={Check}
        tone="done"
        accent={meeting ? "violet" : "blue"}
        label={`${meeting ? "Meeting" : "Task"} added: ${title}${when}`}
        onOpen={open}
      />
    );
  }
  if (state === "dismissed") {
    return <ResolvedCard icon={X} tone="muted" label={`${meeting ? "Meeting" : "Task"} draft discarded`} />;
  }

  const priorityBadge =
    draft.priority ? <Badge className={cn(PRIORITY_STYLES[draft.priority])}>{draft.priority}</Badge> : null;

  return (
    <DraftCard
      accent={meeting ? "violet" : "blue"}
      icon={meeting ? CalendarClock : ListPlus}
      label={meeting ? "Meeting" : "New task"}
      headerMeta={priorityBadge}
      onDiscard={() => setState("dismissed")}
      onConfirm={confirm}
      confirmLabel={meeting ? "Add to schedule" : "Confirm & add"}
      pending={create.isPending}
    >
      {meeting && draft.dueAt ? (
        <div className="flex items-start gap-3">
          <CalendarBlock dueAt={draft.dueAt} />
          <div className="min-w-0 flex-1 space-y-1">
            <div className="text-sm font-semibold text-foreground">{title}</div>
            <div className="text-xs font-medium text-violet-700">
              {formatDue(draft.dueAt)} · {timeRange(draft.dueAt, draft.effortMinutes)}
            </div>
            {draft.description && (
              <p className="line-clamp-2 text-xs text-muted-foreground">{draft.description}</p>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-1.5">
          <div className="text-sm font-semibold text-foreground">{title}</div>
          {draft.description && <p className="text-xs text-muted-foreground">{draft.description}</p>}
        </div>
      )}

      <div className="flex flex-wrap gap-1.5">
        <Badge variant="neutral">{draft.area}</Badge>
        {!meeting && draft.dueAt && <Badge variant="primary">{timeRange(draft.dueAt, draft.effortMinutes)}</Badge>}
        {draft.dueAt ? (
          <Badge variant="neutral">{formatDue(draft.dueAt)}</Badge>
        ) : (
          draft.due && <Badge variant="neutral">{draft.due}</Badge>
        )}
        {formatEffort(draft.effortMinutes) && <Badge variant="neutral">{formatEffort(draft.effortMinutes)}</Badge>}
        {(draft.assigneeName || draft.assigneeId) && (
          <Badge variant="neutral">Worker: {draft.assigneeName ?? "Selected person"}</Badge>
        )}
        {draft.projectId && <Badge variant="neutral">Project linked</Badge>}
        {draft.goalId && <Badge variant="neutral">Goal linked</Badge>}
      </div>
    </DraftCard>
  );
}

/** Compact calendar tile: weekday over a big day number. */
function CalendarBlock({ dueAt }: { dueAt: string }) {
  const d = new Date(dueAt);
  const valid = !Number.isNaN(d.getTime());
  const weekday = valid ? d.toLocaleDateString(undefined, { weekday: "short" }) : "—";
  const day = valid ? d.getDate() : "–";
  return (
    <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center overflow-hidden rounded-xl border border-violet-200 bg-violet-50">
      <span className="text-[9px] font-semibold uppercase tracking-wide text-violet-600">{weekday}</span>
      <span className="text-lg font-bold leading-none text-violet-700">{day}</span>
    </div>
  );
}
