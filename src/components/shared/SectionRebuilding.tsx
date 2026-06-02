import { Hammer } from "lucide-react";
import { Link } from "react-router-dom";

import { Button } from "@/components/ui/button";

/** Placeholder for routes not yet ported to the new design + real data (P3). */
export function SectionRebuilding({ name }: { name: string }) {
  return (
    <div className="mx-auto flex min-h-[60svh] max-w-md flex-col items-center justify-center gap-3 px-6 text-center">
      <div className="rounded-full bg-secondary p-3">
        <Hammer className="h-5 w-5 text-muted-foreground" aria-hidden />
      </div>
      <h2 className="text-lg font-semibold tracking-tight">{name} is being rebuilt</h2>
      <p className="text-sm text-muted-foreground">
        This section is moving to the new design and your real Supabase data. Use <strong>Home</strong>{" "}
        to capture and track tasks in the meantime.
      </p>
      <Button asChild variant="outline" size="pill">
        <Link to="/">Go to Home</Link>
      </Button>
    </div>
  );
}
