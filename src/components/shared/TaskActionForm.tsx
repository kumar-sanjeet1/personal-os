import { ArrowLeft } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { Task, TaskAction, TaskPriority } from "@/types/domain";

const ACTION_META: Record<
  TaskAction,
  { verb: string; pendingVerb?: string; placeholder: string; destructive?: boolean; requiresNote?: boolean }
> = {
  complete: { verb: "Complete", placeholder: "Optional: what was the outcome?" },
  postpone: {
    verb: "Create suggestion",
    pendingVerb: "Asking Brain…",
    placeholder:
      "Tell Brain what to adjust: postpone, improve title/details, change priority, add context, or reshape this task.",
    requiresNote: true,
  },
  skip: { verb: "Skip", placeholder: "Optional: why skip this?" },
  blocked: { verb: "Mark blocked", placeholder: "What's blocking this?", destructive: true },
  note: { verb: "Save note", placeholder: "Add a note to the timeline…" },
};

const BRAIN_SUGGESTIONS = [
  "Change priority to High.",
  "Move due date/time to tomorrow 7 PM.",
  "Set effort to 30 minutes.",
  "Improve title and description.",
];

export function TaskActionForm({
  task,
  action,
  note,
  onNoteChange,
  onBack,
  onSubmit,
  submitting,
}: {
  task: Task;
  action: TaskAction;
  note: string;
  onNoteChange: (note: string) => void;
  onBack: () => void;
  onSubmit: () => void;
  submitting: boolean;
}) {
  const meta = ACTION_META[action];
  const disabled = submitting || (meta.requiresNote && !note.trim());
  const [priority, setPriority] = useState<"" | TaskPriority>("");
  const [dueLocal, setDueLocal] = useState("");
  const [effort, setEffort] = useState("");
  const [title, setTitle] = useState("");
  const [details, setDetails] = useState("");

  function applySuggestion(text: string) {
    const prefix = note.trim();
    onNoteChange(prefix ? `${prefix}\n${text}` : text);
  }

  function applyStructuredUpdate() {
    const parts: string[] = [];
    if (priority) parts.push(`change priority to ${priority}`);
    if (dueLocal) {
      const due = new Date(dueLocal);
      parts.push(`set due date/time to ${Number.isNaN(due.getTime()) ? dueLocal : due.toISOString()}`);
    }
    if (effort.trim()) parts.push(`set effort to ${effort.trim()} minutes`);
    if (title.trim()) parts.push(`change title to "${title.trim()}"`);
    if (details.trim()) parts.push(`update description/details to "${details.trim()}"`);
    if (parts.length === 0) return;
    applySuggestion(`Please ${parts.join("; ")}. Create a reviewable task update proposal.`);
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div data-swipe-scroll="true" className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-4 sm:px-5">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to task details
        </button>
        <div className="rounded-xl border bg-secondary/40 px-3 py-2 text-sm font-medium text-foreground">
          {task.title}
        </div>
        <Textarea
          autoFocus
          value={note}
          onChange={(e) => onNoteChange(e.target.value)}
          placeholder={meta.placeholder}
          className="min-h-[120px]"
        />
        {action === "postpone" && (
          <div className="space-y-3 rounded-2xl border bg-secondary/30 p-3">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                Structured AI update
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Pick fields here, then Brain will turn them into a reviewable proposal.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-2">
              <label className="space-y-1 text-xs font-medium text-muted-foreground">
                Priority
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as "" | TaskPriority)}
                  className="h-10 w-full rounded-xl border border-input bg-card px-3 text-sm text-foreground"
                >
                  <option value="">No change</option>
                  <option value="High">High</option>
                  <option value="Medium">Medium</option>
                  <option value="Low">Low</option>
                </select>
              </label>
              <label className="space-y-1 text-xs font-medium text-muted-foreground">
                Effort minutes
                <Input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={effort}
                  onChange={(e) => setEffort(e.target.value)}
                  placeholder={task.effort || "30"}
                  className="bg-card"
                />
              </label>
              <label className="space-y-1 text-xs font-medium text-muted-foreground min-[360px]:col-span-2">
                Due date and time
                <Input
                  type="datetime-local"
                  value={dueLocal}
                  onChange={(e) => setDueLocal(e.target.value)}
                  className="bg-card"
                />
              </label>
              <label className="space-y-1 text-xs font-medium text-muted-foreground min-[360px]:col-span-2">
                Better title
                <Input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={task.title}
                  className="bg-card"
                />
              </label>
              <label className="space-y-1 text-xs font-medium text-muted-foreground min-[360px]:col-span-2">
                Better details
                <Textarea
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  placeholder="Add or replace task context…"
                  className="min-h-[72px] bg-card"
                />
              </label>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={applyStructuredUpdate} className="w-full">
              Add these changes to Brain instruction
            </Button>

            <div className="space-y-1.5">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                Quick AI updates
              </p>
              <div className="flex flex-wrap gap-1.5">
                {BRAIN_SUGGESTIONS.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => applySuggestion(suggestion)}
                    className="rounded-full border bg-card px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:border-primary/30 hover:text-orbit-primary"
                  >
                    {suggestion.replace(/\.$/, "")}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
        {meta.requiresNote && !note.trim() && (
          <p className="text-xs text-muted-foreground">
            Add a short instruction so Brain can make a useful, specific proposal.
          </p>
        )}
      </div>
      <div className="sticky bottom-0 flex gap-2 border-t bg-card/95 px-3 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur sm:px-5 sm:py-4">
        <Button variant="outline" className="flex-1" onClick={onBack} disabled={submitting}>
          Cancel
        </Button>
        <Button
          variant={meta.destructive ? "destructive" : "default"}
          className="flex-1"
          onClick={onSubmit}
          disabled={disabled}
        >
          {submitting ? (meta.pendingVerb ?? "Saving…") : meta.verb}
        </Button>
      </div>
    </div>
  );
}
