import { useQuery } from "@tanstack/react-query";

import { fetchPeople } from "@/data/people";

export function usePeople() {
  return useQuery({ queryKey: ["people"], queryFn: fetchPeople });
}
