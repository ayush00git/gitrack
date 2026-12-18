"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { ThemePreferenceProvider } from "@/components/shell/theme-context";
import { ApiError } from "@/lib/api/client";
import type { ThemePreference } from "@/lib/theme/theme";

export function Providers({
  initialTheme,
  children,
}: {
  initialTheme: ThemePreference;
  children: React.ReactNode;
}) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            // The database only changes when a sync runs, and syncs invalidate these.
            staleTime: 30_000,
            // Client errors (such as being signed out) won't fix themselves.
            retry: (failures, error) =>
              failures < 2 && !(error instanceof ApiError && error.status < 500),
          },
        },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <ThemePreferenceProvider initialPreference={initialTheme}>{children}</ThemePreferenceProvider>
    </QueryClientProvider>
  );
}
