import { useEffect, useRef, useState } from "react";
import {
  ActionBarPrimitive,
  ComposerPrimitive,
  MessagePrimitive,
  ThreadPrimitive,
  useComposerRuntime,
  useMessageRuntime,
} from "@assistant-ui/react";
import { ArrowDown, Copy, LoaderCircle, Mic, RefreshCw, Send, Square, Volume2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { MarkdownText } from "@/features/assistant/markdown-text";
import { synthesizeVoice, transcribeVoice } from "@/lib/brain";
import type { BrainResponsePhase } from "@/types/assistant";

const SUGGESTIONS = [
  "What's due today?",
  "Fix the payment retry bug — high priority, by tomorrow",
  "Chest day: bench 35×8,8,6, incline db 20×10",
];

/** Headless assistant-ui Thread, styled with Orbit's Tailwind tokens. */
export function Thread({
  responseStatus,
  shortcuts,
  placeholder,
  conversationWarning,
}: {
  responseStatus: BrainResponsePhase | null;
  shortcuts: string[];
  placeholder: string;
  conversationWarning?: string | null;
}) {
  return (
    <ThreadPrimitive.Root className="flex min-h-0 flex-1 flex-col">
      <ThreadPrimitive.Viewport className="relative flex-1 overflow-y-auto px-4 py-4">
        {conversationWarning && (
          <div className="mb-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
            {conversationWarning}
          </div>
        )}
        <ThreadWelcome />
        <ThreadPrimitive.Messages
          components={{ UserMessage, AssistantMessage }}
        />
        {responseStatus && responseStatus.phase !== "complete" && <BrainResponseStatus status={responseStatus} />}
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
      <Composer shortcuts={shortcuts} placeholder={placeholder} />
    </ThreadPrimitive.Root>
  );
}

function BrainResponseStatus({ status }: { status: BrainResponsePhase }) {
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    setSeconds(0);
    const timer = window.setInterval(() => setSeconds((value) => value + 1), 1_000);
    return () => window.clearInterval(timer);
  }, [status.phase]);

  return (
    <div className="mb-4 flex max-w-[92%] items-center gap-2 rounded-2xl border bg-card px-3.5 py-2.5 text-xs text-muted-foreground" role="status" aria-live="polite">
      <LoaderCircle className="h-4 w-4 shrink-0 animate-spin text-orbit-primary" aria-hidden />
      <span className="min-w-0 flex-1">{status.label}</span>
      <span className="shrink-0 tabular-nums text-[10px]">{seconds}s</span>
    </div>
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
      <ReadAloudButton />
    </ActionBarPrimitive.Root>
  );
}

function Composer({ shortcuts, placeholder }: { shortcuts: string[]; placeholder: string }) {
  const composer = useComposerRuntime();
  const [voiceCorrection, setVoiceCorrection] = useState<{
    label: string;
    previousText: string;
    rawTranscript: string;
  } | null>(null);

  function undoVoiceCorrection() {
    if (!voiceCorrection) return;
    composer.setText(
      voiceCorrection.previousText
        ? `${voiceCorrection.previousText} ${voiceCorrection.rawTranscript}`
        : voiceCorrection.rawTranscript,
    );
    setVoiceCorrection(null);
  }

  return (
    <div className="border-t bg-card/95 backdrop-blur">
      {voiceCorrection && (
        <div className="flex min-w-0 items-center justify-between gap-2 border-b px-4 py-2 text-xs text-muted-foreground">
          <span className="min-w-0 truncate">Voice corrected {voiceCorrection.label}</span>
          <button type="button" onClick={undoVoiceCorrection} className="shrink-0 font-semibold text-orbit-primary hover:underline">Undo</button>
        </div>
      )}
      <div className="flex min-w-0 gap-1.5 overflow-x-auto px-3 pt-2.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:px-4">
        {shortcuts.map((prompt) => {
          const autoSend = /\?$/.test(prompt) || /^(show|what|summarize)/i.test(prompt);
          return (
            <ThreadPrimitive.Suggestion key={prompt} prompt={prompt} method="replace" autoSend={autoSend} asChild>
              <button
                type="button"
                className="h-8 shrink-0 rounded-full border bg-background px-3 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                {prompt.replace(/:\s*$/, "")}
              </button>
            </ThreadPrimitive.Suggestion>
          );
        })}
      </div>
      <ComposerPrimitive.Root className="flex min-w-0 items-end gap-2 px-3 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:px-4">
        <ComposerPrimitive.Input
          autoFocus
          rows={1}
          placeholder={placeholder}
          className="min-w-0 max-h-32 flex-1 resize-none rounded-2xl border bg-background px-3.5 py-2 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
        />
        <VoiceInputButton onCorrection={setVoiceCorrection} />
        <ThreadPrimitive.If running={false}>
          <ComposerPrimitive.Send asChild>
            <Button type="submit" size="icon" className="h-11 w-11 shrink-0 rounded-full" aria-label="Send">
              <Send className="h-4 w-4" />
            </Button>
          </ComposerPrimitive.Send>
        </ThreadPrimitive.If>
        <ThreadPrimitive.If running>
          <ComposerPrimitive.Cancel asChild>
            <Button type="button" size="icon" variant="secondary" className="h-11 w-11 shrink-0 rounded-full" aria-label="Stop">
              <Square className="h-4 w-4" />
            </Button>
          </ComposerPrimitive.Cancel>
        </ThreadPrimitive.If>
      </ComposerPrimitive.Root>
    </div>
  );
}

type RecordingState = "idle" | "recording" | "transcribing";

function VoiceInputButton({
  onCorrection,
}: {
  onCorrection: (value: { label: string; previousText: string; rawTranscript: string } | null) => void;
}) {
  const composer = useComposerRuntime();
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timeoutRef = useRef<number | null>(null);
  const mountedRef = useRef(true);
  const startedAtRef = useRef(0);
  const [state, setState] = useState<RecordingState>("idle");

  useEffect(() => {
    return () => {
      mountedRef.current = false;
      if (timeoutRef.current) window.clearTimeout(timeoutRef.current);
      const recorder = recorderRef.current;
      if (recorder && recorder.state !== "inactive") {
        recorder.onstop = null;
        recorder.stop();
      }
      streamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  function stopRecording() {
    if (timeoutRef.current) window.clearTimeout(timeoutRef.current);
    timeoutRef.current = null;
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== "inactive") recorder.stop();
  }

  async function startRecording() {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      toast.error("Voice recording isn't supported in this browser.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mimeType = [
        "audio/webm;codecs=opus",
        "audio/mp4",
        "audio/webm",
        "audio/ogg;codecs=opus",
      ].find((type) => MediaRecorder.isTypeSupported(type));
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      const chunks: Blob[] = [];
      recorderRef.current = recorder;
      recorder.ondataavailable = (event) => {
        if (event.data.size) chunks.push(event.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        recorderRef.current = null;
        if (!mountedRef.current) return;
        setState("transcribing");
        try {
          const audio = new Blob(chunks, { type: recorder.mimeType || mimeType || "audio/webm" });
          if (Date.now() - startedAtRef.current < 450 || audio.size < 700) {
            throw new Error("That recording was too short. Hold the mic and speak for a moment.");
          }
          const transcript = await transcribeVoice(audio);
          const currentText = composer.getState().text.trim();
          composer.setText(currentText ? `${currentText} ${transcript.normalizedTranscript}` : transcript.normalizedTranscript);
          onCorrection(
            transcript.corrections.length
              ? {
                  label: transcript.corrections.map((item) => `“${item.from}” → “${item.to}”`).join(", "),
                  previousText: currentText,
                  rawTranscript: transcript.rawTranscript,
                }
              : null,
          );
          toast.success("Voice added to your message.");
        } catch (error) {
          toast.error(error instanceof Error ? error.message : "Couldn't transcribe the recording.");
        } finally {
          if (mountedRef.current) setState("idle");
        }
      };
      recorder.start();
      startedAtRef.current = Date.now();
      setState("recording");
      timeoutRef.current = window.setTimeout(stopRecording, 29_000);
    } catch (error) {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      setState("idle");
      const denied = error instanceof DOMException && error.name === "NotAllowedError";
      toast.error(denied ? "Microphone permission was denied." : "Couldn't start the microphone.");
    }
  }

  const recording = state === "recording";
  const transcribing = state === "transcribing";
  return (
    <Button
      type="button"
      size="icon"
      variant={recording ? "destructive" : "outline"}
      className="h-11 w-11 shrink-0 rounded-full"
      aria-label={recording ? "Stop recording" : transcribing ? "Transcribing voice" : "Record voice"}
      aria-pressed={recording}
      title={recording ? "Stop recording" : "Speak your message"}
      disabled={transcribing}
      onClick={recording ? stopRecording : startRecording}
    >
      {transcribing ? (
        <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden />
      ) : recording ? (
        <Square className="h-3.5 w-3.5 fill-current" aria-hidden />
      ) : (
        <Mic className="h-4 w-4" aria-hidden />
      )}
    </Button>
  );
}

type SpeechState = "idle" | "loading" | "ready" | "playing";

function ReadAloudButton() {
  const message = useMessageRuntime();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const urlRef = useRef<string | null>(null);
  const [state, setState] = useState<SpeechState>("idle");

  useEffect(() => {
    return () => {
      audioRef.current?.pause();
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    };
  }, []);

  async function play() {
    if (state === "playing") {
      audioRef.current?.pause();
      if (audioRef.current) audioRef.current.currentTime = 0;
      setState("ready");
      return;
    }
    if (state === "loading") return;

    try {
      let audio = audioRef.current;
      if (!audio) {
        setState("loading");
        const text = message.unstable_getCopyText().trim();
        const speech = await synthesizeVoice(text);
        const url = URL.createObjectURL(speech);
        urlRef.current = url;
        audio = new Audio(url);
        audioRef.current = audio;
        audio.onended = () => setState("ready");
        audio.onerror = () => {
          setState("ready");
          toast.error("Couldn't play this reply.");
        };
      }
      await audio.play();
      setState("playing");
    } catch (error) {
      setState(audioRef.current ? "ready" : "idle");
      toast.error(error instanceof Error ? error.message : "Couldn't read this reply aloud.");
    }
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className="h-7 w-7"
      aria-label={state === "playing" ? "Stop reading reply" : "Read reply aloud"}
      title={state === "playing" ? "Stop reading" : "Read aloud"}
      disabled={state === "loading"}
      onClick={play}
    >
      {state === "loading" ? (
        <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden />
      ) : state === "playing" ? (
        <Square className="h-3 w-3 fill-current" aria-hidden />
      ) : (
        <Volume2 className="h-3.5 w-3.5" aria-hidden />
      )}
    </Button>
  );
}
