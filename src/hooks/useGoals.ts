import { useQuery } from "@tanstack/react-query";

import { fetchGoals } from "@/data/goals";

export function useGoals() {
  return useQuery({ queryKey: ["goals"], queryFn: fetchGoals });
}
