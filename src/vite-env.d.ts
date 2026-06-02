/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_ANON_KEY?: string;
  readonly VITE_OWNER_EMAIL?: string;
  readonly VITE_OWNER_PASSWORD?: string;
  readonly VITE_BRAIN_API_URL?: string;
  readonly VITE_BRAIN_TOKEN?: string;
  readonly VITE_DEMO?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
