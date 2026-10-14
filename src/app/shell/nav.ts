import {
  BarChart3,
  BrainCircuit,
  BriefcaseBusiness,
  ClipboardList,
  Archive,
  Inbox,
  LayoutDashboard,
  Target,
  UserRound,
  UsersRound,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

export type NavItem = { id: string; label: string; path: string; icon: LucideIcon };

export const NAV_ITEMS: NavItem[] = [
  { id: "home", label: "Home", path: "/", icon: LayoutDashboard },
  { id: "work", label: "Work", path: "/work", icon: BriefcaseBusiness },
  { id: "workspace", label: "Workspace", path: "/workspace", icon: ClipboardList },
  { id: "personal", label: "Personal", path: "/personal", icon: UserRound },
  { id: "goals", label: "Goals", path: "/goals", icon: Target },
  { id: "backlog", label: "Backlog", path: "/backlog", icon: Inbox },
  { id: "completed", label: "Completed", path: "/completed", icon: Archive },
  { id: "people", label: "People", path: "/people", icon: UsersRound },
  { id: "reviews", label: "Reviews", path: "/reviews", icon: BarChart3 },
  { id: "brain", label: "Brain Inbox", path: "/brain", icon: BrainCircuit },
];

/**
 * Mobile bottom nav has 5 slots: Home, Work, [+Capture center], Personal, More.
 * Everything else lives in the "More" sheet so all 8 sections stay reachable.
 */
export const MOBILE_MORE_ITEMS = NAV_ITEMS.filter((n) =>
  ["workspace", "goals", "backlog", "completed", "people", "reviews", "brain"].includes(n.id),
);

export function navItemsForSession(isWorkspaceOwner = true): NavItem[] {
  return isWorkspaceOwner
    ? NAV_ITEMS
    : NAV_ITEMS.filter((item) => !["workspace", "personal", "reviews"].includes(item.id));
}

export function mobileMoreItemsForSession(isWorkspaceOwner = true): NavItem[] {
  return navItemsForSession(isWorkspaceOwner).filter((n) =>
    ["workspace", "goals", "backlog", "completed", "people", "reviews", "brain"].includes(n.id),
  );
}
