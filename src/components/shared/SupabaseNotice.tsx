export function SupabaseNotice() {
  return (
    <div className="flex min-h-svh items-center justify-center bg-background px-4">
      <div className="w-full max-w-md rounded-3xl border bg-card p-6 shadow-card">
        <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
          TripzOS
        </div>
        <h1 className="mt-1 text-lg font-semibold tracking-tight">Connect Supabase to continue</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          TripzOS stores your data in Supabase. Add these to <code className="rounded bg-secondary px-1">.env.local</code>{" "}
          and restart the dev server:
        </p>
        <pre className="mt-3 overflow-auto rounded-xl border bg-secondary/40 p-3 text-xs">
{`VITE_SUPABASE_URL=...
VITE_SUPABASE_ANON_KEY=...`}
        </pre>
        <ol className="mt-4 list-decimal space-y-1.5 pl-5 text-sm text-muted-foreground">
          <li>
            Apply <code className="rounded bg-secondary px-1">supabase/schema.sql</code> then{" "}
            <code className="rounded bg-secondary px-1">supabase/hardening.sql</code> in the SQL editor.
          </li>
          <li>Copy the Project URL + anon key from Project Settings → API.</li>
          <li>Create one owner user under Authentication → Users.</li>
        </ol>
      </div>
    </div>
  );
}
