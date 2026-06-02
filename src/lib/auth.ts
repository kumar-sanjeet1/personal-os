import { supabase } from "@/lib/supabase";

/** Single-owner email + password sign-in. Throws with a readable message on failure. */
export async function signInWithPassword(email: string, password: string): Promise<void> {
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw new Error(error.message);
}

export async function signOut(): Promise<void> {
  const { error } = await supabase.auth.signOut();
  if (error) throw new Error(error.message);
}

/**
 * Optional frictionless entry for the private OpenClaw agent machine.
 * If VITE_OWNER_EMAIL/PASSWORD are set and there is no active session, sign in on boot.
 * Returns true if a sign-in was attempted. No-op (returns false) when env is blank.
 *
 * SECURITY: only enable on a trusted single-user machine — credentials live in the bundle.
 */
export async function autoLoginFromEnv(): Promise<boolean> {
  const email = import.meta.env.VITE_OWNER_EMAIL;
  const password = import.meta.env.VITE_OWNER_PASSWORD;
  if (!email || !password) return false;

  const { data } = await supabase.auth.getSession();
  if (data.session) return false;

  try {
    await signInWithPassword(email, password);
  } catch (err) {
    // Non-fatal: fall back to the manual login screen.
    console.error("Auto-login failed:", err);
  }
  return true;
}
