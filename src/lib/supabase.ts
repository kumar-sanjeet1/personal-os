import { createClient } from "@supabase/supabase-js";

import type { Database } from "@/types/database";

const url = import.meta.env.VITE_SUPABASE_URL ?? "";
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY ?? "";

/** False until VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are set in .env.local. */
export const isSupabaseConfigured = Boolean(url && anonKey);

// Use harmless placeholders when unconfigured so the module never throws at import.
// The app shows a setup notice (see SupabaseNotice) instead of crashing.
export const supabase = createClient<Database>(
  url || "http://localhost:54321",
  anonKey || "placeholder-anon-key",
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storageKey: "tripzos.auth.v2",
    },
  },
);
