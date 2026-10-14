import { BrainCircuit, Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useCreateTask } from "@/hooks/useTasks";
import { useUiStore, type AssistantReference } from "@/store/uiStore";

export function ScopedCaptureBar({
  reference,
  area,
  streamId,
  projectId,
  goalId,
  placeholder,
}: {
  reference: AssistantReference;
  area: "Work" | "Personal";
  streamId?: string | null;
  projectId?: string | null;
  goalId?: string | null;
  placeholder: string;
}) {
  const [title, setTitle] = useState("");
  const createTask = useCreateTask();
  const openChat = useUiStore((s) => s.openChat);

  async function addTask() {
    const clean = title.trim();
    if (!clean) return;
    try {
      await createTask.mutateAsync({
        title: clean,
        area,
        streamId: streamId ?? null,
        projectId: projectId ?? null,
        goalId: goalId ?? null,
        due: "today",
        priority: "Medium",
      });
      setTitle("");
      toast.success("Scoped task added.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't add the task.");
    }
  }

  return (
    <div className="flex items-center gap-2 rounded-2xl border bg-card p-2 shadow-card">
      <Plus className="ml-1 h-4 w-4 shrink-0 text-orbit-primary" aria-hidden />
      <Input
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") void addTask();
        }}
        placeholder={placeholder}
        className="h-10 border-0 bg-transparent px-1 shadow-none focus-visible:ring-0"
      />
      <Button size="sm" onClick={addTask} disabled={createTask.isPending || !title.trim()}>
        Add
      </Button>
      <Button size="sm" variant="outline" onClick={() => openChat(reference)}>
        <BrainCircuit className="h-3.5 w-3.5" aria-hidden />
        Brain
      </Button>
    </div>
  );
}
