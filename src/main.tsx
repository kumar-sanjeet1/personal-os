import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { RouterProvider } from "react-router-dom";
import "@fontsource-variable/inter";

import { AuthProvider } from "@/hooks/useAuth";
import { queryClient, queryPersister, QUERY_CACHE_MAX_AGE } from "@/lib/queryClient";
import { DEMO } from "@/data/demo";
import { router } from "@/app/router";
import "./index.css";

const app = (
  <AuthProvider>
    <RouterProvider router={router} />
  </AuthProvider>
);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {queryPersister ? (
      <PersistQueryClientProvider
        client={queryClient}
        persistOptions={{
          persister: queryPersister,
          maxAge: QUERY_CACHE_MAX_AGE,
          buster: DEMO ? "orbit-demo-v1" : "orbit-live-v1",
        }}
      >
        {app}
      </PersistQueryClientProvider>
    ) : (
      <QueryClientProvider client={queryClient}>{app}</QueryClientProvider>
    )}
  </StrictMode>,
);

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js"));
}
