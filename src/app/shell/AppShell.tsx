import { Suspense, lazy, useEffect, useState } from "react";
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
import { Toaster } from "@/components/ui/sonner";
import { useUiStore } from "@/store/uiStore";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";

// The Brain chat pulls in assistant-ui + markdown; load it only once opened.
const AssistantChat = lazy(() =>
  import("@/features/assistant/AssistantChat").then((m) => ({ default: m.AssistantChat })),
);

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
  // Push-sync for every entity: keeps the cache fresh when the Brain server,
  // MCP agents, or another device mutate Supabase.
  useRealtimeSync();

  return (
    <div className="min-h-svh overflow-x-clip bg-background">
      <Sidebar />
      <div className="flex min-h-svh flex-col lg:ml-[220px]">
        <TopBar />
        <main className="mx-auto min-w-0 w-full max-w-3xl flex-1 px-3 pb-[88px] pt-4 sm:px-4 lg:px-6 lg:pb-10">
          <Outlet />
        </main>
      </div>

      <MobileBottomNav onOpenMore={() => setMoreOpen(true)} />
      <MoreSheet open={moreOpen} onClose={() => setMoreOpen(false)} />

      {/* Overlays — mounted at shell level so they open from any route. */}
      <TaskDetailSheet />
      <LazyAssistant />
      <Toaster />
    </div>
  );
}

/** Defers the assistant-ui bundle until the Brain is first opened, then keeps it
 *  mounted so the drawer's open/close animations still run. */
function LazyAssistant() {
  const assistantOpen = useUiStore((s) => s.assistantOpen);
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    if (assistantOpen) setMounted(true);
  }, [assistantOpen]);
  if (!mounted) return null;
  return (
    <Suspense fallback={null}>
      <AssistantChat />
    </Suspense>
  );
}
