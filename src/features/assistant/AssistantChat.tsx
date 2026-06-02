import { useRef, useState, type FormEvent } from "react";
import { Send, Sparkles, WifiOff } from "lucide-react";
import { toast } from "sonner";

import { Sheet, SheetContent } from "@/components/ui/sheet";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";
import type { AssistantMessage } from "@/types/assistant";
import type { TaskArea } from "@/types/domain";
import { useUiStore } from "@/store/uiStore";
import { useCreateTask } from "@/hooks/useTasks";
import { aiChat, brainConfigured, BrainUnavailableError, type ChatTurn } from "@/lib/brain";
import { useBrainContext } from "@/features/assistant/useBrainContext";
import { TaskDraftCard } from "@/features/assistant/TaskDraftCard";
import { WorkoutDraftCard } from "@/features/assistant/WorkoutDraftCard";
import { RescheduleDraftCard } from "@/features/assistant/RescheduleDraftCard";

const INTRO: AssistantMessage = {
  id: "intro",
  role: "assistant",
  text: "Hey — tell me what's on your mind. Describe a task (\"fix the payment retry bug, high priority, by tomorrow\") or log a workout (\"chest day — bench 35×8,8,6\") and I'll draft it for you to confirm.",
};

export function AssistantChat() {
  const open = useUiStore((s) => s.assistantOpen);
  const close = useUiStore((s) => s.closeAssistant);
  const context = useBrainContext();

  const [messages, setMessages] = useState<AssistantMessage[]>([INTRO]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [offline, setOffline] = useState(!brainConfigured);
  const idRef = useRef(1);
  const nextId = () => `m${idRef.current++}`;

  async function send(text: string) {
    const trimmed = text.trim();
    if (!trimmed || busy) return;

    const userMsg: AssistantMessage = { id: nextId(), role: "user", text: trimmed };
    const pendingId = nextId();
    const history: ChatTurn[] = [...messages, userMsg]
      .filter((m) => m.id !== "intro")
      .map((m) => ({ role: m.role, content: m.text }));

    setMessages((prev) => [...prev, userMsg, { id: pendingId, role: "assistant", text: "", pending: true }]);
    setInput("");
    setBusy(true);

    try {
      const res = await aiChat(history, context);
      setOffline(false);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === pendingId ? { ...m, text: res.reply, drafts: res.drafts, pending: false } : m,
        ),
      );
    } catch (err) {
      if (err instanceof BrainUnavailableError) {
        setOffline(true);
        setMessages((prev) => prev.filter((m) => m.id !== pendingId));
      } else {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === pendingId
              ? { ...m, text: err instanceof Error ? err.message : "Something went wrong.", pending: false }
              : m,
          ),
        );
      }
    } finally {
      setBusy(false);
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    void send(input);
  }

  return (
    <Sheet open={open} onOpenChange={(next) => !next && close()}>
      <SheetContent side="right" className="flex w-full flex-col p-0 sm:max-w-md" hideClose>
        <div className="flex items-center justify-between gap-2 border-b px-5 py-4">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-orbit-primary" aria-hidden />
            <h2 className="text-base font-semibold text-foreground">Orbit Brain</h2>
          </div>
          <Button variant="ghost" size="sm" onClick={close}>
            Done
          </Button>
        </div>

        <ScrollArea className="flex-1">
          <div className="space-y-3 px-4 py-4">
            {messages.map((m) => (
              <MessageBlock key={m.id} message={m} />
            ))}

            {offline && <OfflineNotice onRetry={() => setOffline(!brainConfigured)} />}
          </div>
        </ScrollArea>

        <form
          onSubmit={onSubmit}
          className="flex items-center gap-2 border-t bg-card/95 px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur"
        >
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={offline ? "Assistant offline — try again…" : "Describe a task or workout…"}
            className="rounded-full"
            disabled={busy}
            autoFocus
          />
          <Button type="submit" size="icon" className="shrink-0 rounded-full" aria-label="Send" disabled={busy}>
            <Send className="h-4 w-4" />
          </Button>
        </form>
      </SheetContent>
    </Sheet>
  );
}

function MessageBlock({ message }: { message: AssistantMessage }) {
  const isUser = message.role === "user";
  const drafts = message.drafts;
  const hasDrafts =
    !!drafts && (drafts.tasks.length > 0 || drafts.workouts.length > 0 || drafts.reschedules.length > 0);

  return (
    <div className="space-y-2">
      <div className={cn("flex", isUser ? "justify-end" : "justify-start")}>
        <div
          className={cn(
            "max-w-[85%] rounded-2xl px-3.5 py-2 text-sm",
            isUser ? "bg-primary text-primary-foreground" : "border bg-card text-foreground",
          )}
        >
          {message.pending ? <TypingDots /> : <p className="whitespace-pre-wrap">{message.text}</p>}
        </div>
      </div>

      {hasDrafts && (
        <div className="space-y-2">
          {drafts!.tasks.map((d, i) => <TaskDraftCard key={`t${i}`} draft={d} />)}
          {drafts!.workouts.map((d, i) => <WorkoutDraftCard key={`w${i}`} draft={d} />)}
          {drafts!.reschedules.map((d, i) => <RescheduleDraftCard key={`r${i}`} draft={d} />)}
        </div>
      )}
    </div>
  );
}

function TypingDots() {
  return (
    <span className="flex gap-1 py-1" aria-label="Assistant is typing">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted-foreground/60"
          style={{ animationDelay: `${i * 0.15}s` }}
        />
      ))}
    </span>
  );
}

/** Shown when the Brain server is unreachable: a retry + a minimal manual add so the
 *  owner is never fully blocked from capturing. */
function OfflineNotice({ onRetry }: { onRetry: () => void }) {
  const create = useCreateTask();
  const [title, setTitle] = useState("");
  const [area, setArea] = useState<TaskArea>("Work");

  async function add() {
    if (!title.trim()) return;
    try {
      await create.mutateAsync({ title: title.trim(), area, due: "today" });
      toast.success("Task added.");
      setTitle("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't add the task.");
    }
  }

  return (
    <div className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50/60 p-3">
      <div className="flex items-center gap-2 text-sm font-medium text-amber-800">
        <WifiOff className="h-4 w-4" aria-hidden />
        Assistant offline
      </div>
      <p className="text-xs text-amber-800/80">
        Can't reach the Brain server. Start it on the OpenClaw machine, or add a task manually below.
      </p>
      <div className="space-y-2">
        <Input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Quick task title…"
          className="bg-card text-sm"
        />
        <div className="flex items-center gap-2">
          <ToggleGroup type="single" value={area} onValueChange={(v) => v && setArea(v as TaskArea)} size="sm">
            <ToggleGroupItem value="Work">Work</ToggleGroupItem>
            <ToggleGroupItem value="Personal">Personal</ToggleGroupItem>
          </ToggleGroup>
          <Button size="sm" onClick={add} disabled={create.isPending || !title.trim()}>
            Add
          </Button>
          <Button size="sm" variant="ghost" onClick={onRetry} className="ml-auto">
            Retry
          </Button>
        </div>
      </div>
    </div>
  );
}
