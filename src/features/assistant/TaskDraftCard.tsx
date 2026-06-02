import { useState } from "react";
import { Check, ListPlus, X } from "lucide-react";
import { toast } from "sonner";

import type { TaskDraft } from "@/types/assistant";
import type { CapturePayload } from "@/types/forms";
import type { TaskArea, TaskPriority } from "@/types/domain";
import { useCreateTask } from "@/hooks/useTasks";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { DraftShell, ResolvedState } from "@/features/assistant/DraftShell";

type Due = NonNullable<TaskDraft["due"]>;

export function TaskDraftCard({ draft }: { draft: TaskDraft }) {
  const create = useCreateTask();
  const [state, setState] = useState<"draft" | "committed" | "dismissed">("draft");

  const [title, setTitle] = useState(draft.title);
  const [description, setDescription] = useState(draft.description ?? "");
  const [area, setArea] = useState<TaskArea>(draft.area);
  const [due, setDue] = useState<Due>(draft.due ?? (draft.dueAt ? "today" : "backlog"));
  const [priority, setPriority] = useState<TaskPriority>(draft.priority ?? "Medium");

  async function confirm() {
    if (!title.trim()) {
      toast.error("Give the task a title.");
      return;
    }
    const payload: CapturePayload = {
      title: title.trim(),
      description: description.trim() || null,
      area,
      due,
      dueAt: draft.dueAt ?? null,
      streamId: area === "Work" ? (draft.streamId ?? null) : null,
      projectId: draft.projectId ?? null,
      goalId: draft.goalId ?? null,
      priority,
      effortMinutes: draft.effortMinutes ?? null,
      tags: draft.tags ?? [],
    };
    try {
      await create.mutateAsync(payload);
      setState("committed");
      toast.success("Task added.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't add the task.");
    }
  }

  if (state === "committed") return <ResolvedState icon={Check} tone="done" label={`Added “${title.trim()}”`} />;
  if (state === "dismissed") return <ResolvedState icon={X} tone="muted" label="Task draft discarded" />;

  return (
    <DraftShell icon={ListPlus} eyebrow="Task draft">
      <Input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        className="font-medium"
        placeholder="Task title"
      />
      <Textarea
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        placeholder="Add a short description…"
        className="min-h-[56px] text-sm"
      />

      <div className="flex flex-wrap gap-2">
        <ToggleGroup type="single" value={area} onValueChange={(v) => v && setArea(v as TaskArea)} size="sm">
          <ToggleGroupItem value="Work">Work</ToggleGroupItem>
          <ToggleGroupItem value="Personal">Personal</ToggleGroupItem>
        </ToggleGroup>
        <ToggleGroup type="single" value={priority} onValueChange={(v) => v && setPriority(v as TaskPriority)} size="sm">
          <ToggleGroupItem value="High">High</ToggleGroupItem>
          <ToggleGroupItem value="Medium">Med</ToggleGroupItem>
          <ToggleGroupItem value="Low">Low</ToggleGroupItem>
        </ToggleGroup>
      </div>

      <ToggleGroup type="single" value={due} onValueChange={(v) => v && setDue(v as Due)} size="sm">
        <ToggleGroupItem value="today">Today</ToggleGroupItem>
        <ToggleGroupItem value="tomorrow">Tomorrow</ToggleGroupItem>
        <ToggleGroupItem value="backlog">Backlog</ToggleGroupItem>
      </ToggleGroup>

      {(draft.projectId || draft.goalId || (draft.effortMinutes ?? 0) > 0) && (
        <div className="flex flex-wrap gap-1.5">
          {draft.projectId && <Badge variant="neutral">Project linked</Badge>}
          {draft.goalId && <Badge variant="neutral">Goal linked</Badge>}
          {(draft.effortMinutes ?? 0) > 0 && <Badge variant="neutral">~{draft.effortMinutes}m</Badge>}
        </div>
      )}

      <div className="flex gap-2 pt-1">
        <Button variant="ghost" size="sm" onClick={() => setState("dismissed")} disabled={create.isPending}>
          Discard
        </Button>
        <Button size="sm" className="flex-1" onClick={confirm} disabled={create.isPending}>
          {create.isPending ? "Adding…" : "Confirm & add"}
        </Button>
      </div>
    </DraftShell>
  );
}
