import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export function EmptyState({
  icon: Icon,
  title,
  hint,
  action,
}: {
  icon?: LucideIcon;
  title: string;
  hint?: string;
  action?: ReactNode;
}) {
  return (
    <div
      role="status"
      className="flex flex-col items-center gap-2 rounded-2xl border border-dashed bg-card/50 px-6 py-10 text-center"
    >
      {Icon && <Icon className="h-6 w-6 text-muted-foreground" aria-hidden />}
      <p className="text-sm font-medium text-foreground">{title}</p>
      {hint && <p className="max-w-xs text-xs text-muted-foreground">{hint}</p>}
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}

export function ErrorState({ message }: { message?: string }) {
  return (
    <div
      role="alert"
      className="rounded-2xl border border-destructive/30 bg-red-50 px-4 py-3 text-sm text-orbit-urgent"
    >
      {message ?? "Something went wrong loading this section."}
    </div>
  );
}
