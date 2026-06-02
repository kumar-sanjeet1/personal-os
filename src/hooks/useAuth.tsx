import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";

import { supabase } from "@/lib/supabase";
import { autoLoginFromEnv } from "@/lib/auth";
import { DEMO, DEMO_SESSION } from "@/data/demo";

type AuthState = {
  session: Session | null;
  user: User | null;
  /** True until the initial session (and optional env auto-login) resolves. */
  loading: boolean;
};

const AuthContext = createContext<AuthState>({ session: null, user: null, loading: true });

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
      // Try frictionless env auto-login before resolving the initial session.
      await autoLoginFromEnv();
      const { data } = await supabase.auth.getSession();
      if (!active) return;
      setSession(data.session);
      setLoading(false);
    })();

    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => {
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
