import { Link } from "react-router-dom";

import { Sheet, SheetContent } from "@/components/ui/sheet";
import { MOBILE_MORE_ITEMS } from "@/app/shell/nav";
import { useBrainProposals } from "@/hooks/useBrainProposals";

export function MoreSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { data: pending } = useBrainProposals({ status: "pending" });
  const pendingCount = pending?.length ?? 0;

  return (
    <Sheet open={open} onOpenChange={(next) => !next && onClose()}>
      <SheetContent side="bottom" className="max-h-[70svh]" hideClose swipeToClose onSwipeClose={onClose}>
        <div className="border-b px-5 py-4">
          <h2 className="text-base font-semibold text-foreground">More</h2>
        </div>
        <div className="grid grid-cols-2 gap-2 px-5 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          {MOBILE_MORE_ITEMS.map(({ id, label, path, icon: Icon }) => (
            <Link
              key={id}
              to={path}
              onClick={onClose}
              className="flex items-center gap-3 rounded-2xl border bg-card px-4 py-3 text-sm font-medium text-foreground transition-colors hover:bg-accent"
            >
              <Icon className="h-4 w-4 text-muted-foreground" aria-hidden />
              {label}
              {id === "brain" && pendingCount > 0 && (
                <span className="ml-auto rounded-full bg-orbit-urgent px-1.5 text-[10px] font-semibold text-white">
                  {pendingCount}
                </span>
              )}
            </Link>
          ))}
        </div>
      </SheetContent>
    </Sheet>
  );
}
