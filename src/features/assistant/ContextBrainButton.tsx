import { BrainCircuit } from "lucide-react";
import type { MouseEvent } from "react";

import { cn } from "@/lib/utils";
import { useUiStore, type AssistantReference } from "@/store/uiStore";

type ContextBrainButtonProps = {
  reference: AssistantReference;
  label?: string;
  className?: string;
  compact?: boolean;
};

export function ContextBrainButton({
  reference,
  label = "Ask Brain",
  className,
  compact = false,
}: ContextBrainButtonProps) {
  const openChat = useUiStore((s) => s.openChat);

  function open(event: MouseEvent<HTMLButtonElement>) {
    event.preventDefault();
    event.stopPropagation();
    openChat(reference);
  }

  return (
    <button
      type="button"
      onClick={open}
      aria-label={`${label} about ${reference.name}`}
      title={`${label} about ${reference.name}`}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 rounded-full border border-primary/20 bg-primary/10 font-semibold text-orbit-primary shadow-sm transition hover:border-primary/35 hover:bg-primary/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        compact ? "h-8 w-8" : "h-9 px-3 text-xs",
        className,
      )}
    >
      <BrainCircuit className={compact ? "h-4 w-4" : "h-3.5 w-3.5"} aria-hidden />
      {!compact && <span>{label}</span>}
    </button>
  );
}
