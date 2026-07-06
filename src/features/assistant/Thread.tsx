import {
  ActionBarPrimitive,
  ComposerPrimitive,
  MessagePrimitive,
  ThreadPrimitive,
} from "@assistant-ui/react";
import { ArrowDown, Copy, RefreshCw, Send, Square } from "lucide-react";

import { Button } from "@/components/ui/button";
import { MarkdownText } from "@/features/assistant/markdown-text";

const SUGGESTIONS = [
  "What's due today?",
  "Fix the payment retry bug — high priority, by tomorrow",
  "Chest day: bench 35×8,8,6, incline db 20×10",
];

/** Headless assistant-ui Thread, styled with Orbit's Tailwind tokens. */
export function Thread() {
  return (
    <ThreadPrimitive.Root className="flex min-h-0 flex-1 flex-col">
      <ThreadPrimitive.Viewport className="relative flex-1 overflow-y-auto px-4 py-4">
        <ThreadWelcome />
        <ThreadPrimitive.Messages
          components={{ UserMessage, AssistantMessage }}
        />
        <ThreadPrimitive.ScrollToBottom asChild>
          <Button
            variant="outline"
            size="icon"
            aria-label="Scroll to bottom"
            className="sticky bottom-2 left-1/2 z-10 -translate-x-1/2 rounded-full shadow-sm disabled:invisible"
          >
            <ArrowDown className="h-4 w-4" />
          </Button>
        </ThreadPrimitive.ScrollToBottom>
      </ThreadPrimitive.Viewport>
      <Composer />
    </ThreadPrimitive.Root>
  );
}

function ThreadWelcome() {
  return (
    <ThreadPrimitive.Empty>
      <div className="flex flex-col gap-4 py-4">
        <div className="rounded-2xl border bg-card px-3.5 py-3 text-sm leading-relaxed text-foreground">
          Hey — tell me what's on your mind. Describe a task, ask what's due, or log a
          workout and I'll draft it for you to confirm.
        </div>
        <div className="grid gap-2">
          {SUGGESTIONS.map((prompt) => (
            <ThreadPrimitive.Suggestion key={prompt} prompt={prompt} method="replace" autoSend asChild>
              <button
                type="button"
                className="rounded-xl border bg-card px-3 py-2 text-left text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                {prompt}
              </button>
            </ThreadPrimitive.Suggestion>
          ))}
        </div>
      </div>
    </ThreadPrimitive.Empty>
  );
}

function UserMessage() {
  return (
    <MessagePrimitive.Root className="mb-3 flex justify-end">
      <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl bg-primary px-3.5 py-2 text-sm text-primary-foreground">
        <MessagePrimitive.Parts />
      </div>
    </MessagePrimitive.Root>
  );
}

function AssistantMessage() {
  return (
    <MessagePrimitive.Root className="mb-4 flex w-full flex-col gap-2">
      <MessagePrimitive.Parts components={{ Text: BubbleMarkdown }} />
      <AssistantActionBar />
    </MessagePrimitive.Root>
  );
}

/** Assistant text part wrapped in a card bubble; draft tool cards render full-width. */
function BubbleMarkdown() {
  return (
    <div className="max-w-[92%] self-start rounded-2xl border bg-card px-3.5 py-2 text-foreground">
      <MarkdownText />
    </div>
  );
}

function AssistantActionBar() {
  return (
    <ActionBarPrimitive.Root
      hideWhenRunning
      autohide="not-last"
      autohideFloat="single-branch"
      className="flex items-center gap-0.5 text-muted-foreground"
    >
      <ActionBarPrimitive.Copy asChild>
        <Button variant="ghost" size="icon" className="h-7 w-7" aria-label="Copy">
          <Copy className="h-3.5 w-3.5" />
        </Button>
      </ActionBarPrimitive.Copy>
      <ActionBarPrimitive.Reload asChild>
        <Button variant="ghost" size="icon" className="h-7 w-7" aria-label="Regenerate">
          <RefreshCw className="h-3.5 w-3.5" />
        </Button>
      </ActionBarPrimitive.Reload>
    </ActionBarPrimitive.Root>
  );
}

function Composer() {
  return (
    <ComposerPrimitive.Root className="flex items-end gap-2 border-t bg-card/95 px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur">
      <ComposerPrimitive.Input
        autoFocus
        rows={1}
        placeholder="Describe a task or workout…"
        className="max-h-32 flex-1 resize-none rounded-2xl border bg-background px-3.5 py-2 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
      />
      <ThreadPrimitive.If running={false}>
        <ComposerPrimitive.Send asChild>
          <Button type="submit" size="icon" className="shrink-0 rounded-full" aria-label="Send">
            <Send className="h-4 w-4" />
          </Button>
        </ComposerPrimitive.Send>
      </ThreadPrimitive.If>
      <ThreadPrimitive.If running>
        <ComposerPrimitive.Cancel asChild>
          <Button type="button" size="icon" variant="secondary" className="shrink-0 rounded-full" aria-label="Stop">
            <Square className="h-4 w-4" />
          </Button>
        </ComposerPrimitive.Cancel>
      </ThreadPrimitive.If>
    </ComposerPrimitive.Root>
  );
}
