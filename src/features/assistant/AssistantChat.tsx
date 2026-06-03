import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { Send, Sparkles, WifiOff } from "lucide-react";
import { toast } from "sonner";

import { Sheet, SheetContent } from "@/components/ui/sheet";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";
import type { AssistantDrafts, OrbitChatMessage } from "@/types/assistant";
import type { TaskArea } from "@/types/domain";
import { useUiStore } from "@/store/uiStore";
import { useCreateTask } from "@/hooks/useTasks";
import { brainApiUrl, brainAuthHeaders, brainConfigured } from "@/lib/brain";
import { useBrainContext } from "@/features/assistant/useBrainContext";
import { TaskDraftCard } from "@/features/assistant/TaskDraftCard";
import { TaskUpdateDraftCard } from "@/features/assistant/TaskUpdateDraftCard";
import { WorkoutDraftCard } from "@/features/assistant/WorkoutDraftCard";
import { RescheduleDraftCard } from "@/features/assistant/RescheduleDraftCard";

const INTRO: OrbitChatMessage = {
  id: "intro",
  role: "assistant",
  parts: [
    {
      type: "text",
      text: "Hey — tell me what's on your mind. Describe a task (\"fix the payment retry bug, high priority, by tomorrow\") or log a workout (\"chest day — bench 35×8,8,6\") and I'll draft it for you to confirm.",
    },
  ],
};

const CHAT_STORAGE_KEY = "orbit.brain.chat.v1";

function textOnlyMessage(message: OrbitChatMessage): OrbitChatMessage {
  return {
    ...message,
    parts: message.parts.filter((part) => part.type === "text"),
  };
}

function readStoredChatMessages(): OrbitChatMessage[] {
  if (typeof window === "undefined") return [INTRO];
  try {
    const raw = window.localStorage.getItem(CHAT_STORAGE_KEY);
    if (!raw) return [INTRO];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [INTRO];
    const stored = parsed.filter((message): message is OrbitChatMessage => {
      if (!message || typeof message !== "object") return false;
      const candidate = message as Partial<OrbitChatMessage>;
      return typeof candidate.id === "string" && (candidate.role === "user" || candidate.role === "assistant") && Array.isArray(candidate.parts);
    });
    return [INTRO, ...stored.filter((message) => message.id !== INTRO.id).map(textOnlyMessage)];
  } catch {
    return [INTRO];
  }
}

function persistChatMessages(messages: OrbitChatMessage[]) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(
    CHAT_STORAGE_KEY,
    JSON.stringify(messages.filter((message) => message.id !== INTRO.id).map(textOnlyMessage).slice(-80)),
  );
}

export function AssistantChat() {
  const open = useUiStore((s) => s.assistantOpen);
  const close = useUiStore((s) => s.closeAssistant);
  const context = useBrainContext();
  const contextRef = useRef(context);
  contextRef.current = context;
  const initialMessages = useMemo(readStoredChatMessages, []);

  const [input, setInput] = useState("");
  const transport = useMemo(
    () =>
      new DefaultChatTransport<OrbitChatMessage>({
        api: brainApiUrl ? `${brainApiUrl}/api/brain/ai-sdk-chat` : "/api/brain/ai-sdk-chat",
        headers: brainAuthHeaders,
        prepareSendMessagesRequest({ messages }) {
          return {
            headers: brainAuthHeaders(),
            body: {
              context: contextRef.current,
              messages: messages.filter((message) => message.id !== INTRO.id),
            },
          };
        },
      }),
    [],
  );

  const { messages, sendMessage, status, error, clearError, setMessages } = useChat<OrbitChatMessage>({
    messages: initialMessages,
    transport,
    onError(err) {
      toast.error(err.message || "Orbit Brain is offline.");
    },
  });

  const busy = status === "submitted" || status === "streaming";
  const offline = !brainConfigured || status === "error";
  const taskContextLoaded = context.sourceStatus?.tasksLoaded ?? false;
  const openCount = context.taskSummary?.open ?? 0;
  const todayCount = context.taskSummary?.dueToday ?? 0;

  useEffect(() => {
    persistChatMessages(messages);
  }, [messages]);

  async function send(text: string) {
    const trimmed = text.trim();
    if (!trimmed || busy) return;
    if (!brainConfigured) {
      toast.error("Brain server not configured.");
      return;
    }
    if (!taskContextLoaded) {
      toast.info("Still loading your current tasks. Try again in a moment.");
      return;
    }
    setInput("");
    await sendMessage({ text: trimmed });
  }

  function clearChat() {
    setMessages([INTRO]);
    window.localStorage.removeItem(CHAT_STORAGE_KEY);
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    void send(input);
  }

  return (
    <Sheet open={open} onOpenChange={(next) => !next && close()}>
      <SheetContent side="right" className="flex w-full flex-col p-0 sm:max-w-md" hideClose>
        <div className="flex items-center justify-between gap-2 border-b px-5 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-orbit-primary" aria-hidden />
              <h2 className="text-base font-semibold text-foreground">Orbit Brain</h2>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              <Badge variant={taskContextLoaded ? "success" : "warning"} className="text-[10px]">
                {taskContextLoaded ? "Context synced" : "Loading context"}
              </Badge>
              <Badge variant="neutral" className="text-[10px]">
                {openCount} open
              </Badge>
              <Badge variant="neutral" className="text-[10px]">
                {todayCount} today
              </Badge>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <Button variant="ghost" size="sm" onClick={clearChat}>
              Clear
            </Button>
            <Button variant="ghost" size="sm" onClick={close}>
              Done
            </Button>
          </div>
        </div>

        <ScrollArea className="flex-1">
          <div className="space-y-3 px-4 py-4">
            {messages.map((m) => (
              <MessageBlock key={m.id} message={m} />
            ))}
            {status === "submitted" && (
              <div className="flex justify-start">
                <div className="max-w-[85%] rounded-2xl border bg-card px-3.5 py-2 text-sm text-foreground">
                  <TypingDots />
                </div>
              </div>
            )}

            {offline && <OfflineNotice onRetry={clearError} error={error?.message} />}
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
            disabled={busy || !taskContextLoaded}
            autoFocus
          />
          <Button
            type="submit"
            size="icon"
            className="shrink-0 rounded-full"
            aria-label="Send"
            disabled={busy || !taskContextLoaded}
          >
            <Send className="h-4 w-4" />
          </Button>
        </form>
      </SheetContent>
    </Sheet>
  );
}

function textFromMessage(message: OrbitChatMessage) {
  return message.parts
    .filter((part) => part.type === "text")
    .map((part) => part.text)
    .join("");
}

function draftsFromMessage(message: OrbitChatMessage): AssistantDrafts | undefined {
  const drafts = message.parts
    .filter(
      (part): part is Extract<OrbitChatMessage["parts"][number], { type: "data-drafts" }> =>
        part.type === "data-drafts",
    )
    .map((part) => part.data);
  const latest = drafts.length ? drafts[drafts.length - 1] : undefined;
  if (!latest) return undefined;
  return {
    tasks: latest.tasks ?? [],
    taskUpdates: latest.taskUpdates ?? [],
    workouts: latest.workouts ?? [],
    reschedules: latest.reschedules ?? [],
  };
}

function MessageBlock({ message }: { message: OrbitChatMessage }) {
  const isUser = message.role === "user";
  const text = textFromMessage(message);
  const drafts = draftsFromMessage(message);
  const hasDrafts =
    !!drafts &&
    (drafts.tasks.length > 0 ||
      drafts.taskUpdates.length > 0 ||
      drafts.workouts.length > 0 ||
      drafts.reschedules.length > 0);

  return (
    <div className="space-y-2">
      <div className={cn("flex", isUser ? "justify-end" : "justify-start")}>
        <div
          className={cn(
            "max-w-[85%] rounded-2xl px-3.5 py-2 text-sm",
            isUser ? "bg-primary text-primary-foreground" : "border bg-card text-foreground",
          )}
        >
          {isUser ? <p className="whitespace-pre-wrap">{text}</p> : <AssistantMessageText text={text} />}
        </div>
      </div>

      {hasDrafts && (
        <div className="space-y-2">
          {drafts.tasks.map((d, i) => <TaskDraftCard key={`t${i}`} draft={d} />)}
          {drafts.taskUpdates.map((d, i) => <TaskUpdateDraftCard key={`tu${i}`} draft={d} />)}
          {drafts.workouts.map((d, i) => <WorkoutDraftCard key={`w${i}`} draft={d} />)}
          {drafts.reschedules.map((d, i) => <RescheduleDraftCard key={`r${i}`} draft={d} />)}
        </div>
      )}
    </div>
  );
}

function AssistantMessageText({ text }: { text: string }) {
  const lines = text.split("\n");
  const blocks: JSX.Element[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i].trim();
    if (!line) {
      i += 1;
      continue;
    }

    const bulletMatch = line.match(/^[-*•]\s+(.+)$/);
    if (bulletMatch) {
      const items: string[] = [];
      while (i < lines.length) {
        const match = lines[i].trim().match(/^[-*•]\s+(.+)$/);
        if (!match) break;
        items.push(match[1]);
        i += 1;
      }
      blocks.push(
        <ul key={`ul-${blocks.length}`} className="ml-4 list-disc space-y-1">
          {items.map((item, index) => (
            <li key={index}>{renderInlineMarkdown(item)}</li>
          ))}
        </ul>,
      );
      continue;
    }

    const numberMatch = line.match(/^\d+[.)]\s+(.+)$/);
    if (numberMatch) {
      const items: string[] = [];
      while (i < lines.length) {
        const match = lines[i].trim().match(/^\d+[.)]\s+(.+)$/);
        if (!match) break;
        items.push(match[1]);
        i += 1;
      }
      blocks.push(
        <ol key={`ol-${blocks.length}`} className="ml-4 list-decimal space-y-1">
          {items.map((item, index) => (
            <li key={index}>{renderInlineMarkdown(item)}</li>
          ))}
        </ol>,
      );
      continue;
    }

    const paragraph: string[] = [];
    while (i < lines.length && lines[i].trim() && !/^[-*•]\s+/.test(lines[i].trim()) && !/^\d+[.)]\s+/.test(lines[i].trim())) {
      paragraph.push(lines[i].trim());
      i += 1;
    }

    const joined = paragraph.join(" ");
    blocks.push(
      <p key={`p-${blocks.length}`} className={cn(joined.endsWith(":") && "font-medium")}>
        {renderInlineMarkdown(joined)}
      </p>,
    );
  }

  return <div className="space-y-2 leading-relaxed">{blocks}</div>;
}

function renderInlineMarkdown(text: string) {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={index} className="font-semibold">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return part;
  });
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
function OfflineNotice({ onRetry, error }: { onRetry: () => void; error?: string }) {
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
        {error || "Can't reach the Brain server. Start it on the OpenClaw machine, or add a task manually below."}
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
