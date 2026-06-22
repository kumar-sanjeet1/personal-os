import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";

import { supabase } from "@/lib/supabase";
import { DEMO, DEMO_SESSION } from "@/data/demo";
import { queryClient, queryPersister } from "@/lib/queryClient";

type AuthState = {
  session: Session | null;
  user: User | null;
  /** True until the initial session resolves. */
  loading: boolean;
};

const AuthContext = createContext<AuthState>({ session: null, user: null, loading: true });
const LAST_USER_KEY = "tripzos.last-auth-user";

function clearCachedQueriesOnUserSwitch(nextUserId: string | null): void {
  if (typeof window === "undefined") return;
  const previousUserId = window.localStorage.getItem(LAST_USER_KEY);
  if (previousUserId && previousUserId !== (nextUserId ?? "")) {
    queryClient.clear();
    void queryPersister?.removeClient?.();
  }
  if (nextUserId) window.localStorage.setItem(LAST_USER_KEY, nextUserId);
  else window.localStorage.removeItem(LAST_USER_KEY);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (DEMO) {
      setSession(DEMO_SESSION);
      setLoading(false);
      return;
    }

    let active = true;

    void (async () => {
      const { data } = await supabase.auth.getSession();
      if (!active) return;
      clearCachedQueriesOnUserSwitch(data.session?.user.id ?? null);
      setSession(data.session);
      setLoading(false);
    })();

    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => {
      clearCachedQueriesOnUserSwitch(next?.user.id ?? null);
      setSession(next);
      setLoading(false);
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  return (
    <AuthContext.Provider value={{ session, user: session?.user ?? null, loading }}>
      {children}
    </AuthContext.Provider>
  );
}

/** Read the current auth state. Must be used under <AuthProvider>. */
export function useAuth(): AuthState {
  return useContext(AuthContext);
}
