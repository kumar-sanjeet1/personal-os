import { Plus } from "lucide-react";

import { useUiStore } from "@/store/uiStore";

export function QuickCaptureBar() {
  const openCapture = useUiStore((s) => s.openCapture);
  return (
    <button
      type="button"
      onClick={openCapture}
      className="flex w-full items-center gap-2 rounded-full border bg-card px-4 py-3 text-left text-sm text-muted-foreground shadow-card transition-colors hover:border-primary/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Plus className="h-4 w-4 text-orbit-primary" aria-hidden />
      Capture a task, idea, or note…
    </button>
  );
}
