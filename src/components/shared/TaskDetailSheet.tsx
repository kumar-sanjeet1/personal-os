import {
  Ban,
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
import type { LucideIcon } from "lucide-react";
import { toast } from "sonner";

import { Sheet, SheetContent } from "@/components/ui/sheet";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { PRIORITY_STYLES } from "@/lib/tokens";
import type { TaskAction } from "@/types/domain";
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
  { action: "postpone", label: "Postpone", icon: CalendarClock },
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

export function TaskDetailSheet() {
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
    complete.isPending ||
    block.isPending ||
    skip.isPending ||
    addNote.isPending ||
    createProposal.isPending;

  async function handleSubmit() {
    if (!task || !activeAction) return;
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
          // Ask the Brain for a recovery-aware reschedule; fall back to a generic
          // proposal when the AI server is offline so the action never blocks.
          let proposal = {
            title: `Reschedule: ${task.title}`,
            reason: note ?? "Requested from the task sheet.",
            changes: ["Propose a new time for this task"],
          };
          if (brainConfigured) {
            try {
              const r = await fetchReschedule(
                { id: task.id, title: task.title, area: task.area, due: task.due, project: task.project },
                note ?? "",
                context,
              );
              if (r?.changes?.length) {
                proposal = { title: r.title, reason: r.reason, changes: r.changes };
              }
            } catch {
              // Brain offline — keep the generic proposal.
            }
          }
          await createProposal.mutateAsync(proposal);
          toast.success("Reschedule proposed. Review it in Brain Inbox.");
          break;
        }
      }
      closeSheet();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Action failed.");
    }
  }

  return (
    <Sheet open={open} onOpenChange={(next) => !next && closeSheet()}>
      <SheetContent side="bottom" className="max-h-[88svh] p-0" hideClose>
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

            <ScrollArea className="flex-1">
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
                              {formatEventTime(ev.createdAt)} · {ev.source}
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
