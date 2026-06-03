import { QueryClient } from "@tanstack/react-query";
import { createSyncStoragePersister } from "@tanstack/query-sync-storage-persister";

// 24h cache lifetime: long enough for the persisted cache to survive reloads so
// the app (and the Brain chat's context gate) hydrates instantly, with realtime
// + refetchOnMount reconciling against Supabase in the background.
export const QUERY_CACHE_MAX_AGE = 24 * 60 * 60_000;

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      gcTime: QUERY_CACHE_MAX_AGE,
      retry: 1,
      refetchOnWindowFocus: true,
    },
    mutations: {
      retry: 0,
    },
  },
});

/** localStorage-backed persister so tasks/goals/projects render on cold start. */
export const queryPersister =
  typeof window === "undefined"
    ? undefined
    : createSyncStoragePersister({
        storage: window.localStorage,
        key: "orbit.query-cache.v1",
      });
