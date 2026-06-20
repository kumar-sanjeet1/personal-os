import { NavLink } from "react-router-dom";
import { LogOut } from "lucide-react";

import { cn } from "@/lib/utils";
import { signOut } from "@/lib/auth";
import { navItemsForSession } from "@/app/shell/nav";
import { useBrainProposals } from "@/hooks/useBrainProposals";
import { useOrbitSession } from "@/hooks/useOrbitSession";

export function Sidebar() {
  const { data: pending } = useBrainProposals({ status: "pending" });
  const orbit = useOrbitSession();
  const pendingCount = pending?.length ?? 0;
  const navItems = navItemsForSession(orbit.data?.isWorkspaceOwner === true);

  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-[220px] flex-col bg-orbit-nav text-white/90 lg:flex">
      <div className="px-5 py-6">
        <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-white/40">Orbit</div>
        <div className="text-lg font-semibold tracking-tight text-white">Personal OS</div>
      </div>

      <nav className="flex-1 space-y-1 px-3">
        {navItems.map(({ id, label, path, icon: Icon }) => (
          <NavLink
            key={id}
            to={path}
            end={path === "/"}
            className={({ isActive }) =>
              cn(
                "flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors",
                isActive ? "bg-white/10 text-white" : "text-white/70 hover:bg-white/5 hover:text-white",
              )
            }
          >
            <Icon className="h-4 w-4" aria-hidden />
            <span className="flex-1">{label}</span>
            {id === "brain" && pendingCount > 0 && (
              <span className="rounded-full bg-orbit-urgent px-1.5 text-[10px] font-semibold text-white">
                {pendingCount}
              </span>
            )}
          </NavLink>
        ))}
      </nav>

      <div className="px-3 py-4">
        <button
          type="button"
          onClick={() => void signOut()}
          className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm text-white/60 transition-colors hover:bg-white/5 hover:text-white"
        >
          <LogOut className="h-4 w-4" aria-hidden />
          Sign out
        </button>
      </div>
    </aside>
  );
}
