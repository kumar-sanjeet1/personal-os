import {
  Ban,
  BrainCircuit,
  CalendarClock,
  CheckCircle2,
  Clock3,
  Flag,
  Layers,
  MessageSquareText,
  SkipForward,
  Target,
  Timer,
  UserRound,
} from "lucide-react";
import { useRef, useState } from "react";
import type { LucideIcon } from "lucide-react";
import { toast } from "sonner";

import { Sheet, SheetContent } from "@/components/ui/sheet";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { PRIORITY_STYLES } from "@/lib/tokens";
import { attributionLabel } from "@/lib/actor";
import type { ProposalChange, Task, TaskAction } from "@/types/domain";
import { useUiStore } from "@/store/uiStore";
import {
  useTask,
  useTaskEvents,
  useCompleteTask,
  useBlockTask,
  useSkipTask,
  useAddTaskNote,
} from "@/hooks/useTasks";
import { useCreateProposal } from "@/hooks/useBrainProposals";
import { brainConfigured, fetchReschedule } from "@/lib/brain";
import { useBrainContext } from "@/features/assistant/useBrainContext";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { TaskActionForm } from "@/components/shared/TaskActionForm";

const ACTIONS: { action: TaskAction; label: string; icon: LucideIcon }[] = [
  { action: "complete", label: "Complete", icon: CheckCircle2 },
  { action: "postpone", label: "Brain", icon: BrainCircuit },
  { action: "blocked", label: "Blocked", icon: Ban },
  { action: "note", label: "Note", icon: MessageSquareText },
  { action: "skip", label: "Skip", icon: SkipForward },
];

function MetaRow({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: string }) {
  return (
    <div className="flex items-center gap-2 rounded-xl border bg-secondary/30 px-3 py-2">
      <Icon className="h-4 w-4 text-muted-foreground" aria-hidden />
      <div className="min-w-0">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          {label}
        </div>
        <div className="truncate text-sm text-foreground">{value}</div>
      </div>
    </div>
  );
}

function formatEventTime(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function fallbackSuggestionDueAt(task: Task): string {
  const now = new Date();
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(17, 0, 0, 0);

  if (!task.dueAt) return tomorrow.toISOString();

  const currentDue = new Date(task.dueAt);
  if (Number.isNaN(currentDue.getTime())) return tomorrow.toISOString();

  const todayStart = new Date(now);
  todayStart.setHours(0, 0, 0, 0);
  const dueStart = new Date(currentDue);
  dueStart.setHours(0, 0, 0, 0);

  if (dueStart.getTime() <= todayStart.getTime()) {
    tomorrow.setHours(currentDue.getHours(), currentDue.getMinutes(), 0, 0);
    return tomorrow.toISOString();
  }

  currentDue.setDate(currentDue.getDate() + 1);
  return currentDue.toISOString();
}

function formatSuggestionDueAt(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function buildSuggestionChanges(task: Task, dueAt: string, label?: string, status?: Task["status"]): ProposalChange[] {
  return [
    {
      type: "task_patch",
      taskId: task.id,
      label: label || `Move task to ${formatSuggestionDueAt(dueAt)}`,
      patch: { dueAt, status },
    },
  ];
}

function hasScheduleIntent(note?: string): boolean {
  if (!note) return true;
  return /\b(postpone|reschedule|re[-\s]?schedule|move|delay|defer|tomorrow|today|next|later|due|time|slot|morning|afternoon|evening|night|\d{1,2}\s*(am|pm))\b/i.test(
    note,
  );
}

function shouldReactivateTask(task: Task, note?: string): boolean {
  if (task.status === "skipped") return true;
  if (task.status === "blocked") {
    return /\b(unblock|unblocked|resume|restart|not blocked|no longer blocked|clear blocker)\b/i.test(note ?? "");
  }
  return false;
}

function isPriority(value: unknown): value is Task["priority"] {
  return value === "High" || value === "Medium" || value === "Low";
}

function normalizePersonName(value: string | null | undefined): string {
  return (value ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function requestedAssigneeFromNote(
  note: string | undefined,
  context: ReturnType<typeof useBrainContext>,
): { id: string | null; name: string } | null {
  const normalizedNote = normalizePersonName(note);
  if (!normalizedNote || !/\b(assign|assignee|owner|to)\b/.test(normalizedNote)) return null;
  if (/\b(sanjeet|unassign|unassigned)\b/.test(normalizedNote)) return { id: null, name: "Sanjeet" };

  const people = context.people ?? [];
  for (const person of people) {
    const name = normalizePersonName(person.name);
    if (name && (normalizedNote.includes(name) || name.includes(normalizedNote))) {
      return { id: person.id, name: person.name };
    }
  }
  return null;
}

export function TaskDetailSheet() {
  const submitLock = useRef(false);
  const [localSubmitting, setLocalSubmitting] = useState(false);
  const selectedTaskId = useUiStore((s) => s.selectedTaskId);
  const sheetView = useUiStore((s) => s.sheetView);
  const activeAction = useUiStore((s) => s.activeAction);
  const actionNote = useUiStore((s) => s.actionNote);
  const closeSheet = useUiStore((s) => s.closeSheet);
  const beginAction = useUiStore((s) => s.beginAction);
  const backToDetails = useUiStore((s) => s.backToDetails);
  const setActionNote = useUiStore((s) => s.setActionNote);

  const { data: task, isLoading } = useTask(selectedTaskId);
  const { data: events } = useTaskEvents(selectedTaskId);

  const complete = useCompleteTask();
  const block = useBlockTask();
  const skip = useSkipTask();
  const addNote = useAddTaskNote();
  const createProposal = useCreateProposal();
  const context = useBrainContext();

  const open = !!selectedTaskId;
  const submitting =
    localSubmitting ||
    complete.isPending ||
    block.isPending ||
    skip.isPending ||
    addNote.isPending ||
    createProposal.isPending;

  async function handleSubmit() {
    if (!task || !activeAction) return;
    if (submitLock.current) return;
    submitLock.current = true;
    setLocalSubmitting(true);
    const note = actionNote.trim() || undefined;
    try {
      switch (activeAction) {
        case "complete":
          await complete.mutateAsync({ id: task.id, note });
          toast.success("Task completed. Progress updated.");
          break;
        case "blocked":
          await block.mutateAsync({ id: task.id, note });
          toast.success("Marked as blocked.");
          break;
        case "skip":
          await skip.mutateAsync({ id: task.id, note });
          toast.success("Task skipped.");
          break;
        case "note":
          if (!note) {
            toast.error("Add a note first.");
            return;
          }
          await addNote.mutateAsync({ id: task.id, note });
          toast.success("Note added to the timeline.");
          break;
        case "postpone": {
          if (!note) {
            toast.error("Tell Brain what to adjust first.");
            return;
          }
          // Ask the Brain for a task-aware suggestion; fall back to a concrete
          // tomorrow patch so this path still creates an actionable approval card.
          const fallbackDueAt = fallbackSuggestionDueAt(task);
          const scheduleIntent = hasScheduleIntent(note);
          const requestedAssignee = requestedAssigneeFromNote(note, context);
          let proposal = {
            title: `Suggestion: ${task.title}`,
            reason: note ?? "Requested from the task sheet.",
            changes: requestedAssignee
              ? ([
                  {
                    type: "task_patch",
                    taskId: task.id,
                    label: `Change owner to ${requestedAssignee.name}`,
                    patch: {
                      assigneeId: requestedAssignee.id,
                    },
                  },
                ] satisfies ProposalChange[])
              : scheduleIntent
              ? buildSuggestionChanges(
                  task,
                  fallbackDueAt,
                  undefined,
                  shouldReactivateTask(task, note) ? "todo" : undefined,
                )
              : ([
                  {
                    type: "task_patch",
                    taskId: task.id,
                    label: "Add this context to the task details",
                    patch: {
                      description: [task.description, note].filter(Boolean).join("\n\n"),
                    },
                  },
                ] satisfies ProposalChange[]),
          };
          if (brainConfigured) {
            try {
              const r = await fetchReschedule(
                {
                  id: task.id,
                  title: task.title,
                  description: task.description,
                  status: task.status,
                  priority: task.priority,
                  effort: task.effort,
                  area: task.area,
                  due: task.due,
                  dueAt: task.dueAt,
                  project: task.project,
                  stream: task.stream,
                  owner: task.owner,
                  assigneeId: task.assigneeId ?? null,
                },
                note ?? "",
                context,
              );
              const patch = r.taskPatch ?? (r.dueAt ? { dueAt: r.dueAt } : null);
              if (patch || r?.changes?.length) {
                const patchDueAt = patch?.dueAt ?? r.dueAt ?? (scheduleIntent ? fallbackDueAt : undefined);
                const patchStatus = patch?.status ?? (patchDueAt && shouldReactivateTask(task, note) ? "todo" : undefined);
                const structuredPatch: Extract<ProposalChange, { type: "task_patch" }>["patch"] = {};
                if (typeof patch?.title === "string" && patch.title.trim()) structuredPatch.title = patch.title.trim();
                if (typeof patch?.description === "string") structuredPatch.description = patch.description;
                if (patchStatus) structuredPatch.status = patchStatus;
                if (isPriority(patch?.priority)) structuredPatch.priority = patch.priority;
                if (patchDueAt !== undefined) structuredPatch.dueAt = patchDueAt;
                if (typeof patch?.effortMinutes === "number") structuredPatch.effortMinutes = patch.effortMinutes;
                if (patch && Object.prototype.hasOwnProperty.call(patch, "assigneeId")) {
                  structuredPatch.assigneeId = patch.assigneeId ?? null;
                }
                if (Array.isArray(patch?.tags)) structuredPatch.tags = patch.tags;
                if (Object.keys(structuredPatch).length > 0) {
                  const structuredChange: ProposalChange = {
                    type: "task_patch",
                    taskId: task.id,
                    label:
                      r.changes?.[0] ??
                      (patchDueAt ? `Update task to ${formatSuggestionDueAt(patchDueAt)}` : "Apply Brain task refinement"),
                    patch: structuredPatch,
                  };
                  proposal = {
                    title: r.title || `Suggestion: ${task.title}`,
                    reason: r.reason || note || "Brain suggested a task update.",
                    changes: [structuredChange, ...(r.changes ?? []).slice(1)],
                  };
                }
              }
            } catch {
              // Brain offline — keep the generic proposal.
            }
          }
          await createProposal.mutateAsync(proposal);
          toast.success("Brain suggestion created. Review it in Brain Inbox.");
          break;
        }
      }
      closeSheet();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Action failed.");
    } finally {
      submitLock.current = false;
      setLocalSubmitting(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={(next) => !next && closeSheet()}>
      <SheetContent
        side="bottom"
        className="h-[88svh] max-h-[88svh] min-h-0 p-0"
        hideClose
        swipeToClose
        onSwipeClose={closeSheet}
      >
        {isLoading || !task ? (
          <div className="space-y-3 p-5">
            <Skeleton className="h-6 w-2/3" />
            <Skeleton className="h-20 w-full rounded-xl" />
            <Skeleton className="h-10 w-full rounded-xl" />
          </div>
        ) : sheetView === "action-form" && activeAction ? (
          <>
            <div className="border-b px-5 py-4">
              <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                {task.area}
              </div>
              <h2 className="text-base font-semibold text-foreground">{task.title}</h2>
            </div>
            <TaskActionForm
              task={task}
              action={activeAction}
              note={actionNote}
              onNoteChange={setActionNote}
              onBack={backToDetails}
              onSubmit={handleSubmit}
              submitting={submitting}
            />
          </>
        ) : (
          <>
            <div className="sticky top-0 z-10 border-b bg-card/95 px-5 py-4 backdrop-blur">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                    {task.area}
                    {task.stream ? ` · ${task.stream}` : ""}
                  </div>
                  <h2 className="text-lg font-semibold tracking-tight text-foreground">
                    {task.title}
                  </h2>
                </div>
                <StatusBadge status={task.status} />
              </div>
            </div>

            <ScrollArea className="min-h-0 flex-1">
              <div className="space-y-4 px-5 py-4">
                <div className="grid grid-cols-2 gap-2">
                  {task.project && <MetaRow icon={Layers} label="Project" value={task.project} />}
                  <MetaRow icon={Flag} label="Priority" value={task.priority} />
                  {task.due && <MetaRow icon={CalendarClock} label="Due" value={task.due} />}
                  {task.time && <MetaRow icon={Clock3} label="Time" value={task.time} />}
                  {task.effort && <MetaRow icon={Timer} label="Effort" value={task.effort} />}
                  <MetaRow icon={UserRound} label="Owner" value={task.owner} />
                </div>

                {task.goal && (
                  <div className="flex items-center gap-2 rounded-xl border border-primary/20 bg-blue-50/60 px-3 py-2.5">
                    <Target className="h-4 w-4 text-orbit-primary" aria-hidden />
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-orbit-primary">
                        Linked goal
                      </div>
                      <div className="text-sm text-foreground">{task.goal}</div>
                    </div>
                  </div>
                )}

                {task.blocker && (
                  <div className="rounded-xl border border-destructive/30 bg-red-50 px-3 py-2.5 text-sm text-orbit-urgent">
                    <span className="font-semibold">Blocked:</span> {task.blocker}
                  </div>
                )}

                {task.description && (
                  <div>
                    <div className="mb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                      Notes
                    </div>
                    <p className="whitespace-pre-wrap rounded-xl border bg-secondary/30 px-3 py-2.5 text-sm leading-relaxed text-foreground">
                      {task.description}
                    </p>
                  </div>
                )}

                <div>
                  <div className="mb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                    Timeline
                  </div>
                  {events && events.length > 0 ? (
                    <ol className="space-y-2">
                      {events.map((ev) => (
                        <li key={ev.id} className="flex gap-2.5 rounded-xl border bg-card px-3 py-2">
                          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" aria-hidden />
                          <div className="min-w-0">
                            <div className="text-sm font-medium capitalize text-foreground">
                              {ev.eventType.replace(/_/g, " ")}
                            </div>
                            {ev.note && <p className="text-xs text-muted-foreground">{ev.note}</p>}
                            <div className="text-[11px] text-muted-foreground">
                              {formatEventTime(ev.createdAt)} · {attributionLabel(ev, ev.source)}
                            </div>
                          </div>
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <p className="rounded-xl border border-dashed px-3 py-3 text-xs text-muted-foreground">
                      No activity yet. Actions you take will appear here.
                    </p>
                  )}
                </div>
              </div>
            </ScrollArea>

            <div className="sticky bottom-0 z-10 grid grid-cols-5 gap-1.5 border-t bg-card/95 px-3 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur">
              {ACTIONS.map(({ action, label, icon: Icon }) => (
                <button
                  key={action}
                  type="button"
                  onClick={() => beginAction(action)}
                  className={cn(
                    "flex flex-col items-center gap-1 rounded-xl border bg-card px-1 py-2 text-[11px] font-medium text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    action === "blocked" && "text-orbit-urgent",
                    action === "complete" && "text-orbit-done",
                  )}
                >
                  <Icon className="h-4 w-4" aria-hidden />
                  {label}
                </button>
              ))}
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
