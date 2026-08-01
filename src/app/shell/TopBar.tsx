import { useLocation } from "react-router-dom";
import { Plus, Sparkles } from "lucide-react";

import { Button } from "@/components/ui/button";
import { NAV_ITEMS } from "@/app/shell/nav";
import { longDate } from "@/lib/dateUtils";
import { useUiStore } from "@/store/uiStore";
import { useOrbitSession } from "@/hooks/useOrbitSession";

export function TopBar() {
  const { pathname } = useLocation();
  const current = [...NAV_ITEMS]
    .sort((a, b) => b.path.length - a.path.length)
    .find((item) => item.path === "/" ? pathname === "/" : pathname === item.path || pathname.startsWith(`${item.path}/`)) ?? NAV_ITEMS[0];
  const openCapture = useUiStore((s) => s.openCapture);
  const openChat = useUiStore((s) => s.openChat);
  const orbit = useOrbitSession();
  const actor = orbit.data;

  return (
    <header className="sticky top-0 z-20 flex min-h-14 items-center justify-between gap-2 border-b bg-background/80 px-3 py-1.5 backdrop-blur sm:px-4 lg:px-6">
      <div className="min-w-0">
        <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
          {longDate()}
        </div>
        <h1 className="truncate text-base font-semibold tracking-tight text-foreground">
          {current.label}
        </h1>
      </div>
      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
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
          className="h-11 w-11 rounded-full"
          aria-label="Open Brain chat"
          onClick={() => openChat()}
        >
          <Sparkles className="h-4 w-4" />
        </Button>
        <Button size="pill" className="h-11 gap-1.5 px-3 sm:px-4" onClick={openCapture}>
          <Plus className="h-4 w-4" />
          <span className="hidden min-[360px]:inline">Capture</span>
        </Button>
      </div>
    </header>
  );
}
