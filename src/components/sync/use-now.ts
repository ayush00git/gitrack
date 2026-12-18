"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { queryKeys } from "@/lib/query/keys";

/**
 * The current time, updated often enough for texts such as "5 minutes ago". The first
 * render uses the time the sync status was read, which the server and browser agree on.
 */
export function useNow(): number {
  const queryClient = useQueryClient();
  const [now, setNow] = useState(() => queryClient.getQueryState(queryKeys.sync)?.dataUpdatedAt || Date.now());
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick);
    const timer = setInterval(tick, 30_000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, []);
  return now;
}
