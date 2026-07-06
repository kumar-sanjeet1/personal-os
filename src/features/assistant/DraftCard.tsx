import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { ExternalLink } from "lucide-react";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

/**
 * Premium chrome shared by every assistant draft card: a tinted header band
 * (accent icon chip + action label) over a clean white body, with Discard /
 * Confirm actions. Each draft action picks a DraftAccent for its identity.
 */
export type DraftAccent = "blue" | "violet" | "green" | "red" | "amber" | "slate" | "teal";

type AccentTheme = {
  band: string; // header strip background + text
  iconChip: string; // square icon chip
  edge: string; // thin left accent edge
  confirm: string; // confirm button fill
  resolved: string; // resolved success summary
};

// Full static class strings (no dynamic concatenation) so Tailwind keeps them.
export const DRAFT_ACCENTS: Record<DraftAccent, AccentTheme> = {
  blue: {
    band: "bg-blue-50 text-orbit-primary",
    iconChip: "bg-blue-100 text-orbit-primary",
    edge: "border-l-orbit-primary",
    confirm: "bg-orbit-primary text-white hover:bg-orbit-primary/90",
    resolved: "border-blue-200 bg-blue-50/70 text-orbit-primary",
  },
  violet: {
    band: "bg-violet-50 text-violet-700",
    iconChip: "bg-violet-100 text-violet-700",
    edge: "border-l-violet-500",
    confirm: "bg-violet-600 text-white hover:bg-violet-600/90",
    resolved: "border-violet-200 bg-violet-50/70 text-violet-700",
  },
  green: {
    band: "bg-green-50 text-orbit-done",
    iconChip: "bg-green-100 text-orbit-done",
    edge: "border-l-orbit-done",
    confirm: "bg-orbit-done text-white hover:bg-orbit-done/90",
    resolved: "border-emerald-200 bg-emerald-50/70 text-orbit-done",
  },
  red: {
    band: "bg-red-50 text-orbit-urgent",
    iconChip: "bg-red-100 text-orbit-urgent",
    edge: "border-l-orbit-urgent",
    confirm: "bg-orbit-urgent text-white hover:bg-orbit-urgent/90",
    resolved: "border-red-200 bg-red-50/70 text-orbit-urgent",
  },
  amber: {
    band: "bg-amber-50 text-amber-700",
    iconChip: "bg-amber-100 text-amber-700",
    edge: "border-l-amber-500",
    confirm: "bg-amber-600 text-white hover:bg-amber-600/90",
    resolved: "border-amber-200 bg-amber-50/70 text-amber-700",
  },
  slate: {
    band: "bg-slate-100 text-slate-700",
    iconChip: "bg-slate-200 text-slate-700",
    edge: "border-l-slate-400",
    confirm: "bg-slate-700 text-white hover:bg-slate-700/90",
    resolved: "border-slate-200 bg-slate-50 text-slate-600",
  },
  teal: {
    band: "bg-teal-50 text-teal-700",
    iconChip: "bg-teal-100 text-teal-700",
    edge: "border-l-teal-500",
    confirm: "bg-teal-600 text-white hover:bg-teal-600/90",
    resolved: "border-teal-200 bg-teal-50/70 text-teal-700",
  },
};

export function DraftCard({
  accent,
  icon: Icon,
  label,
  headerMeta,
  children,
  onDiscard,
  onConfirm,
  confirmLabel,
  pending = false,
  disabled = false,
}: {
  accent: DraftAccent;
  icon: LucideIcon;
  label: string;
  headerMeta?: ReactNode;
  children: ReactNode;
  onDiscard: () => void;
  onConfirm: () => void;
  confirmLabel: string;
  pending?: boolean;
  disabled?: boolean;
}) {
  const theme = DRAFT_ACCENTS[accent];
  return (
    <div className={cn("animate-slide-up overflow-hidden rounded-2xl border border-l-2 bg-card shadow-card", theme.edge)}>
      <div className={cn("flex items-center gap-2 px-3 py-2", theme.band)}>
        <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-lg", theme.iconChip)}>
          <Icon className="h-3.5 w-3.5" aria-hidden />
        </span>
        <span className="text-[11px] font-semibold uppercase tracking-[0.14em]">{label}</span>
        {headerMeta && <div className="ml-auto flex items-center gap-1.5">{headerMeta}</div>}
      </div>
      <div className="space-y-3 p-3">
        {children}
        <div className="flex gap-2 pt-0.5">
          <Button variant="ghost" size="sm" onClick={onDiscard} disabled={pending}>
            Discard
          </Button>
          <Button
            size="sm"
            className={cn("flex-1 border-0", theme.confirm)}
            onClick={onConfirm}
            disabled={pending || disabled}
          >
            {pending ? "Working…" : confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}

/** Compact terminal state after a draft is committed or discarded, with an optional Open link. */
export function ResolvedCard({
  icon: Icon,
  tone,
  accent,
  label,
  onOpen,
  openLabel = "Open",
}: {
  icon: LucideIcon;
  tone: "done" | "muted";
  accent?: DraftAccent;
  label: string;
  onOpen?: () => void;
  openLabel?: string;
}) {
  const resolved =
    tone === "done"
      ? (accent ? DRAFT_ACCENTS[accent].resolved : "border-emerald-200 bg-emerald-50/70 text-orbit-done")
      : "border-dashed bg-secondary/30 text-muted-foreground";
  return (
    <div className={cn("flex animate-fade-in items-center gap-2 rounded-xl border px-3 py-2 text-sm", resolved)}>
      <Icon className="h-4 w-4 shrink-0" aria-hidden />
      <span className="min-w-0 flex-1 truncate font-medium">{label}</span>
      {onOpen && tone === "done" && (
        <button
          type="button"
          onClick={onOpen}
          className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold underline underline-offset-2 hover:opacity-80"
        >
          {openLabel}
          <ExternalLink className="h-3 w-3" aria-hidden />
        </button>
      )}
    </div>
  );
}
