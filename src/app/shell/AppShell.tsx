import { useState } from "react";
import { Outlet } from "react-router-dom";

import { isSupabaseConfigured } from "@/lib/supabase";
import { DEMO } from "@/data/demo";
import { Sidebar } from "@/app/shell/Sidebar";
import { TopBar } from "@/app/shell/TopBar";
import { MobileBottomNav } from "@/app/shell/MobileBottomNav";
import { MoreSheet } from "@/app/shell/MoreSheet";
import { AuthGate } from "@/components/shared/AuthGate";
import { SupabaseNotice } from "@/components/shared/SupabaseNotice";
import { TaskDetailSheet } from "@/components/shared/TaskDetailSheet";
import { AssistantChat } from "@/features/assistant/AssistantChat";
import { Toaster } from "@/components/ui/sonner";
import { useTasksRealtime } from "@/hooks/useTasksRealtime";

export function AppShell() {
  if (!DEMO && !isSupabaseConfigured) return <SupabaseNotice />;
  return (
    <AuthGate>
      <ShellInner />
    </AuthGate>
  );
}

function ShellInner() {
  const [moreOpen, setMoreOpen] = useState(false);
  // Push-sync replaces the old 10s polling. Subscribes only once the user is authed.
  useTasksRealtime();

  return (
    <div className="min-h-svh bg-background">
      <Sidebar />
      <div className="flex min-h-svh flex-col lg:ml-[220px]">
        <TopBar />
        <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-[88px] pt-4 lg:px-6 lg:pb-10">
          <Outlet />
        </main>
      </div>

      <MobileBottomNav onOpenMore={() => setMoreOpen(true)} />
      <MoreSheet open={moreOpen} onClose={() => setMoreOpen(false)} />

      {/* Overlays — mounted at shell level so they open from any route. */}
      <TaskDetailSheet />
      <AssistantChat />
      <Toaster />
    </div>
  );
}
