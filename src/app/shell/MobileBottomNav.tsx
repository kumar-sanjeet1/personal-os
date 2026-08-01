import { NavLink } from "react-router-dom";
import { BrainCircuit, BriefcaseBusiness, LayoutDashboard, MoreHorizontal, UserRound } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";
import { useUiStore } from "@/store/uiStore";
import { useOrbitSession } from "@/hooks/useOrbitSession";

function NavSlot({
  to,
  label,
  icon: Icon,
  end,
}: {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
}) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        cn(
          "flex min-h-11 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 py-1 text-[10px] font-medium transition-colors",
          isActive ? "text-orbit-primary" : "text-muted-foreground",
        )
      }
    >
      <Icon className="h-5 w-5" aria-hidden />
      {label}
    </NavLink>
  );
}

export function MobileBottomNav({ onOpenMore }: { onOpenMore: () => void }) {
  const openChat = useUiStore((s) => s.openChat);
  const orbit = useOrbitSession();
  const isOwner = orbit.data?.isWorkspaceOwner === true;

  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 flex items-end justify-around border-t bg-card/95 px-2 pb-[calc(0.4rem+env(safe-area-inset-bottom))] pt-1.5 backdrop-blur lg:hidden">
      <NavSlot to="/" label="Home" icon={LayoutDashboard} end />
      <NavSlot to="/work" label="Work" icon={BriefcaseBusiness} />

      <button
        type="button"
        onClick={() => openChat()}
        aria-label="Open Orbit Brain"
        className="-mt-5 flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg ring-4 ring-background"
      >
        <BrainCircuit className="h-6 w-6" />
      </button>

      {isOwner ? (
        <NavSlot to="/personal" label="Personal" icon={UserRound} />
      ) : (
        <NavSlot to="/brain" label="Inbox" icon={BrainCircuit} />
      )}
      <button
        type="button"
        onClick={onOpenMore}
        className="flex min-h-11 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 py-1 text-[10px] font-medium text-muted-foreground"
      >
        <MoreHorizontal className="h-5 w-5" aria-hidden />
        More
      </button>
    </nav>
  );
}
