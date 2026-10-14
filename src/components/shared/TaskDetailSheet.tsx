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
import { Link } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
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
  useStartTask,
  useRequestTaskReview,
  useApproveTaskReview,
  useSendBackTask,
  useUpdateTaskFields,
  useAddTaskNote,
} from "@/hooks/useTasks";
import { useProjects } from "@/hooks/useProjects";
import { useGoals } from "@/hooks/useGoals";
import { usePeople } from "@/hooks/usePeople";
import { useWorkspaceOwnerId } from "@/hooks/useOrbitSession";
import { useCreateProposal } from "@/hooks/useBrainProposals";
import { brainConfigured, fetchReschedule } from "@/lib/brain";
import { useBrainContext } from "@/features/assistant/useBrainContext";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { TaskActionForm } from "@/components/shared/TaskActionForm";
import { EntityShareActions } from "@/components/shared/EntityShareActions";
import { isOwnerLike } from "@/lib/team";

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

function toDateInput(iso?: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function toTimeInput(iso?: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

function combineDateTime(dateValue: string, timeValue: string): string | null {
  if (!dateValue) return null;
  const [year, month, day] = dateValue.split("-").map(Number);
  const [hour = 17, minute = 0] = (timeValue || "17:00").split(":").map(Number);
  const date = new Date(year, month - 1, day, hour, minute, 0, 0);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function TaskFieldEditor({ task, canFinalize }: { task: Task; canFinalize: boolean }) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<Task["status"]>(task.status);
  const [priority, setPriority] = useState<Task["priority"]>(task.priority);
  const [dateValue, setDateValue] = useState(toDateInput(task.dueAt));
  const [timeValue, setTimeValue] = useState(toTimeInput(task.dueAt) || "17:00");
  const [effort, setEffort] = useState(task.effortMinutes ? String(task.effortMinutes) : "");
  const [projectId, setProjectId] = useState(task.projectId ?? "");
  const [goalId, setGoalId] = useState(task.goalId ?? "");
  const [contributesToGoal, setContributesToGoal] = useState(task.contributesToGoal ?? true);
  const [assigneeId, setAssigneeId] = useState(task.assigneeId ?? "");
  const updateFields = useUpdateTaskFields();
  const { data: projects } = useProjects();
  const { data: goals } = useGoals();
  const { data: people } = usePeople();

  useEffect(() => {
    setStatus(task.status);
    setPriority(task.priority);
    setDateValue(toDateInput(task.dueAt));
    setTimeValue(toTimeInput(task.dueAt) || "17:00");
    setEffort(task.effortMinutes ? String(task.effortMinutes) : "");
    setProjectId(task.projectId ?? "");
    setGoalId(task.goalId ?? "");
    setContributesToGoal(task.contributesToGoal ?? true);
    setAssigneeId(task.assigneeId ?? "");
  }, [task]);

  async function save() {
    const selectedProject = projects?.find((project) => project.id === projectId);
    const effortMinutes = effort.trim() ? Number(effort) : null;
    try {
      await updateFields.mutateAsync({
        id: task.id,
        changes: {
          status,
          priority,
          dueAt: combineDateTime(dateValue, timeValue),
          effortMinutes: Number.isFinite(effortMinutes) ? effortMinutes : null,
          projectId: projectId || null,
          streamId: selectedProject?.streamId ?? task.streamId ?? null,
          goalId: goalId || null,
          contributesToGoal: goalId ? contributesToGoal : true,
          assigneeId: assigneeId || null,
        },
        note: "Task fields updated from detail sheet.",
      });
      toast.success("Task fields updated.");
      setOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't update task fields.");
    }
  }

  return (
    <div className="rounded-2xl border bg-card p-3">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center justify-between text-left text-sm font-semibold text-foreground"
      >
        Edit task fields
        <span className="text-xs font-medium text-muted-foreground">{open ? "Hide" : "Change"}</span>
      </button>
      {open && (
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-xs font-medium text-muted-foreground">
            Status
            <select className="h-10 w-full rounded-xl border bg-card px-3 text-sm text-foreground" value={status} onChange={(event) => setStatus(event.target.value as Task["status"])}>
              <option value="todo">To do</option>
              <option value="progress">In progress</option>
              <option value="review">In review</option>
              <option value="blocked">Blocked</option>
                  {canFinalize && <option value="done">Done</option>}
                  {canFinalize && <option value="skipped">Skipped</option>}
            </select>
          </label>
          {goalId && (
            <label className="flex min-h-10 items-center gap-2 rounded-xl border bg-secondary/30 px-3 text-xs font-medium text-foreground sm:col-span-2">
              <input type="checkbox" checked={contributesToGoal} onChange={(event) => setContributesToGoal(event.target.checked)} />
              Count this task toward goal progress
            </label>
          )}
          <label className="space-y-1 text-xs font-medium text-muted-foreground">
            Priority
            <select className="h-10 w-full rounded-xl border bg-card px-3 text-sm text-foreground" value={priority} onChange={(event) => setPriority(event.target.value as Task["priority"])}>
              <option value="High">High</option>
              <option value="Medium">Medium</option>
              <option value="Low">Low</option>
            </select>
          </label>
          <label className="space-y-1 text-xs font-medium text-muted-foreground">
            Due date
            <input className="h-10 w-full rounded-xl border bg-card px-3 text-sm text-foreground" type="date" value={dateValue} onChange={(event) => setDateValue(event.target.value)} />
          </label>
          <label className="space-y-1 text-xs font-medium text-muted-foreground">
            Time
            <input className="h-10 w-full rounded-xl border bg-card px-3 text-sm text-foreground" type="time" value={timeValue} onChange={(event) => setTimeValue(event.target.value)} />
          </label>
          <label className="space-y-1 text-xs font-medium text-muted-foreground">
            Effort minutes
            <input className="h-10 w-full rounded-xl border bg-card px-3 text-sm text-foreground" type="number" min="0" step="5" value={effort} onChange={(event) => setEffort(event.target.value)} placeholder="45" />
          </label>
          <label className="space-y-1 text-xs font-medium text-muted-foreground">
            Worker
            <select className="h-10 w-full rounded-xl border bg-card px-3 text-sm text-foreground" value={assigneeId} onChange={(event) => setAssigneeId(event.target.value)}>
              <option value="">Unassigned / Sanjeet</option>
              {(people ?? []).map((person) => (
                <option key={person.id} value={person.id}>
                  {person.name}{person.kind === "agent" ? " (agent)" : ""}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-xs font-medium text-muted-foreground">
            Project
            <select className="h-10 w-full rounded-xl border bg-card px-3 text-sm text-foreground" value={projectId} onChange={(event) => setProjectId(event.target.value)}>
              <option value="">No project</option>
              {(projects ?? []).map((project) => (
                <option key={project.id} value={project.id}>{project.name}</option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-xs font-medium text-muted-foreground">
            Goal
            <select className="h-10 w-full rounded-xl border bg-card px-3 text-sm text-foreground" value={goalId} onChange={(event) => setGoalId(event.target.value)}>
              <option value="">No goal</option>
              {(goals ?? []).map((goal) => (
                <option key={goal.id} value={goal.id}>{goal.title}</option>
              ))}
            </select>
          </label>
          <div className="flex gap-2 sm:col-span-2">
            <button type="button" onClick={save} disabled={updateFields.isPending} className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50">
              {updateFields.isPending ? "Saving..." : "Save changes"}
            </button>
            <button type="button" onClick={() => setOpen(false)} className="rounded-xl border px-4 py-2 text-sm font-semibold text-foreground">
              Cancel
            </button>
          </div>
        </div>
      )}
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
  const start = useStartTask();
  const requestReview = useRequestTaskReview();
  const approveReview = useApproveTaskReview();
  const sendBack = useSendBackTask();
  const addNote = useAddTaskNote();
  const createProposal = useCreateProposal();
  const context = useBrainContext();
  const session = useWorkspaceOwnerId();

  const open = !!selectedTaskId;
  const submitting =
    localSubmitting ||
    complete.isPending ||
    block.isPending ||
    skip.isPending ||
    start.isPending ||
    requestReview.isPending ||
    approveReview.isPending ||
    sendBack.isPending ||
    addNote.isPending ||
    createProposal.isPending;
  const canApproveReview = session.canFinalizeTasks || isOwnerLike(session.role, session.ownerId === session.currentUserId);

  async function handleStart() {
    if (!task) return;
    try {
      await start.mutateAsync({ id: task.id, note: "Work started." });
      toast.success("Task moved to in progress.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't start the task.");
    }
  }

  async function handleApproveReview() {
    if (!task) return;
    try {
      await approveReview.mutateAsync({ task, note: "Owner approved the review request." });
      toast.success(task.reviewRequestedAction === "skip" ? "Skip approved." : "Completion approved.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't approve review.");
    }
  }

  async function handleSendBack() {
    if (!task) return;
    try {
      await sendBack.mutateAsync({ id: task.id, note: "Sent back for more work." });
      toast.success("Sent back to in progress.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't send the task back.");
    }
  }

  async function handleSubmit() {
    if (!task || !activeAction) return;
    if (submitLock.current) return;
    submitLock.current = true;
    setLocalSubmitting(true);
    const note = actionNote.trim() || undefined;
    try {
      switch (activeAction) {
        case "complete":
          if (task.assigneeId && !canApproveReview) {
            await requestReview.mutateAsync({ id: task.id, action: "complete", note });
            toast.success("Completion sent for owner review.");
          } else {
            await complete.mutateAsync({ id: task.id, note });
            toast.success("Task completed. Progress updated.");
          }
          break;
        case "blocked":
          await block.mutateAsync({ id: task.id, note });
          toast.success("Marked as blocked.");
          break;
        case "skip":
          if (task.assigneeId && !canApproveReview) {
            await requestReview.mutateAsync({ id: task.id, action: "skip", note });
            toast.success("Skip request sent for owner review.");
          } else {
            await skip.mutateAsync({ id: task.id, note });
            toast.success("Task skipped.");
          }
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
                    label: `Change worker to ${requestedAssignee.name}`,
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
        accessibleTitle={task?.title || "Task details"}
        accessibleDescription="Review task details and perform an allowed task action."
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
                {task.publicId} · {task.area}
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
                    {task.publicId} · {task.area}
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
                <EntityShareActions publicId={task.publicId} title={task.title} path={`/tasks/${task.publicId}`} />
                <div className="grid grid-cols-2 gap-2">
                  {task.project && <MetaRow icon={Layers} label="Project" value={task.project} />}
                  <MetaRow icon={Flag} label="Priority" value={task.priority} />
                  {task.due && <MetaRow icon={CalendarClock} label="Due" value={task.due} />}
                  {task.time && <MetaRow icon={Clock3} label="Time" value={task.time} />}
                  {task.effort && <MetaRow icon={Timer} label="Effort" value={task.effort} />}
                  <MetaRow icon={UserRound} label="Worker" value={task.owner} />
                </div>

                {(task.status === "review" || task.status === "todo" || task.status === "blocked") && (
                  <div className="rounded-2xl border bg-card p-3">
                    {task.status === "review" ? (
                      <div className="space-y-3">
                        <div>
                          <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-purple-700">
                            Waiting for owner review
                          </div>
                          <p className="mt-1 text-sm text-muted-foreground">
                            {task.owner} requested {task.reviewRequestedAction === "skip" ? "skip approval" : "completion approval"}.
                            {task.reviewNote ? ` ${task.reviewNote}` : ""}
                          </p>
                        </div>
                        {canApproveReview ? (
                          <div className="flex flex-wrap gap-2">
                            <button type="button" onClick={handleApproveReview} disabled={submitting} className="rounded-xl bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50">
                              Approve
                            </button>
                            <button type="button" onClick={handleSendBack} disabled={submitting} className="rounded-xl border px-3 py-2 text-sm font-semibold text-foreground disabled:opacity-50">
                              Send back
                            </button>
                          </div>
                        ) : (
                          <p className="text-xs text-muted-foreground">Owner approval is required before this task becomes final.</p>
                        )}
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Execution</div>
                          <p className="text-sm text-muted-foreground">Move this task into active work when someone starts it.</p>
                        </div>
                        <button type="button" onClick={handleStart} disabled={submitting} className="shrink-0 rounded-xl border px-3 py-2 text-sm font-semibold text-foreground disabled:opacity-50">
                          Start
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <TaskFieldEditor task={task} canFinalize={canApproveReview} />

                {task.goal && (
                  <Link to={task.goalPublicId ? `/goals/${task.goalPublicId}` : task.goalId ? `/goals/${task.goalId}` : "#"} className="flex items-center gap-2 rounded-xl border border-primary/20 bg-blue-50/60 px-3 py-2.5 transition-colors hover:border-primary/40">
                    <Target className="h-4 w-4 text-orbit-primary" aria-hidden />
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-orbit-primary">
                        Linked goal
                      </div>
                      <div className="text-sm text-foreground">{task.goal}</div>
                    </div>
                  </Link>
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
