import { useEffect, useMemo, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { AssistantRuntimeProvider } from "@assistant-ui/react";
import { useAISDKRuntime } from "@assistant-ui/react-ai-sdk";
import { BrainCircuit, Cloud, HardDrive, LoaderCircle, Sparkles, WifiOff, X } from "lucide-react";
import { toast } from "sonner";

import { Sheet, SheetContent } from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { BrainConversationMeta, BrainResponsePhase, OrbitChatMessage } from "@/types/assistant";
import type { TaskArea } from "@/types/domain";
import { useUiStore } from "@/store/uiStore";
import { useCreateTask } from "@/hooks/useTasks";
import { useAuth } from "@/hooks/useAuth";
import { brainApiUrl, brainAuthHeaders, brainConfigured, loadBrainConversation, resetBrainConversation } from "@/lib/brain";
import { useBrainContext } from "@/features/assistant/useBrainContext";
import { useKeyboardInset } from "@/features/assistant/useKeyboardInset";
import { Thread } from "@/features/assistant/Thread";
import { BrainToolUIs } from "@/features/assistant/tools";

// v3: agent chats are separate from the generic Brain conversation.
const CHAT_STORAGE_KEY = "orbit.brain.chat.v3";

function chatStorageKey(userId?: string | null, reference?: ReturnType<typeof useUiStore.getState>["assistantReference"]) {
  const userPart = userId || "anonymous";
  const refPart = reference
    ? `${reference.kind}.${reference.agentKey || reference.id}`
    : "brain.global";
  return `${CHAT_STORAGE_KEY}.${userPart}.${refPart}`;
}

function textOnlyMessage(message: OrbitChatMessage): OrbitChatMessage {
  return {
    ...message,
    parts: message.parts.filter((part) => part.type === "text"),
  };
}

function readStoredChatMessages(storageKey: string): OrbitChatMessage[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((message): message is OrbitChatMessage => {
        if (!message || typeof message !== "object") return false;
        const candidate = message as Partial<OrbitChatMessage>;
        return (
          typeof candidate.id === "string" &&
          (candidate.role === "user" || candidate.role === "assistant") &&
          Array.isArray(candidate.parts)
        );
      })
      .map(textOnlyMessage);
  } catch {
    return [];
  }
}

function persistChatMessages(storageKey: string, messages: OrbitChatMessage[]) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(
    storageKey,
    JSON.stringify(messages.map(textOnlyMessage).slice(-80)),
  );
}

function chatSurface(reference?: ReturnType<typeof useUiStore.getState>["assistantReference"]): "global_chat" | "scoped_chat" | "person_agent" {
  if (reference?.kind === "person" && reference.agentKey) return "person_agent";
  return reference ? "scoped_chat" : "global_chat";
}

function chatShortcuts(reference?: ReturnType<typeof useUiStore.getState>["assistantReference"]): string[] {
  if (!reference) return ["Add a task: ", "What's due today?", "Show current blockers", "Assign a task to "];
  if (reference.kind === "task") return ["Add a note: ", "Move this to tomorrow", "Mark this complete", "Block this because "];
  if (reference.kind === "goal") return ["Add a task for this goal: ", "What should happen next?", "Update this goal's progress", "Summarize goal risks"];
  if (reference.kind === "person") return [`Assign a task to ${reference.name}: `, `What is ${reference.name} working on?`, `Show ${reference.name}'s blockers`];
  return ["Add a task here: ", "What is blocked here?", "What should happen next?", "Summarize this work"];
}

export function AssistantChat() {
  const open = useUiStore((s) => s.assistantOpen);
  const { user } = useAuth();
  const close = useUiStore((s) => s.closeAssistant);
  const reference = useUiStore((s) => s.assistantReference);
  const clearReference = useUiStore((s) => s.clearAssistantReference);
  const context = useBrainContext();
  const contextRef = useRef(context);
  contextRef.current = context;
  const storageKey = chatStorageKey(user?.id, reference);
  const surface = chatSurface(reference);
  const previousStorageKey = useRef(storageKey);
  const historyLoadSequence = useRef(0);
  const initialMessages = useMemo(() => readStoredChatMessages(storageKey), [storageKey]);
  const [responsePhase, setResponsePhase] = useState<BrainResponsePhase | null>(null);
  const [conversationMeta, setConversationMeta] = useState<BrainConversationMeta | null>(null);
  const [historyStatus, setHistoryStatus] = useState<"loading" | "supabase" | "device">("loading");
  const [clearing, setClearing] = useState(false);
  const shortcuts = useMemo(() => chatShortcuts(reference), [reference]);

  const transport = useMemo(
    () =>
      new DefaultChatTransport<OrbitChatMessage>({
        api: brainApiUrl ? `${brainApiUrl}/api/brain/ai-sdk-chat` : "/api/brain/ai-sdk-chat",
        headers: brainAuthHeaders,
        prepareSendMessagesRequest({ messages }) {
          return {
            body: { context: contextRef.current, messages, surface, contextVersion: 2 },
          };
        },
      }),
    [surface],
  );

  const chat = useChat<OrbitChatMessage>({
    messages: initialMessages,
    transport,
    onData(part) {
      if (part.type === "data-brain-status") setResponsePhase(part.data);
      if (part.type === "data-conversation-meta") {
        setConversationMeta(part.data);
        setHistoryStatus(part.data.persisted ? "supabase" : "device");
      }
    },
    onFinish() {
      setResponsePhase(null);
    },
    onError(err) {
      setResponsePhase(null);
      toast.error(err.message || "TripzOS Brain is offline.");
    },
  });

  const runtime = useAISDKRuntime(chat);

  const taskContextLoaded = context.sourceStatus?.tasksLoaded ?? false;
  const openCount = context.taskSummary?.open ?? 0;
  const todayCount = context.taskSummary?.dueToday ?? 0;
  const offline = !brainConfigured || chat.status === "error";
  // Lift the whole drawer above the on-screen keyboard (mobile). 0 on desktop.
  const keyboardInset = useKeyboardInset();

  useEffect(() => {
    persistChatMessages(storageKey, chat.messages);
  }, [chat.messages, storageKey]);

  useEffect(() => {
    if (previousStorageKey.current === storageKey) return;
    previousStorageKey.current = storageKey;
    chat.setMessages(readStoredChatMessages(storageKey));
    chat.clearError?.();
  }, [chat, storageKey]);

  useEffect(() => {
    if (!open) return;
    const sequence = historyLoadSequence.current + 1;
    historyLoadSequence.current = sequence;
    setHistoryStatus("loading");
    void loadBrainConversation(contextRef.current, surface)
      .then((result) => {
        if (historyLoadSequence.current !== sequence) return;
        if (result.messages.length && chat.status !== "submitted" && chat.status !== "streaming") {
          chat.setMessages(result.messages);
          persistChatMessages(storageKey, result.messages);
        }
        setHistoryStatus(result.storage);
        setConversationMeta({
          persisted: result.storage === "supabase",
          conversationId: result.conversation?.id || null,
          warning: result.warning,
        });
      })
      .catch(() => {
        if (historyLoadSequence.current === sequence) setHistoryStatus("device");
      });
  }, [open, storageKey, surface]);

  async function clearChat() {
    setClearing(true);
    try {
      await resetBrainConversation(contextRef.current, surface);
      chat.setMessages([]);
      window.localStorage.removeItem(storageKey);
      toast.success("Conversation cleared.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't clear this conversation.");
    } finally {
      setClearing(false);
    }
  }

  const activePhase: BrainResponsePhase | null = responsePhase || (chat.status === "submitted"
    ? { phase: "connecting", label: "Connecting to TripzOS Brain…" }
    : null);

  return (
    <Sheet open={open} onOpenChange={(next) => !next && close()}>
      <SheetContent
        side="right"
        className="flex h-dvh max-h-dvh w-full min-w-0 flex-col overflow-hidden p-0 sm:max-w-md"
        accessibleTitle={reference?.kind === "person" && reference.agentKey ? `${reference.name} chat` : "TripzOS Brain chat"}
        accessibleDescription="Ask TripzOS Brain about workspace context and review suggested actions before saving."
        style={keyboardInset ? { paddingBottom: keyboardInset } : undefined}
        hideClose
        swipeToClose
        onSwipeClose={close}
      >
        <div className="flex min-w-0 items-center justify-between gap-2 border-b px-3 py-3 sm:px-5 sm:py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-orbit-primary" aria-hidden />
              <h2 className="text-base font-semibold text-foreground">
                {reference?.kind === "person" && reference.agentKey ? reference.name : "TripzOS Brain"}
              </h2>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              <Badge variant={taskContextLoaded ? "success" : "warning"} className="text-[10px]">
                {taskContextLoaded ? "Context synced" : "Context warming…"}
              </Badge>
              <Badge variant="neutral" className="text-[10px]">
                {openCount} open
              </Badge>
              <Badge variant="neutral" className="text-[10px]">
                {todayCount} today
              </Badge>
              <Badge variant={historyStatus === "supabase" ? "success" : "neutral"} className="gap-1 text-[10px]">
                {historyStatus === "loading" ? (
                  <LoaderCircle className="h-3 w-3 animate-spin" aria-hidden />
                ) : historyStatus === "supabase" ? (
                  <Cloud className="h-3 w-3" aria-hidden />
                ) : (
                  <HardDrive className="h-3 w-3" aria-hidden />
                )}
                {historyStatus === "loading" ? "Loading history" : historyStatus === "supabase" ? "History synced" : "Device history"}
              </Badge>
              {reference && (
                <button
                  type="button"
                  onClick={clearReference}
                  className="inline-flex max-w-[190px] items-center gap-1 rounded-full border border-primary/20 bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-orbit-primary"
                  aria-label={`Clear ${reference.name} chat reference`}
                  title="Clear chat reference"
                >
                  <BrainCircuit className="h-3 w-3 shrink-0" aria-hidden />
                  <span className="truncate">
                    {reference.kind}: {reference.name}
                  </span>
                  <X className="h-3 w-3 shrink-0" aria-hidden />
                </button>
              )}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <Button variant="ghost" size="sm" onClick={clearChat} disabled={clearing || chat.status === "submitted" || chat.status === "streaming"}>
              {clearing ? "Clearing…" : "Clear"}
            </Button>
            <Button variant="ghost" size="sm" onClick={close}>
              Done
            </Button>
          </div>
        </div>

        {offline && (
          <div className="px-4 pt-3">
            <OfflineNotice
              onRetry={() => {
                chat.clearError?.();
                if (chat.messages.some((message) => message.role === "user")) void chat.regenerate();
              }}
              error={chat.error?.message}
            />
          </div>
        )}

        <AssistantRuntimeProvider runtime={runtime}>
          <BrainToolUIs />
          <Thread
            responseStatus={activePhase}
            shortcuts={shortcuts}
            placeholder={reference ? `Ask about ${reference.name} or add an action…` : "Ask, add, assign, update, or complete…"}
            conversationWarning={conversationMeta?.warning || null}
          />
        </AssistantRuntimeProvider>
      </SheetContent>
    </Sheet>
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
