import type { ReactNode } from "react";

import { useAuth } from "@/hooks/useAuth";
import { LoginForm } from "@/features/auth/LoginForm";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * Three-state gate (loading / signed-out / signed-in) so a hard refresh with a
 * valid session never flashes the login screen.
 */
export function AuthGate({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-svh items-center justify-center bg-background">
        <div className="w-full max-w-sm space-y-3 p-6">
          <Skeleton className="h-7 w-40" />
          <Skeleton className="h-28 w-full rounded-2xl" />
          <Skeleton className="h-10 w-full rounded-xl" />
        </div>
      </div>
    );
  }

  if (!user) return <LoginForm />;

  return <>{children}</>;
}
