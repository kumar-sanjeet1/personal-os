import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

/** Card chrome shared by all assistant draft cards. */
export function DraftShell({
  icon: Icon,
  eyebrow,
  children,
}: {
  icon: LucideIcon;
  eyebrow: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-3 rounded-2xl border border-primary/20 bg-card p-3 shadow-card">
      <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-orbit-primary">
        <Icon className="h-3.5 w-3.5" aria-hidden />
        {eyebrow}
      </div>
      {children}
    </div>
  );
}

/** Compact terminal state shown after a draft is committed or discarded. */
export function ResolvedState({
  icon: Icon,
  tone,
  label,
}: {
  icon: LucideIcon;
  tone: "done" | "muted";
  label: string;
}) {
  return (
    <div
      className={cn(
        "flex items-center gap-2 rounded-xl border px-3 py-2 text-sm",
        tone === "done"
          ? "border-orbit-done/30 bg-emerald-50/60 text-foreground"
          : "border-dashed bg-secondary/30 text-muted-foreground",
      )}
    >
      <Icon className={cn("h-4 w-4 shrink-0", tone === "done" ? "text-orbit-done" : "text-muted-foreground")} aria-hidden />
      {label}
    </div>
  );
}
