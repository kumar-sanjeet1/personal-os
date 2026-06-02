import { supabase } from "@/lib/supabase";
import type { Review } from "@/types/domain";
import { dbReviewToUi } from "@/data/mapper";
import { DEMO, demoFetchReviews } from "@/data/demo";

export async function fetchReviews(
  opts: { kind?: "daily" | "weekly"; limit?: number } = {},
): Promise<Review[]> {
  if (DEMO) return demoFetchReviews(opts);
  let q = supabase.from("reviews").select("*").order("period_start", { ascending: false });
  if (opts.kind) q = q.eq("kind", opts.kind);
  if (opts.limit) q = q.limit(opts.limit);
  const { data, error } = await q;
  if (error) throw new Error(`Failed to load reviews: ${error.message}`);
  return data.map(dbReviewToUi);
}
