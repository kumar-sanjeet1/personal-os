import { useLocation } from "react-router-dom";
import { Plus, Sparkles } from "lucide-react";

import { Button } from "@/components/ui/button";
import { NAV_ITEMS } from "@/app/shell/nav";
import { longDate } from "@/lib/dateUtils";
import { useUiStore } from "@/store/uiStore";
import { useOrbitSession } from "@/hooks/useOrbitSession";

export function TopBar() {
  const { pathname } = useLocation();
  const current = NAV_ITEMS.find((n) => n.path === pathname) ?? NAV_ITEMS[0];
  const openCapture = useUiStore((s) => s.openCapture);
  const openChat = useUiStore((s) => s.openChat);
  const orbit = useOrbitSession();
  const actor = orbit.data;

  return (
    <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b bg-background/80 px-4 backdrop-blur lg:px-6">
      <div className="min-w-0">
        <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
          {longDate()}
        </div>
        <h1 className="truncate text-base font-semibold tracking-tight text-foreground">
          {current.label}
        </h1>
      </div>
      <div className="flex items-center gap-2">
        {actor && (
          <div className="hidden max-w-[160px] rounded-full border bg-card px-3 py-1 text-right text-[11px] leading-tight sm:block">
            <div className="truncate font-semibold text-foreground">{actor.displayName}</div>
            <div className="truncate text-muted-foreground">
              {actor.isWorkspaceOwner ? "Owner session" : `${actor.role} session`}
            </div>
          </div>
        )}
        <Button
          variant="outline"
          size="icon"
          className="rounded-full"
          aria-label="Open Brain chat"
          onClick={() => openChat()}
        >
          <Sparkles className="h-4 w-4" />
        </Button>
        <Button size="pill" className="gap-1.5" onClick={openCapture}>
          <Plus className="h-4 w-4" />
          Capture
        </Button>
      </div>
    </header>
  );
}
